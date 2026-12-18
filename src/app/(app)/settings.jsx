import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthMessage } from '@/components/auth-ui';
import { PublicAuthLinks } from '@/components/public-auth-links';
import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { useSmartpacsTelemetry } from '@/hooks/use-smartpacs-telemetry';
import { useSystemPreferences } from '@/hooks/use-system-preferences';
import { authenticateWithBiometrics, canUseBiometricAuthentication, isBiometricAuthenticationEnabled, setBiometricAuthenticationEnabled, } from '@/services/app-security';
export default function SettingsScreen() {
    const { profile, setBiometricEnabled, unlock } = useSmartPacsAuth();
    const { preferences, ready: preferencesReady, error: preferencesError, setColorMode, setTemperatureUnit, setDefaultAlertFilter, } = useSystemPreferences();
    const palette = usePacsPalette();
    const styles = useMemo(() => createStyles(palette), [palette]);
    const { authReady, devices, error: telemetryError, isConfigured, latestReading, loadingDevices, loadingReading, userId, } = useSmartpacsTelemetry();
    const [biometricReady, setBiometricReady] = useState(false);
    const [biometricEnabled, setBiometricEnabledState] = useState(false);
    const [busy, setBusy] = useState(false);
    const [preferenceBusy, setPreferenceBusy] = useState(false);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        let active = true;
        async function loadSecurityState() {
            try {
                const [available, enabled] = await Promise.all([
                    canUseBiometricAuthentication(),
                    isBiometricAuthenticationEnabled(),
                ]);
                if (!active)
                    return;
                setBiometricReady(available);
                setBiometricEnabledState(available && enabled);
            }
            catch (reason) {
                if (!active)
                    return;
                setError(reason instanceof Error ? reason.message : 'Security settings could not be loaded.');
            }
        }
        void loadSecurityState();
        return () => {
            active = false;
        };
    }, []);
    async function toggleBiometric() {
        setBusy(true);
        setError('');
        setStatus('');
        try {
            const nextValue = !biometricEnabled;
            if (nextValue)
                await authenticateWithBiometrics();
            await setBiometricAuthenticationEnabled(nextValue);
            setBiometricEnabledState(nextValue);
            setBiometricEnabled(nextValue);
            if (nextValue) {
                unlock();
                setStatus('Biometric unlock is enabled for this device.');
            }
            else {
                setStatus('Biometric unlock is disabled.');
            }
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Biometric settings could not be changed.');
        }
        finally {
            setBusy(false);
        }
    }
    async function updateTemperatureUnit(unit) {
        setPreferenceBusy(true);
        setError('');
        setStatus('');
        try {
            await setTemperatureUnit(unit);
            setStatus(`Temperature display set to ${unit === 'celsius' ? 'Celsius' : 'Fahrenheit'}.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Temperature preference could not be saved.');
        }
        finally {
            setPreferenceBusy(false);
        }
    }
    async function updateColorMode(mode) {
        setPreferenceBusy(true);
        setError('');
        setStatus('');
        try {
            await setColorMode(mode);
            setStatus(`Color mode set to ${mode === 'light' ? 'white' : 'dark'}.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Color mode could not be saved.');
        }
        finally {
            setPreferenceBusy(false);
        }
    }
    async function updateAlertFilter(filter) {
        setPreferenceBusy(true);
        setError('');
        setStatus('');
        try {
            await setDefaultAlertFilter(filter);
            setStatus(`Alerts will open to ${filter === 'open' ? 'open alerts' : 'all alerts'}.`);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Alert preference could not be saved.');
        }
        finally {
            setPreferenceBusy(false);
        }
    }
    const hasRecordedReading = Boolean(latestReading && latestReading.source !== 'demo');
    const readingStatus = !isConfigured
        ? 'Unavailable until Supabase setup'
        : !authReady
            ? 'Checking access'
            : !userId
                ? 'Sign in to check readings'
                : loadingDevices
                    ? 'Checking devices'
                    : telemetryError
                        ? 'Reading status unavailable'
                        : devices.length === 0
                            ? 'No authorized device'
                            : loadingReading
                                ? 'Checking latest reading'
                                : hasRecordedReading
                                    ? 'Recorded data available'
                                    : 'No recorded reading';
    const readiness = !isConfigured
        ? { value: 'Setup required', tone: 'warning' }
        : !authReady
            ? { value: 'Checking access', tone: 'neutral' }
            : !userId
                ? { value: 'Sign in required', tone: 'warning' }
                : loadingDevices
                    ? { value: 'Checking devices', tone: 'neutral' }
                    : telemetryError
                        ? { value: 'Connection issue', tone: 'warning' }
                        : devices.length === 0
                            ? { value: 'No linked devices', tone: 'warning' }
                            : loadingReading
                                ? { value: 'Checking latest reading', tone: 'neutral' }
                                : hasRecordedReading
                                    ? { value: 'Recorded data available', tone: 'success' }
                                    : { value: 'Waiting for a recorded reading', tone: 'neutral' };
    return (<SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Settings</Text>
        <PublicAuthLinks />

        <Pressable accessibilityRole="button" onPress={() => router.push('/account')} style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile?.fullName ?? 'Account').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={styles.profileCopy}>
            <Text style={styles.profileName}>{profile?.fullName ?? 'Account'}</Text>
            <Text style={styles.profileEmail}>{profile?.email ?? ''}</Text>
            <Text style={styles.role}>{profile?.role.replace('_', ' ')}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>

        <View style={styles.preferenceCard}>
          <Text style={styles.cardTitle}>Appearance</Text>
          <View style={styles.choiceRow} accessibilityLabel="Color mode">
            <ChoiceButton label="White" selected={preferences.colorMode === 'light'} disabled={!preferencesReady || preferenceBusy} onPress={() => void updateColorMode('light')} styles={styles}/>
            <ChoiceButton label="Dark" selected={preferences.colorMode === 'dark'} disabled={!preferencesReady || preferenceBusy} onPress={() => void updateColorMode('dark')} styles={styles}/>
          </View>
        </View>

        <View style={styles.preferenceCard}>
          <Text style={styles.cardTitle}>Reading display</Text>
          <View style={styles.choiceRow} accessibilityLabel="Temperature unit">
            <ChoiceButton label="Celsius (°C)" selected={preferences.temperatureUnit === 'celsius'} disabled={!preferencesReady || preferenceBusy} onPress={() => void updateTemperatureUnit('celsius')} styles={styles}/>
            <ChoiceButton label="Fahrenheit (°F)" selected={preferences.temperatureUnit === 'fahrenheit'} disabled={!preferencesReady || preferenceBusy} onPress={() => void updateTemperatureUnit('fahrenheit')} styles={styles}/>
          </View>
        </View>

        <View style={styles.preferenceCard}>
          <Text style={styles.cardTitle}>Default alerts view</Text>
          <View style={styles.choiceRow} accessibilityLabel="Default alerts view">
            <ChoiceButton label="Open" selected={preferences.defaultAlertFilter === 'open'} disabled={!preferencesReady || preferenceBusy} onPress={() => void updateAlertFilter('open')} styles={styles}/>
            <ChoiceButton label="All alerts" selected={preferences.defaultAlertFilter === 'all'} disabled={!preferencesReady || preferenceBusy} onPress={() => void updateAlertFilter('all')} styles={styles}/>
          </View>
        </View>

        <View style={styles.securityCard}>
          <Text style={styles.cardTitle}>Biometric unlock</Text>
          <View style={styles.securityRow}>
            <View style={styles.securityCopy}>
              <Text style={styles.securityLabel}>
                {biometricReady
            ? biometricEnabled ? 'Enabled on this device' : 'Available on this device'
            : 'Biometrics not available'}
              </Text>
              <Text style={styles.securityHint}>
                {biometricEnabled
            ? 'Required at sign-in and when returning to PACS.'
            : 'Turn on to protect PACS screens with device biometrics.'}
              </Text>
            </View>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: biometricEnabled, disabled: !biometricReady || busy }} disabled={!biometricReady || busy} onPress={toggleBiometric} style={[styles.toggle, biometricEnabled && styles.toggleOn, (!biometricReady || busy) && styles.toggleDisabled]}>
              <View style={[styles.toggleThumb, biometricEnabled && styles.toggleThumbOn]}/>
            </Pressable>
          </View>
        </View>

        <View style={styles.readinessCard}>
          <Text style={styles.cardTitle}>System readiness</Text>
          <StatusRow label="Supabase setup" value={isConfigured ? 'Supabase configured' : 'Supabase not configured'} tone={isConfigured ? 'success' : 'warning'} styles={styles}/>
          <StatusRow label="Device access" value={!authReady
            ? 'Checking access'
            : !userId
                ? 'Sign in required'
                : loadingDevices
                    ? 'Checking devices'
                    : telemetryError
                        ? 'Access status unavailable'
                        : `${devices.length} authorized device${devices.length === 1 ? '' : 's'}`} tone={!userId || loadingDevices
            ? 'neutral'
            : telemetryError || devices.length === 0
                ? 'warning'
                : 'success'} styles={styles}/>
          <StatusRow label="Latest reading" value={readingStatus} tone={hasRecordedReading ? 'success' : telemetryError ? 'warning' : 'neutral'} styles={styles}/>
          <StatusRow label="Alert delivery" value="In-app alert screen" hint="Push notifications are not configured." tone="neutral" styles={styles}/>
          <View style={styles.readinessSummary}>
            <View style={[styles.statusDot, readiness.tone === 'success' ? styles.statusSuccess : readiness.tone === 'warning' ? styles.statusWarning : styles.statusNeutral]}/>
            <Text style={styles.readinessText}>Status: {readiness.value}</Text>
          </View>
          {telemetryError ? <Text style={styles.readinessError}>{telemetryError}</Text> : null}
          <View style={styles.shortcutRow}>
            <Pressable accessibilityRole="button" onPress={() => router.push('/alerts')} style={({ pressed }) => [styles.shortcutButton, pressed && styles.choicePressed]}>
              <Text style={styles.shortcutText}>Review alerts</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push('/reports')} style={({ pressed }) => [styles.shortcutButton, pressed && styles.choicePressed]}>
              <Text style={styles.shortcutText}>View reports</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.aboutCard}>
          <Text style={styles.cardTitle}>About PACS</Text>
          <Text style={styles.cardDescription}>Power Access Control System.</Text>
        </View>

        {error || preferencesError ? (<AuthMessage error color={palette.red}>{error || preferencesError}</AuthMessage>) : null}
        {status ? <AuthMessage color={palette.green}>{status}</AuthMessage> : null}
      </ScrollView>
    </SafeAreaView>);
}
function ChoiceButton({ label, selected, disabled, onPress, styles, }) {
    return (<Pressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [
            styles.choiceButton,
            selected && styles.choiceSelected,
            disabled && styles.choiceDisabled,
            pressed && !disabled && styles.choicePressed,
        ]}>
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>);
}
function StatusRow({ label, value, hint, tone, styles, }) {
    const dotStyle = tone === 'success'
        ? styles.statusSuccess
        : tone === 'warning'
            ? styles.statusWarning
            : styles.statusNeutral;
    return (<View style={styles.statusRow}>
      <View style={[styles.statusDot, dotStyle]}/>
      <View style={styles.statusCopy}>
        <Text style={styles.statusLabel}>{label}</Text>
        <Text style={styles.statusValue}>{value}</Text>
        {hint ? <Text style={styles.statusHint}>{hint}</Text> : null}
      </View>
    </View>);
}
function createStyles(palette) {
    return StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: palette.page },
        content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 20, paddingTop: 16, paddingBottom: 36 },
        title: { color: palette.heading, fontSize: 27, fontWeight: '800', marginTop: 3 },
        profileCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: palette.brandSurface, padding: 16, borderRadius: 14, marginBottom: 16 },
        avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceAlt },
        avatarText: { color: palette.accent, fontSize: 17, fontWeight: '800' },
        profileCopy: { flex: 1 },
        profileName: { color: palette.white, fontSize: 13, fontWeight: '800' },
        profileEmail: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 11, marginTop: 3 },
        role: { color: 'rgba(255, 255, 255, 0.78)', fontSize: 9, fontWeight: '800', marginTop: 5 },
        chevron: { color: palette.white, fontSize: 25 },
        preferenceCard: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 14, padding: 16, marginBottom: 14 },
        choiceRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
        choiceButton: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.border, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 9 },
        choiceSelected: { borderColor: palette.accent, backgroundColor: palette.blueSoft },
        choiceDisabled: { opacity: 0.55 },
        choicePressed: { opacity: 0.75 },
        choiceText: { color: palette.text, fontSize: 11, fontWeight: '700', textAlign: 'center' },
        choiceTextSelected: { color: palette.accent },
        securityCard: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 14, padding: 16, marginBottom: 14 },
        cardTitle: { color: palette.heading, fontSize: 14, fontWeight: '800' },
        cardDescription: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
        securityRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 },
        securityCopy: { flex: 1 },
        securityLabel: { color: palette.text, fontSize: 12, fontWeight: '700' },
        securityHint: { color: palette.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
        toggle: { width: 48, height: 28, justifyContent: 'center', borderRadius: 14, backgroundColor: palette.blueBorder, padding: 3 },
        toggleOn: { backgroundColor: palette.green },
        toggleDisabled: { opacity: 0.55 },
        toggleThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: palette.white },
        toggleThumbOn: { alignSelf: 'flex-end' },
        readinessCard: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 14, padding: 16, marginBottom: 14 },
        statusRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 14 },
        statusDot: { width: 9, height: 9, borderRadius: 5, marginTop: 4 },
        statusSuccess: { backgroundColor: palette.green },
        statusWarning: { backgroundColor: palette.orange },
        statusNeutral: { backgroundColor: palette.muted },
        statusCopy: { flex: 1 },
        statusLabel: { color: palette.muted, fontSize: 10, fontWeight: '600' },
        statusValue: { color: palette.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
        statusHint: { color: palette.muted, fontSize: 10, lineHeight: 15, marginTop: 2 },
        readinessSummary: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: palette.border, marginTop: 14, paddingTop: 13 },
        readinessText: { color: palette.accent, fontSize: 11, fontWeight: '800' },
        readinessError: { color: palette.red, fontSize: 11, lineHeight: 16, marginTop: 7 },
        shortcutRow: { flexDirection: 'row', gap: 8, marginTop: 13 },
        shortcutButton: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: palette.blueSoft, paddingHorizontal: 8 },
        shortcutText: { color: palette.accent, fontSize: 11, fontWeight: '800' },
        aboutCard: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 14, padding: 16 },
    });
}
