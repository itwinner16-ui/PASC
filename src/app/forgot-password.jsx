import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthInput, AuthLink, AuthMessage, AuthSectionTitle, AuthShell, } from '@/components/auth-ui';
import { getAuthenticationErrorMessage, requestPasswordReset, } from '@/services/supabase/auth';
import { isSupabaseConfigured } from '@/services/supabase/config';
export default function ForgotPasswordScreen() {
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [feedbackError, setFeedbackError] = useState(false);
    async function sendReset() {
        setFeedback('');
        setFeedbackError(false);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            setFeedback('Enter the email address associated with your account.');
            setFeedbackError(true);
            return;
        }
        setBusy(true);
        try {
            await requestPasswordReset(email);
            setFeedback('If an account exists for this address, a password reset link will be sent.');
        }
        catch (error) {
            setFeedback(getAuthenticationErrorMessage(error, 'The reset link could not be sent. Try again.'));
            setFeedbackError(true);
        }
        finally {
            setBusy(false);
        }
    }
    return (<AuthRoute>
      <AuthShell>
        <AuthSectionTitle title="Reset Password" subtitle="Enter your email to receive password reset instructions"/>
        {!isSupabaseConfigured ? (<AuthMessage error>Supabase setup is required to send a password reset email.</AuthMessage>) : null}
        <AuthInput autoCapitalize="none" autoComplete="email" icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }} keyboardType="email-address" label="Email Address" onChangeText={setEmail} placeholder="name@example.com" textContentType="emailAddress" value={email}/>
        {feedback ? <AuthMessage error={feedbackError}>{feedback}</AuthMessage> : null}
        <AuthButton title="Send Reset Link" icon={{ ios: 'paperplane.fill', android: 'send', web: 'send' }} loading={busy} disabled={!isSupabaseConfigured} onPress={sendReset}/>
        <View style={styles.backLink}>
          <AuthLink onPress={() => router.replace('/login')}>Remember your password? Login</AuthLink>
        </View>
      </AuthShell>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    backLink: { alignItems: 'center', marginTop: 18 },
});
