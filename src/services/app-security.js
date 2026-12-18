import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
const APP_PIN_KEY = 'smartpacs.app.pin';
const BIOMETRIC_ENABLED_KEY = 'smartpacs.app.biometric';
export async function saveAppPin(pin) {
    const cleanPin = pin.trim();
    if (!/^\d{4,8}$/.test(cleanPin)) {
        throw new Error('Use a 4 to 8 digit app PIN.');
    }
    await SecureStore.setItemAsync(APP_PIN_KEY, cleanPin);
}
export async function clearAppPin() {
    await SecureStore.deleteItemAsync(APP_PIN_KEY);
}
export async function getAppPin() {
    return SecureStore.getItemAsync(APP_PIN_KEY);
}
export async function hasAppPin() {
    return Boolean(await getAppPin());
}
export async function canUseBiometricAuthentication() {
    if (Platform.OS === 'web')
        return false;
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHardware && isEnrolled;
}
export async function isBiometricAuthenticationEnabled() {
    const enabled = Platform.OS === 'web'
        ? await AsyncStorage.getItem(BIOMETRIC_ENABLED_KEY)
        : await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
    return enabled === 'true';
}
export async function setBiometricAuthenticationEnabled(enabled) {
    if (Platform.OS === 'web') {
        await AsyncStorage.setItem(BIOMETRIC_ENABLED_KEY, String(enabled));
        return;
    }
    await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, String(enabled));
}
export async function authenticateWithBiometrics() {
    const available = await canUseBiometricAuthentication();
    if (!available) {
        throw new Error('Biometric authentication is not available on this device.');
    }
    const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authenticate to access PACS',
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use device passcode',
        disableDeviceFallback: false,
    });
    if (!result.success) {
        throw new Error(result.error ?? 'Authentication failed');
    }
    return true;
}
