import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthCheckbox, AuthInput, AuthLink, AuthMessage, AuthSectionTitle, AuthShell, authColors, } from '@/components/auth-ui';
import { RegistrationPhoneInput } from '@/components/registration-phone-input';
import { getAuthenticationErrorMessage, register, } from '@/services/supabase/auth';
import { isSupabaseConfigured } from '@/services/supabase/config';
import { getE164PhoneNumber } from '@/services/phone-numbers';
export default function RegisterScreen() {
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [countryCode, setCountryCode] = useState('RW');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [termsAccepted, setTermsAccepted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [feedbackError, setFeedbackError] = useState(false);
    const [validationErrors, setValidationErrors] = useState({});
    function setError(msg) {
        setFeedback(msg);
        setFeedbackError(true);
    }
    function clearFeedback() {
        setFeedback('');
        setFeedbackError(false);
    }
    async function submit() {
        clearFeedback();
        const emailTrimmed = email.trim().toLowerCase();
        const e164PhoneNumber = getE164PhoneNumber(phoneNumber, countryCode);
        const nextErrors = {};
        if (!fullName.trim()) nextErrors.fullName = 'Enter your full name.';
        if (!emailTrimmed) {
            nextErrors.email = 'Enter your email address.';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
            nextErrors.email = 'Enter a valid email address (e.g. name@example.com).';
        }
        if (!phoneNumber.trim()) {
            nextErrors.phoneNumber = 'Enter your phone number.';
        } else if (!e164PhoneNumber) {
            nextErrors.phoneNumber = 'Enter a valid phone number for the selected country.';
        }
        if (!password) {
            nextErrors.password = 'Enter a password.';
        } else if (password.length < 8) {
            nextErrors.password = 'Password must be at least 8 characters long.';
        } else if (!/[a-z]/.test(password)) {
            nextErrors.password = 'Password must include at least one lowercase letter.';
        } else if (!/[A-Z]/.test(password)) {
            nextErrors.password = 'Password must include at least one uppercase letter.';
        } else if (!/\d/.test(password)) {
            nextErrors.password = 'Password must include at least one number.';
        }
        if (password !== confirmPassword) {
            nextErrors.confirmPassword = 'Passwords do not match. Re-enter your password.';
        } else if (!confirmPassword) {
            nextErrors.confirmPassword = 'Confirm your password.';
        }
        setValidationErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) return;
        if (!termsAccepted) {
            setError('Agree to the Terms and Conditions to continue.');
            return;
        }
        if (!isSupabaseConfigured) {
            setError('Supabase is not configured. Add the project values to .env before registering.');
            return;
        }
        // ── Send to Supabase ────────────────────────────────────────────────────
        setBusy(true);
        try {
            await register({ fullName: fullName.trim(), email: emailTrimmed, phoneNumber: e164PhoneNumber, password });
            // Registration succeeded — auth state change handles navigation
        }
        catch (error) {
            setError(getAuthenticationErrorMessage(error, 'Account creation failed. Please try again.'));
        }
        finally {
            setBusy(false);
        }
    }
    return (<AuthRoute>
      <AuthShell>
        <AuthSectionTitle title="Create Account" subtitle="Join PACS today"/>

        {!isSupabaseConfigured ? (<AuthMessage error>Supabase setup is required to create an account.</AuthMessage>) : null}

        <AuthInput autoCapitalize="words" autoComplete="name" error={validationErrors.fullName} icon={{ ios: 'person.fill', android: 'person', web: 'person' }} label="Full Name" onChangeText={(value) => { setFullName(value); setValidationErrors((errors) => ({ ...errors, fullName: undefined })); }} placeholder="Your full name" textContentType="name" value={fullName}/>
        <AuthInput autoCapitalize="none" autoComplete="email" autoCorrect={false} error={validationErrors.email} icon={{ ios: 'envelope.fill', android: 'mail', web: 'mail' }} keyboardType="email-address" label="Email Address" onChangeText={(value) => { setEmail(value); setValidationErrors((errors) => ({ ...errors, email: undefined })); }} placeholder="name@example.com" textContentType="emailAddress" value={email}/>
        <RegistrationPhoneInput countryCode={countryCode} error={validationErrors.phoneNumber} onChangeCountry={(value) => { setCountryCode(value); setValidationErrors((errors) => ({ ...errors, phoneNumber: undefined })); }} onChangeText={(value) => { setPhoneNumber(value); setValidationErrors((errors) => ({ ...errors, phoneNumber: undefined })); }} value={phoneNumber}/>
        <AuthInput autoComplete="new-password" error={validationErrors.password} icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} label="Password" onChangeText={(value) => { setPassword(value); setValidationErrors((errors) => ({ ...errors, password: undefined, confirmPassword: undefined })); }} placeholder="At least 8 characters" secureTextEntry secureVisible={passwordVisible} onToggleSecure={() => setPasswordVisible((v) => !v)} textContentType="newPassword" value={password}/>
        <AuthInput autoComplete="new-password" error={validationErrors.confirmPassword} icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} label="Confirm Password" onChangeText={(value) => { setConfirmPassword(value); setValidationErrors((errors) => ({ ...errors, confirmPassword: undefined })); }} placeholder="Re-enter your password" secureTextEntry secureVisible={passwordVisible} onToggleSecure={() => setPasswordVisible((v) => !v)} textContentType="newPassword" value={confirmPassword}/>

        <AuthCheckbox checked={termsAccepted} onPress={() => setTermsAccepted((v) => !v)}>
          I agree to the Terms and Conditions
        </AuthCheckbox>

        {feedback ? (<AuthMessage error={feedbackError}>{feedback}</AuthMessage>) : null}

        <AuthButton title="Create Account" icon={{ ios: 'person.badge.plus', android: 'person_add', web: 'person_add' }} variant="primary" loading={busy} disabled={!isSupabaseConfigured || busy} onPress={submit}/>

        <View style={styles.loginRow}>
          <Text style={styles.loginPrompt}>Already have an account? </Text>
          <AuthLink onPress={() => router.replace('/login')}>Login</AuthLink>
        </View>

        <Text style={styles.approvalNote}>
          Register with a valid email and password. You will be signed in automatically.
        </Text>
      </AuthShell>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    loginRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 16 },
    loginPrompt: { color: authColors.ink, fontSize: 12 },
    approvalNote: { color: authColors.muted, fontSize: 11, lineHeight: 16, marginTop: 12, textAlign: 'center' },
});
