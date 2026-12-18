import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthMessage, AuthShell, authColors, } from '@/components/auth-ui';
import { pacsPalette } from '@/constants/pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { signOut } from '@/services/supabase/auth';
export default function AccessDeniedScreen() {
    const { profile } = useSmartPacsAuth();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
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
    const isSuspended = profile?.status === 'SUSPENDED';
    return (<AuthRoute>
      <AuthShell compact={false}>
        <View style={styles.icon}>
          <SymbolView name={{ ios: 'hand.raised.fill', android: 'block', web: 'block' }} size={42} tintColor={authColors.red}/>
        </View>
        <Text style={styles.title}>{isSuspended ? 'Account Suspended' : 'Access Not Approved'}</Text>
        <Text style={styles.copy}>
          {isSuspended
            ? 'Access to PACS has been suspended. Contact an administrator for assistance.'
            : 'This account does not currently have permission to access PACS features.'}
        </Text>
        {error ? <AuthMessage error>{error}</AuthMessage> : null}
        <View style={styles.action}>
          <AuthButton title="Logout" loading={busy} onPress={logOut}/>
        </View>
      </AuthShell>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    icon: {
        width: 86,
        height: 86,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 43,
        backgroundColor: pacsPalette.redSoft,
        marginBottom: 18,
    },
    title: { color: authColors.navy, fontSize: 22, fontWeight: '800', textAlign: 'center' },
    copy: { color: authColors.muted, fontSize: 13, lineHeight: 20, marginTop: 10, textAlign: 'center' },
    action: { marginTop: 22 },
});
