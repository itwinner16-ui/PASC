import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-url-polyfill/auto';
import { SmartPacsAuthProvider } from '@/hooks/use-smartpacs-auth';
import { SystemPreferencesProvider } from '@/hooks/use-system-preferences';
export default function RootLayout() {
    return (<SmartPacsAuthProvider>
      <SystemPreferencesProvider>
        <StatusBar style="dark" animated/>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(app)"/>
          <Stack.Screen name="welcome"/>
          <Stack.Screen name="login"/>
          <Stack.Screen name="register"/>
          <Stack.Screen name="forgot-password"/>
          <Stack.Screen name="pending-approval"/>
          <Stack.Screen name="access-denied"/>
          <Stack.Screen name="admin"/>
          <Stack.Screen name="admin-login"/>
          <Stack.Screen name="unlock"/>
        </Stack>
      </SystemPreferencesProvider>
    </SmartPacsAuthProvider>);
}
