import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { AuthButton, AuthLink, AuthMessage, AuthShell, authColors, } from '@/components/auth-ui';
import { AuthRoute as RouteGuard } from '@/components/auth-route';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
export default function WelcomeScreen() {
    const { completeWelcome } = useSmartPacsAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function continueTo(path) {
        if (busy)
            return;
        setBusy(true);
        setError('');
        try {
            await completeWelcome();
            router.replace(path);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : 'The welcome screen could not be saved.');
        }
        finally {
            setBusy(false);
        }
    }
    return (<RouteGuard>
      <AuthShell compact={false}>
        <View style={styles.welcome}>
          <Text style={styles.title}>Welcome!</Text>
          <Text style={styles.subtitle}>Secure your power, smartly.</Text>
          {error ? <AuthMessage error>{error}</AuthMessage> : null}
          <View style={styles.actions}>
            <AuthButton title="Continue" icon={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }} loading={busy} onPress={() => continueTo('/login')}/>
          </View>
          <View style={styles.authLinks}>
            <View style={styles.linkRow}>
              <Text style={styles.linkPrompt}>Already have an account? </Text>
              <AuthLink onPress={() => continueTo('/login')}>Login</AuthLink>
            </View>
            <View style={styles.linkRow}>
              <Text style={styles.linkPrompt}>New to PACS? </Text>
              <AuthLink onPress={() => continueTo('/register')}>Register</AuthLink>
            </View>
          </View>
          <View style={styles.accessNotice}>
            <SymbolView name={{ ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' }} size={24} tintColor={authColors.green}/>
            <View style={styles.accessCopy}>
              <Text style={styles.accessTitle}>Authorized Access Only</Text>
              <Text style={styles.accessSubtitle}>Accounts require administrator approval.</Text>
            </View>
          </View>
        </View>
      </AuthShell>
    </RouteGuard>);
}
const styles = StyleSheet.create({
    welcome: { alignItems: 'center', paddingTop: 4 },
    title: { color: authColors.navy, fontSize: 26, fontWeight: '800', textAlign: 'center' },
    subtitle: { color: authColors.ink, fontSize: 13, marginTop: 4, marginBottom: 22 },
    actions: { width: '100%', gap: 12 },
    authLinks: { alignItems: 'center', gap: 12, marginTop: 18 },
    linkRow: { flexDirection: 'row', alignItems: 'center' },
    linkPrompt: { color: authColors.ink, fontSize: 12 },
    accessNotice: {
        width: '100%',
        minHeight: 62,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 22,
        paddingHorizontal: 15,
        paddingVertical: 11,
        borderRadius: 12,
        backgroundColor: authColors.paleBlue,
    },
    accessCopy: { flex: 1 },
    accessTitle: { color: authColors.navy, fontSize: 12, fontWeight: '800' },
    accessSubtitle: { color: authColors.muted, fontSize: 11, marginTop: 3 },
});
