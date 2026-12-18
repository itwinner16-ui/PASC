import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import {
  authenticateWithBiometrics,
  canUseBiometricAuthentication,
} from '@/services/app-security';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Delete'];

export default function AccessControlScreen() {
  const palette = usePacsPalette();
  const s = useMemo(() => makeStyles(palette), [palette]);

  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [checkingBiometric, setCheckingBiometric] = useState(true);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;

    canUseBiometricAuthentication()
      .then((available) => {
        if (active) setBiometricAvailable(available);
      })
      .catch((error) => {
        if (active) {
          setFeedback({
            type: 'error',
            text: error instanceof Error
              ? error.message
              : 'Biometric check failed.',
          });
        }
      })
      .finally(() => {
        if (active) setCheckingBiometric(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function pressKey(key) {
    setFeedback(null);

    if (key === 'Clear') {
      setPassword('');
    } else if (key === 'Delete') {
      setPassword((value) => value.slice(0, -1));
    } else {
      setPassword((value) => value.length < 8 ? value + key : value);
    }
  }

  async function verifyPhoneBiometric() {
    setBiometricBusy(true);
    setFeedback(null);

    try {
      await authenticateWithBiometrics();
      setFeedback({
        type: 'success',
        text: 'Phone biometric verified.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error instanceof Error
          ? error.message
          : 'Biometric verification failed.',
      });
    } finally {
      setBiometricBusy(false);
    }
  }

  const passwordLengthValid = password.length >= 4 && password.length <= 8;

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        <Text accessibilityRole="header" style={s.title}>
          Access Verification
        </Text>
        <Text style={s.subtitle}>Choose an authentication method</Text>

        {feedback ? (
          <Text
            accessibilityRole="alert"
            style={[
              s.feedback,
              feedback.type === 'error' ? s.errorFeedback : s.successFeedback,
            ]}
          >
            {feedback.text}
          </Text>
        ) : null}

        <View style={s.card}>
          <View style={s.cardHeader}>
            <View style={s.iconCircle}>
              <Text style={s.iconText}>BIO</Text>
            </View>
            <View style={s.cardHeading}>
              <Text style={s.cardTitle}>Phone Biometric</Text>
              <Text style={s.cardSubtitle}>Android device</Text>
            </View>
            <View
              style={[
                s.statusPill,
                biometricAvailable ? s.statusReady : s.statusSetup,
              ]}
            >
              <Text
                style={[
                  s.statusText,
                  biometricAvailable ? s.readyText : s.setupText,
                ]}
              >
                {checkingBiometric
                  ? 'Checking'
                  : biometricAvailable
                    ? 'Ready'
                    : 'Setup needed'}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityHint="Prompts for the biometric enrolled on this phone"
            disabled={!biometricAvailable || checkingBiometric || biometricBusy}
            onPress={verifyPhoneBiometric}
            style={({ pressed }) => [
              s.primaryButton,
              (!biometricAvailable || checkingBiometric || biometricBusy) &&
                s.disabledButton,
              pressed && biometricAvailable && s.pressedButton,
            ]}
          >
            {biometricBusy ? (
              <ActivityIndicator color={palette.white} />
            ) : (
              <Text style={s.primaryButtonText}>
                Verify with phone biometric
              </Text>
            )}
          </Pressable>
        </View>

        <View style={s.card}>
          <View style={s.cardHeader}>
            <View style={s.iconCircle}>
              <Text style={s.iconText}>AS608</Text>
            </View>
            <View style={s.cardHeading}>
              <Text style={s.cardTitle}>ESP32 Fingerprint</Text>
              <Text style={s.cardSubtitle}>AS608 sensor</Text>
            </View>
            <View style={[s.statusPill, s.statusSetup]}>
              <Text style={[s.statusText, s.setupText]}>Setup needed</Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: true }}
            disabled
            style={[s.secondaryButton, s.disabledButton]}
          >
            <Text style={s.secondaryButtonText}>Fingerprint setup required</Text>
          </Pressable>
        </View>

        <View style={s.card}>
          <View style={s.cardHeader}>
            <View style={s.iconCircle}>
              <Text style={s.iconText}>••••</Text>
            </View>
            <View style={s.cardHeading}>
              <Text style={s.cardTitle}>Access Password</Text>
              <Text style={s.cardSubtitle}>4–8 numeric digits</Text>
            </View>
            <View style={[s.statusPill, s.statusSetup]}>
              <Text style={[s.statusText, s.setupText]}>Setup needed</Text>
            </View>
          </View>

          <View
            accessibilityLabel={`${password.length} digits entered`}
            style={s.passwordDisplay}
          >
            {Array.from({ length: 4}, (_, index) => (
              <View
                key={index}
                style={[
                  s.passwordDot,
                  index < password.length && s.passwordDotFilled,
                ]}
              />
            ))}
          </View>

          <View style={s.keypad}>
            {KEYS.map((key) => {
              const isUtility = key === 'Clear' || key === 'Delete';
              const isDigitDisabled =
                !isUtility && password.length >= 4;

              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    key === 'Delete'
                      ? 'Delete last digit'
                      : key === 'Clear'
                        ? 'Clear password'
                        : key
                  }
                  accessibilityState={{ disabled: isDigitDisabled }}
                  disabled={isDigitDisabled}
                  onPress={() => pressKey(key)}
                  style={({ pressed }) => [
                    s.key,
                    isUtility && s.utilityKey,
                    isDigitDisabled && s.disabledButton,
                    pressed && !isDigitDisabled && s.pressedButton,
                  ]}
                >
                  <Text style={isUtility ? s.utilityKeyText : s.keyText}>
                    {key}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: true }}
            disabled
            style={[
              s.primaryButton,
              (!passwordLengthValid || true) && s.disabledButton,
              
            ]}
          >
            <Text style={s.primaryButtonText}>Verify password</Text>
          </Pressable>

          <Text style={s.note}>
            Secure Supabase verification must be configured before this can be used.
          </Text>
        </View>

        <Text style={s.footerNote}>
          Authentication does not grant device permission.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(p) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.page },
    content: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      padding: 18,
      paddingBottom: 36,
      gap: 14,
    },
    title: { color: p.heading, fontSize: 24, fontWeight: '800' },
    subtitle: { color: p.muted, fontSize: 13, marginTop: -8 },
    card: {
      backgroundColor: p.surface,
      borderWidth: 1,
      borderColor: p.border,
      borderRadius: 16,
      padding: 16,
      gap: 14,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    iconCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: p.blueSoft,
    },
    iconText: { color: p.accent, fontSize: 10, fontWeight: '800' },
    cardHeading: { flex: 1, gap: 3 },
    cardTitle: { color: p.heading, fontSize: 14, fontWeight: '800' },
    cardSubtitle: { color: p.muted, fontSize: 11 },
    statusPill: {
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    statusReady: { backgroundColor: p.greenSoft },
    statusSetup: { backgroundColor: p.surfaceAlt },
    statusText: { fontSize: 9, fontWeight: '800' },
    readyText: { color: p.green },
    setupText: { color: p.muted },
    primaryButton: {
      minHeight: 50,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
      backgroundColor: p.accent,
    },
    primaryButtonText: {
      color: p.white,
      fontSize: 12,
      fontWeight: '800',
      textAlign: 'center',
    },
    secondaryButton: {
      minHeight: 48,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: p.border,
      paddingHorizontal: 12,
    },
    secondaryButtonText: {
      color: p.muted,
      fontSize: 12,
      fontWeight: '700',
      textAlign: 'center',
    },
    disabledButton: { opacity: 0.5 },
    pressedButton: { opacity: 0.78 },
    passwordDisplay: {
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: p.border,
      backgroundColor: p.page,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 13,
    },
    passwordDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      borderWidth: 1,
      borderColor: p.muted,
    },
    passwordDotFilled: {
      backgroundColor: p.accent,
      borderColor: p.accent,
    },
    keypad: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      gap: 2,
    },
    key: {
      width: '31%',
      minHeight: 48,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: p.border,
      backgroundColor: p.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    utilityKey: { backgroundColor: p.blueSoft },
    keyText: { color: p.heading, fontSize: 18, fontWeight: '700' },
    utilityKeyText: { color: p.accent, fontSize: 11, fontWeight: '800' },
    feedback: {
      borderRadius: 10,
      padding: 11,
      fontSize: 12,
      lineHeight: 17,
    },
    errorFeedback: { color: p.red, backgroundColor: p.redSoft },
    successFeedback: { color: p.green, backgroundColor: p.greenSoft },
    note: { color: p.muted, fontSize: 11, lineHeight: 16 },
    footerNote: {
      color: p.muted,
      fontSize: 11,
      textAlign: 'center',
      paddingVertical: 4,
    },
  });
}