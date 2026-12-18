/**
 * Admin Login Screen
 *
 * A visually distinct login screen for administrators.
 * Uses the same Supabase auth.signInWithPassword — no separate auth system.
 * After login the auth-route.tsx automatically routes ADMIN users to /admin.
 * Non-admin accounts that try this screen will be redirected to their
 * normal destination (pending-approval, dashboard, etc.).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View, Pressable } from 'react-native';
import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthInput, AuthMessage, AuthShell, authColors, } from '@/components/auth-ui';
import { getAuthenticationErrorMessage, signIn, } from '@/services/supabase/auth';
import { isSupabaseConfigured } from '@/services/supabase/config';
export default function AdminLoginScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [feedbackError, setFeedbackError] = useState(false);
    async function submit() {
        setFeedback('');
        setFeedbackError(false);
        if (!isSupabaseConfigured) {
            setFeedback('Supabase is not configured.');
            setFeedbackError(true);
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            setFeedback('Enter a valid email address.');
            setFeedbackError(true);
            return;
        }
        if (!password) {
            setFeedback('Enter your password.');
            setFeedbackError(true);
            return;
        }
        setBusy(true);
        try {
            await signIn(email, password, true);
            // auth-route.tsx handles redirect — ADMIN → /admin, others → their route
        }
        catch (error) {
            const msg = getAuthenticationErrorMessage(error, 'Sign in failed. Please try again.');
            setFeedback(msg);
            setFeedbackError(true);
        }
        finally {
            setBusy(false);
        }
    }
    return (<AuthRoute>
      <AuthShell>

        {/* Admin badge header */}
        <View style={styles.badgeRow}>
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeEmoji}>🔐</Text>
          </View>
        </View>

        <Text style={styles.eyebrow}>PACS ADMINISTRATION</Text>
        <Text style={styles.title}>Admin Sign In</Text>
        <Text style={styles.subtitle}>
          This portal is restricted to authorised administrators only.
        </Text>

        {!isSupabaseConfigured ? (<AuthMessage error>Supabase setup is required.</AuthMessage>) : null}

        <View style={styles.divider}/>

        <AuthInput autoCapitalize="none" autoComplete="email" icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }} keyboardType="email-address" label="Admin Email" onChangeText={setEmail} placeholder="admin@example.com" returnKeyType="next" textContentType="emailAddress" value={email}/>

        <AuthInput autoComplete="current-password" icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} label="Password" onChangeText={setPassword} onSubmitEditing={submit} placeholder="Enter your password" returnKeyType="go" secureTextEntry secureVisible={passwordVisible} onToggleSecure={() => setPasswordVisible((v) => !v)} textContentType="password" value={password}/>

        {feedback ? (<AuthMessage error={feedbackError}>{feedback}</AuthMessage>) : null}

        <AuthButton title="Sign In as Administrator" icon={{ ios: 'shield.fill', android: 'admin_panel_settings', web: 'admin_panel_settings' }} loading={busy} disabled={!isSupabaseConfigured || busy} onPress={submit}/>

        <View style={styles.footer}>
          <Pressable style={styles.backLink} onPress={() => router.replace('/login')}>
            <Text style={styles.backLinkText}>← Back to user login</Text>
          </Pressable>
        </View>

        <View style={styles.warningBox}>
          <Text style={styles.warningText}>
            ⚠  Unauthorised access attempts are logged and monitored.
          </Text>
        </View>

      </AuthShell>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    badgeRow: { alignItems: 'center', marginBottom: 12 },
    adminBadge: { width: 72, height: 72, borderRadius: 36, backgroundColor: authColors.navy, alignItems: 'center', justifyContent: 'center' },
    adminBadgeEmoji: { fontSize: 34 },
    eyebrow: { color: authColors.blue, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, textAlign: 'center', marginBottom: 4 },
    title: { color: authColors.navy, fontSize: 26, fontWeight: '800', textAlign: 'center' },
    subtitle: { color: authColors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6, marginBottom: 4 },
    divider: { height: 1, backgroundColor: authColors.line, marginVertical: 20 },
    footer: { alignItems: 'center', marginTop: 16 },
    backLink: { paddingVertical: 8 },
    backLinkText: { color: authColors.blue, fontSize: 13, fontWeight: '600' },
    warningBox: { backgroundColor: authColors.paleBlue, borderRadius: 10, padding: 12, marginTop: 16 },
    warningText: { color: authColors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
});
