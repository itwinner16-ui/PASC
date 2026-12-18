import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthMessage, AuthShell, authColors, } from '@/components/auth-ui';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { signOut } from '@/services/supabase/auth';
export default function PendingApprovalScreen() {
    const { profile, refreshProfile } = useSmartPacsAuth();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState(false);
    async function checkStatus() {
        setBusy(true);
        setMessage('');
        setError(false);
        try {
            const latestProfile = await refreshProfile();
            if (latestProfile?.status === 'PENDING') {
                setMessage('Your request is still waiting for administrator review.');
            }
        }
        catch (reason) {
            setMessage(reason instanceof Error ? reason.message : 'Approval status could not be checked.');
            setError(true);
        }
        finally {
            setBusy(false);
        }
    }
    async function logOut() {
        setBusy(true);
        setMessage('');
        setError(false);
        try {
            await signOut();
        }
        catch (reason) {
            setMessage(reason instanceof Error ? reason.message : 'Sign out failed.');
            setError(true);
            setBusy(false);
        }
    }
    return (<AuthRoute>
      <AuthShell compact={false}>
        <View style={styles.statusIcon}>
          <SymbolView name={{ ios: 'clock.badge.checkmark', android: 'pending', web: 'pending' }} size={50} tintColor={authColors.blue}/>
        </View>
        <Text style={styles.title}>Account Pending Approval</Text>
        <Text style={styles.copy}>
          Your registration was successful. Your account is waiting for administrator approval.
        </Text>
        <Text style={styles.detail}>
          Check back here after your access request has been reviewed. Approval notifications are not configured.
        </Text>
        {profile ? (<View style={styles.accountCard}>
            <Text style={styles.accountName}>{profile.fullName}</Text>
            <Text style={styles.accountEmail}>{profile.email}</Text>
            <Text style={styles.pendingBadge}>PENDING REVIEW</Text>
          </View>) : null}
        {message ? <AuthMessage error={error}>{message}</AuthMessage> : null}
        <View style={styles.actions}>
          <AuthButton title="Check Approval Status" loading={busy} onPress={checkStatus}/>
          <AuthButton title="Logout" variant="secondary" disabled={busy} onPress={logOut}/>
        </View>
        <Text style={styles.thanks}>Thank you for your patience.</Text>
      </AuthShell>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    statusIcon: {
        width: 96,
        height: 96,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 48,
        backgroundColor: authColors.paleBlue,
        marginBottom: 15,
    },
    title: { color: authColors.navy, fontSize: 21, fontWeight: '800', textAlign: 'center' },
    copy: { color: authColors.ink, fontSize: 13, lineHeight: 20, marginTop: 10, textAlign: 'center' },
    detail: { color: authColors.muted, fontSize: 12, lineHeight: 18, marginTop: 10, textAlign: 'center' },
    accountCard: {
        alignItems: 'center',
        backgroundColor: authColors.paleBlue,
        borderRadius: 12,
        marginTop: 18,
        padding: 14,
    },
    accountName: { color: authColors.navy, fontSize: 13, fontWeight: '700' },
    accountEmail: { color: authColors.muted, fontSize: 12, marginTop: 4 },
    pendingBadge: { color: authColors.orange, fontSize: 10, fontWeight: '800', marginTop: 10 },
    actions: { gap: 10, marginTop: 20 },
    thanks: { color: authColors.blue, fontSize: 12, fontStyle: 'italic', marginTop: 18, textAlign: 'center' },
});
