import { Redirect, useSegments } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthButton, AuthLoadingScreen, AuthShell, authColors, } from '@/components/auth-ui';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { signOut } from '@/services/supabase/auth';
import { isSupabaseConfigured } from '@/services/supabase/config';
function routeAudience(firstSegment) {
    if (firstSegment === '(app)')
        return 'authorized';
    if (firstSegment === 'pending-approval')
        return 'pending';
    if (firstSegment === 'access-denied')
        return 'denied';
    if (firstSegment === 'admin')
        return 'admin';
    if (firstSegment === 'unlock')
        return 'unlock';
    return 'public';
}
function destinationForProfile(profile) {
    if (profile.status === 'PENDING' && profile.role === 'PENDING_USER')
        return '/pending-approval';
    if (profile.status === 'APPROVED' && profile.role === 'ADMIN')
        return '/admin';
    if (profile.status === 'APPROVED' && profile.role === 'AUTHORIZED_USER')
        return '/';
    return '/access-denied';
}
export function AuthRoute({ children }) {
    const segments = useSegments();
    const currentAudience = routeAudience(segments[0]);
    const { user, profile, authReady, welcomeReady, hasSeenWelcome, profileReady, profileError, biometricReady, biometricEnabled, unlocked, retryProfile, } = useSmartPacsAuth();
    if (!authReady || !welcomeReady)
        return <AuthLoadingScreen />;
    if (!user) {
        if (currentAudience !== 'public') {
            if (!isSupabaseConfigured && currentAudience === 'authorized')
                return children;
            return <Redirect href={hasSeenWelcome ? '/login' : '/welcome'}/>;
        }
        const isAuthEntry = segments[0] === 'login' ||
            segments[0] === 'register' ||
            segments[0] === 'forgot-password';
        if (!hasSeenWelcome && segments[0] !== 'welcome' && !(isAuthEntry && !isSupabaseConfigured)) {
            return <Redirect href="/welcome"/>;
        }
        if (hasSeenWelcome && segments[0] === 'welcome')
            return <Redirect href="/login"/>;
        return children;
    }
    if (profileError) {
        return <ProfileProblem message={profileError} onRetry={retryProfile}/>;
    }
    if (!biometricReady || !profileReady)
        return <AuthLoadingScreen />;
    if (!profile) {
        return (<ProfileProblem message="This account does not have a valid access profile. Contact a PACS administrator." onRetry={retryProfile}/>);
    }
    if (biometricEnabled && !unlocked) {
        if (currentAudience !== 'unlock')
            return <Redirect href="/unlock"/>;
        return children;
    }
    const destination = destinationForProfile(profile);
    const destinationAudience = destination === '/'
        ? 'authorized'
        : routeAudience(String(destination).replace(/^\//, ''));
    if (currentAudience === destinationAudience)
        return children;
    return <Redirect href={destination}/>;
}
function ProfileProblem({ message, onRetry }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function retry() {
        setBusy(true);
        setError('');
        try {
            await onRetry();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'The access check could not be completed.');
        }
        finally {
            setBusy(false);
        }
    }
    async function logOut() {
        setBusy(true);
        setError('');
        try {
            await signOut();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Sign out failed.');
            setBusy(false);
        }
    }
    return (<AuthShell>
      <View style={styles.problem}>
        <Text style={styles.problemTitle}>Secure access could not be checked</Text>
        <Text style={styles.problemMessage}>{message}</Text>
        {error ? <Text style={styles.problemError}>{error}</Text> : null}
        <AuthButton title="Retry access check" loading={busy} onPress={retry}/>
        <View style={styles.buttonGap}/>
        <AuthButton title="Sign out" variant="secondary" disabled={busy} onPress={logOut}/>
      </View>
    </AuthShell>);
}
const styles = StyleSheet.create({
    problem: { gap: 12 },
    problemTitle: { color: authColors.navy, fontSize: 19, fontWeight: '800', textAlign: 'center' },
    problemMessage: { color: authColors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
    problemError: { color: authColors.red, fontSize: 12, textAlign: 'center' },
    buttonGap: { height: 2 },
});
