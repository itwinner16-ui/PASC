import { isBiometricAuthenticationEnabled, } from '@/services/app-security';
import { signOut as endSession, ensurePendingUserProfile, shouldRememberSession, } from '@/services/supabase/auth';
import { supabase } from '@/services/supabase/client';
import { isSupabaseConfigured } from '@/services/supabase/config';
import { fetchUserProfile, observeUserProfile, } from '@/services/supabase/user-profiles';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useRef, useState, } from 'react';
import { AppState } from 'react-native';
const WELCOME_SEEN_KEY = 'smartpacs.welcome.seen';
const REMEMBER_SESSION_KEY = 'smartpacs.auth.remember-session';
const SmartPacsAuthContext = createContext(null);
export function SmartPacsAuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [authReady, setAuthReady] = useState(!supabase);
    const [welcomeReady, setWelcomeReady] = useState(false);
    const [hasSeenWelcome, setHasSeenWelcome] = useState(false);
    const [profileReady, setProfileReady] = useState(true);
    const [profileError, setProfileError] = useState(null);
    const [biometricReady, setBiometricReady] = useState(true);
    const [biometricEnabled, setBiometricEnabledState] = useState(false);
    const [unlocked, setUnlocked] = useState(true);
    const generation = useRef(0);
    const profileCreationAttempted = useRef(new Set());
    useEffect(() => {
        let active = true;
        AsyncStorage.getItem(WELCOME_SEEN_KEY)
            .then((value) => {
            if (!active)
                return;
            setHasSeenWelcome(value === 'true');
            setWelcomeReady(true);
        })
            .catch((error) => {
            console.error('Could not load the welcome preference.', error);
            if (active)
                setWelcomeReady(true);
        });
        return () => { active = false; };
    }, []);
    useEffect(() => {
        if (!supabase)
            return;
        // Get initial session
        void supabase.auth.getSession().then(({ data: { session } }) => {
            setUser(session?.user ?? null);
            setProfileReady(!session?.user);
            setBiometricReady(!session?.user);
            setUnlocked(!session?.user);
            setAuthReady(true);
        });
        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
            const currentGeneration = ++generation.current;
            const nextUser = session?.user ?? null;
            if (nextUser) {
                try {
                    const shouldKeepSession = await shouldRememberSession();
                    if (currentGeneration !== generation.current)
                        return;
                    // Only end the session if the user explicitly chose not to remember it
                    // (stored value is the string 'false'). null = never set = keep session.
                    if (shouldKeepSession === false) {
                        await endSession();
                        return;
                    }
                }
                catch (error) {
                    setProfileError(error instanceof Error ? error.message : 'Session settings could not be loaded.');
                    setAuthReady(true);
                    return;
                }
            }
            if (currentGeneration !== generation.current)
                return;
            setUser(nextUser);
            setProfile(null);
            setProfileError(null);
            setProfileReady(!nextUser);
            setBiometricEnabledState(false);
            setUnlocked(!nextUser);
            setBiometricReady(!nextUser);
            if (nextUser) {
                try {
                    const enabled = await isBiometricAuthenticationEnabled();
                    if (currentGeneration !== generation.current)
                        return;
                    setBiometricEnabledState(enabled);
                    setUnlocked(!enabled);
                    setBiometricReady(true);
                }
                catch (error) {
                    setProfileError(error instanceof Error ? error.message : 'Biometric settings could not be loaded.');
                    setBiometricReady(true);
                }
            }
            setAuthReady(true);
        });
        return () => subscription.unsubscribe();
    }, []);
    useEffect(() => {
        if (!user || !isSupabaseConfigured)
            return;
        return observeUserProfile(user.id, (nextProfile) => {
            if (nextProfile) {
                setProfile(nextProfile);
                setProfileError(null);
                setProfileReady(true);
                return;
            }
            // Profile is null — either not created yet or SELECT RLS blocked it.
            // Try to create/ensure it once per user, then re-fetch directly.
            if (profileCreationAttempted.current.has(user.id))
                return;
            profileCreationAttempted.current.add(user.id);
            void ensurePendingUserProfile({
                fullName: user.user_metadata?.full_name ?? '',
                phoneNumber: user.user_metadata?.phone_number ?? '',
            })
                .then(() => {
                // After upsert, fetch the profile directly instead of waiting
                // for a Realtime event that may not come.
                return fetchUserProfile(user.id);
            })
                .then((fetched) => {
                if (fetched) {
                    setProfile(fetched);
                    setProfileError(null);
                }
                setProfileReady(true);
            })
                .catch((error) => {
                console.error('[useSmartPacsAuth] profile creation error:', error);
                // 23505 is handled inside ensurePendingUserProfile — if we still
                // get here something genuinely failed (permissions, network, etc.)
                setProfileError(error instanceof Error ? error.message : 'The account profile could not be created.');
                setProfileReady(true);
            });
        }, (error) => {
            console.error('[useSmartPacsAuth] observeUserProfile error:', error);
            setProfileError(error.message);
            setProfileReady(true);
        });
    }, [user]);
    useEffect(() => {
        if (!user || !biometricEnabled)
            return;
        const subscription = AppState.addEventListener('change', (state) => {
            if (state !== 'active')
                setUnlocked(false);
        });
        return () => subscription.remove();
    }, [user, biometricEnabled]);
    useEffect(() => {
        if (!user || profile?.role !== 'ADMIN' || profile.status !== 'APPROVED')
            return;
        // Refresh token to pick up new custom claims
        void supabase?.auth.refreshSession().catch((error) => {
            setProfileError(error instanceof Error ? error.message : 'Administrator access could not be refreshed.');
        });
    }, [profile?.role, profile?.status, user]);
    const completeWelcome = useCallback(async () => {
        await AsyncStorage.setItem(WELCOME_SEEN_KEY, 'true');
        setHasSeenWelcome(true);
    }, []);
    const refreshProfile = useCallback(async () => {
        if (!user)
            return null;
        const latestProfile = await fetchUserProfile(user.id);
        setProfile(latestProfile);
        setProfileError(latestProfile ? null : 'No managed access profile is available for this account.');
        setProfileReady(true);
        return latestProfile;
    }, [user]);
    const retryProfile = useCallback(async () => {
        if (!user)
            return;
        setProfileError(null);
        setProfileReady(false);
        try {
            await ensurePendingUserProfile({
                fullName: user.user_metadata?.full_name ?? '',
                phoneNumber: user.user_metadata?.phone_number ?? '',
            });
            // Re-fetch directly so we don't depend on a Realtime event
            const fetched = await fetchUserProfile(user.id);
            if (fetched) {
                setProfile(fetched);
                setProfileError(null);
            }
            else {
                setProfileError('No access profile found for this account. Contact a PACS administrator.');
            }
        }
        catch (error) {
            console.error('[retryProfile] error:', error);
            setProfileError(error instanceof Error ? error.message : 'The account profile could not be checked.');
        }
        finally {
            setProfileReady(true);
        }
    }, [user]);
    const value = {
        user,
        profile,
        authReady,
        welcomeReady,
        hasSeenWelcome,
        profileReady,
        profileError,
        biometricReady,
        biometricEnabled,
        unlocked,
        completeWelcome,
        refreshProfile,
        retryProfile,
        setBiometricEnabled: setBiometricEnabledState,
        unlock: () => setUnlocked(true),
    };
    return (<SmartPacsAuthContext.Provider value={value}>
      {children}
    </SmartPacsAuthContext.Provider>);
}
export function useSmartPacsAuth() {
    const context = useContext(SmartPacsAuthContext);
    if (!context) {
        throw new Error('useSmartPacsAuth must be used within SmartPacsAuthProvider.');
    }
    return context;
}
