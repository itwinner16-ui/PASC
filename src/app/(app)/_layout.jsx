import { StatusBar } from 'expo-status-bar';
import AppTabs from '@/components/app-tabs';
import { AuthRoute } from '@/components/auth-route';
import { PacsBrandBanner } from '@/components/pacs-brand-banner';
import { SmartPacsTelemetryProvider } from '@/hooks/use-smartpacs-telemetry';
import { useSystemPreferences } from '@/hooks/use-system-preferences';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
export default function ProtectedAppLayout() {
    const { preferences } = useSystemPreferences();
    return (<AuthRoute>
      <StatusBar style={preferences.colorMode === 'dark' ? 'light' : 'dark'} animated/>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <PacsBrandBanner />
        <SmartPacsTelemetryProvider>
          <AppTabs />
        </SmartPacsTelemetryProvider>
      </SafeAreaView>
    </AuthRoute>);
}
const styles = StyleSheet.create({
    safeArea: { flex: 1 },
});
