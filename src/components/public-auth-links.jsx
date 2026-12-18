import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { authColors } from '@/components/auth-ui';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { isSupabaseConfigured } from '@/services/supabase/config';
export function PublicAuthLinks({ compact = false }) {
    const { user } = useSmartPacsAuth();
    if (user)
        return null;
    return (<View style={[styles.panel, compact && styles.compactPanel]}>
      {!compact && (<View style={styles.copy}>
          <Text style={styles.title}>System access</Text>
          <Text style={styles.description}>
            {isSupabaseConfigured
                ? 'Log in or register to access your PACS account.'
                : 'Supabase setup required to use account features.'}
          </Text>
        </View>)}
      <View style={[styles.actions, compact && styles.compactActions]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Login" accessibilityHint="Opens the system login form" hitSlop={6} onPress={() => router.push('/login')} style={({ pressed }) => [
            styles.button,
            compact && styles.compactButton,
            styles.loginButton,
            pressed && styles.pressed,
        ]}>
          <Text style={[styles.buttonText, styles.loginText]}>Login</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Register" accessibilityHint="Opens the system registration form" hitSlop={6} onPress={() => router.push('/register')} style={({ pressed }) => [
            styles.button,
            compact && styles.compactButton,
            styles.registerButton,
            pressed && styles.pressed,
        ]}>
          <Text style={[styles.buttonText, styles.registerText]}>Register</Text>
        </Pressable>
      </View>
    </View>);
}
const styles = StyleSheet.create({
    panel: {
        alignItems: 'center',
        alignSelf: 'center',
        backgroundColor: authColors.white,
        borderColor: authColors.line,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 18,
        maxWidth: 480,
        padding: 14,
        width: '100%',
    },
    compactPanel: {
        alignItems: 'stretch',
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderRadius: 0,
        borderWidth: 0,
        flexDirection: 'row',
        gap: 10,
        marginBottom: 14,
        padding: 0,
    },
    copy: { alignItems: 'center', marginBottom: 12 },
    title: { color: authColors.navy, fontSize: 13, fontWeight: '700' },
    description: { color: authColors.muted, fontSize: 11, lineHeight: 16, marginTop: 4, textAlign: 'center' },
    actions: { alignItems: 'center', gap: 8, width: '100%' },
    compactActions: { flexDirection: 'row', gap: 10 },
    button: {
        alignItems: 'center',
        borderRadius: 8,
        justifyContent: 'center',
        minHeight: 48,
        maxWidth: 280,
        width: '100%',
    },
    compactButton: { flex: 1, minHeight: 44, maxWidth: undefined, width: undefined },
    loginButton: { backgroundColor: authColors.navy },
    registerButton: { backgroundColor: authColors.lightBlue },
    buttonText: { fontSize: 12, fontWeight: '700' },
    loginText: { color: authColors.white },
    registerText: { color: authColors.navy },
    pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
