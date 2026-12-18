import { AuthRoute } from '@/components/auth-route';
import {
    AuthButton,
    AuthCheckbox,
    AuthInput,
    AuthLink,
    AuthMessage,
    AuthSectionTitle,
    AuthShell,
    authColors,
} from '@/components/auth-ui';
import {
    getAuthenticationErrorMessage,
    signIn,
} from '@/services/supabase/auth';
import { isSupabaseConfigured } from '@/services/supabase/config';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export default function LoginScreen() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [remember, setRemember] = useState(true);
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [feedbackError, setFeedbackError] = useState(false);
    const passwordRef = useRef(null);

    async function submit() {
        setFeedback('');
        setFeedbackError(false);

        if (!isSupabaseConfigured) {
            setFeedback('Supabase is not configured. Add the project values to .env before signing in.');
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
            await signIn(email, password, remember);
        } catch (error) {
            setFeedback(getAuthenticationErrorMessage(error, 'Sign in failed. Please try again.'));
            setFeedbackError(true);
        } finally {
            setBusy(false);
        }
    }

    return (
        <AuthRoute>
            <AuthShell>
                <AuthSectionTitle title="Login" subtitle="Sign in to your account" />

                {!isSupabaseConfigured ? (
                    <AuthMessage error>
                        Supabase setup is required to use account access.
                    </AuthMessage>
                ) : null}

                <AuthInput
                    autoCapitalize="none"
                    autoComplete="email"
                    icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }}
                    keyboardType="email-address"
                    label="Email Address"
                    onChangeText={setEmail}
                    placeholder="name@example.com"
                    returnKeyType="next"
                    textContentType="emailAddress"
                    value={email}
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    blurOnSubmit={false}
                />

                <AuthInput
                    ref={passwordRef}
                    autoComplete="current-password"
                    icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }}
                    label="Password"
                    onChangeText={setPassword}
                    onSubmitEditing={submit}
                    placeholder="Enter your password"
                    returnKeyType="go"
                    secureTextEntry
                    secureVisible={passwordVisible}
                    onToggleSecure={() => setPasswordVisible((visible) => !visible)}
                    value={password}
                />

                <View style={styles.options}>
                    <AuthCheckbox
                        checked={remember}
                        onPress={() => setRemember((value) => !value)}
                    >
                        Remember me
                    </AuthCheckbox>
                </View>

                {feedback ? (
                    <AuthMessage error={feedbackError}>{feedback}</AuthMessage>
                ) : null}

                <AuthButton
                    title="Login"
                    icon={{ ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' }}
                    loading={busy}
                    disabled={!isSupabaseConfigured}
                    onPress={submit}
                />

                <View style={styles.forgotPasswordRow}>
                    <AuthLink onPress={() => router.push('/forgot-password')}>
                        Forgot Password?
                    </AuthLink>
                </View>

                <View style={styles.separator}>
                    <View style={styles.rule} />
                    <Text style={styles.separatorText}>or</Text>
                    <View style={styles.rule} />
                </View>

                <View style={styles.registerRow}>
                    <Text style={styles.registerPrompt}>Don&apos;t have an account? </Text>
                    <AuthLink onPress={() => router.push('/register')}>Register</AuthLink>
                </View>

                <View style={styles.adminRow}>
                    <AuthLink onPress={() => router.push('/admin-login')}>
                        Administrator login →
                    </AuthLink>
                </View>
            </AuthShell>
        </AuthRoute>
    );
}

const styles = StyleSheet.create({
    options: { marginBottom: 12 },
    forgotPasswordRow: { alignItems: 'center', marginTop: 12 },
    separator: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 17 },
    rule: { flex: 1, height: 1, backgroundColor: authColors.line },
    separatorText: { color: authColors.muted, fontSize: 11 },
    registerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
    registerPrompt: { color: authColors.ink, fontSize: 12 },
    adminRow: {
        alignItems: 'center',
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: authColors.line,
    },
});