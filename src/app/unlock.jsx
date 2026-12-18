import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthMessage, AuthShell, authColors, } from '@/components/auth-ui';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { authenticateWithBiometrics } from '@/services/app-security';
import { signOut } from '@/services/supabase/auth';
export default function UnlockScreen() {
    const { unlock, profile } = useSmartPacsAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function authenticate() {
        setBusy(true);
        setError('');
        try {
            await authenticateWithBiometrics();
            unlock();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Biometric authentication failed.');
        }
        finally {
            setBusy(false);
        }
    }
    async function useAnotherAccount() {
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
    return (<AuthRoute>
      <AuthShell>
        <View style={styles.icon}>
          <SymbolView name={{ ios: 'touchid', android: 'fingerprint', web: 'fingerprint' }} size={46} tintColor={authColors.navy}/>
        </View>
        <Text style={styles.title}>Unlock PACS</Text>
        <Text style={styles.copy}>
          Authenticate to continue{profile?.fullName ? ` as ${profile.fullName}` : ''}.
        </Text>
        {error ? <AuthMessage error>{error}</AuthMessage> : null}
        <View style={styles.actions}>
          <AuthButton title="Unlock with Biometrics" loading={busy} onPress={authenticate}/>
          <AuthButton title="Sign out" variant="secondary" disabled={busy} onPress={useAnotherAccount}/>
        </View>
      </AuthShell>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    icon: {
        width: 92,
        height: 92,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 46,
        backgroundColor: authColors.lightBlue,
        marginBottom: 16,
    },
    title: { color: authColors.navy, fontSize: 23, fontWeight: '800', textAlign: 'center' },
    copy: { color: authColors.muted, fontSize: 13, lineHeight: 19, marginTop: 8, textAlign: 'center' },
    actions: { gap: 10, marginTop: 22 },
});
