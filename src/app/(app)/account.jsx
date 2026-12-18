import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PublicAuthLinks } from '@/components/public-auth-links';
import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { signOut } from '@/services/supabase/auth';
export default function AccountScreen() {
    const palette = usePacsPalette();
    const styles = useMemo(() => createStyles(palette), [palette]);
    const { user, profile } = useSmartPacsAuth();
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
    return (<SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>SECURE PROFILE</Text>
        <Text style={styles.title}>Account</Text>
        <PublicAuthLinks />
        <View style={styles.card}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(profile?.fullName ?? user?.email ?? 'S').slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <Text style={styles.name}>{profile?.fullName ?? 'PACS user'}</Text>
          <Text style={styles.value}>{profile?.email ?? user?.email}</Text>
          <Text style={styles.value}>{profile?.phoneNumber || 'No phone number on file'}</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{profile?.role.replace('_', ' ') ?? 'AUTHORIZED USER'}</Text>
          </View>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Back to PACS</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={logOut} style={styles.signOutButton}>
          <Text style={styles.signOutText}>{busy ? 'Please wait...' : 'Sign out'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>);
}
function createStyles(palette) {
    return StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: palette.page },
        content: { width: '100%', maxWidth: 620, alignSelf: 'center', padding: 20, paddingTop: 16 },
        eyebrow: { color: palette.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
        title: { color: palette.heading, fontSize: 27, fontWeight: '800', marginTop: 3, marginBottom: 18 },
        card: { alignItems: 'center', padding: 22, backgroundColor: palette.surface, borderRadius: 16 },
        avatar: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceAlt },
        avatarText: { color: palette.accent, fontSize: 24, fontWeight: '800' },
        name: { color: palette.heading, fontSize: 18, fontWeight: '800', marginTop: 13 },
        value: { color: palette.muted, fontSize: 12, marginTop: 5 },
        badge: { marginTop: 14, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: palette.surfaceAlt },
        badgeText: { color: palette.accent, fontSize: 10, fontWeight: '800' },
        error: { color: palette.red, fontSize: 12, backgroundColor: palette.surface, borderRadius: 10, padding: 12, marginVertical: 10 },
        secondaryButton: { minHeight: 46, justifyContent: 'center', alignItems: 'center', borderRadius: 999, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.surface, marginTop: 18 },
        secondaryText: { color: palette.accent, fontSize: 13, fontWeight: '700' },
        signOutButton: { minHeight: 46, justifyContent: 'center', alignItems: 'center', borderRadius: 999, backgroundColor: palette.brandSurface, marginTop: 10 },
        signOutText: { color: palette.onBrand, fontSize: 13, fontWeight: '700' },
    });
}
