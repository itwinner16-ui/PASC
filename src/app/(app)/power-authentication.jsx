/**
 * PowerAuthenticationScreen
 *
 * Rules per prompt:
 *   POWER ON  — requires fresh authentication: PIN *or* fingerprint (not both)
 *   POWER OFF — session-only, NO re-authentication required
 *
 * Supabase link:
 *   verifyPowerOperation() → verify-power-operation Edge Function
 *   → checks session, account status, permission, safety readings
 *   → returns one-time command token
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import {
    authenticateWithBiometrics,
    canUseBiometricAuthentication,
} from '@/services/app-security';
import { verifyPowerOperation } from '@/services/supabase/device-access';

export default function PowerAuthenticationScreen() {
  const { deviceId, deviceName, operation } = useLocalSearchParams();
  const palette = usePacsPalette();
  const s = makeStyles(palette);
  const pinRef = useRef(null);

  const isOn = operation === 'POWER_ON';

  const [pin,          setPin]          = useState('');
  const [busy,         setBusy]         = useState(false);
  const [error,        setError]        = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);
  const [authMethod,   setAuthMethod]   = useState('pin'); // 'pin' | 'fingerprint'

  useEffect(() => {
    // Check fingerprint availability
    canUseBiometricAuthentication().then(setBioAvailable);

    // POWER OFF: skip auth — execute immediately with session only
    if (!isOn) {
      setBusy(true);
      void executePowerOff();
    }
  }, []);

  // ── POWER OFF: session-only, no PIN/fingerprint ────────────────────
  async function executePowerOff() {
    try {
      // Empty string signals POWER_OFF path in Edge Function
      const result = await verifyPowerOperation(deviceId, 'POWER_OFF', '');
      router.replace({
        pathname: '/device-usage-history',
        params: {
          deviceId,
          deviceName,
          operation: 'POWER_OFF',
          commandId:      result?.commandId ?? '',
          justAuthorised: '1',
        },
      });
    } catch (err) {
      setBusy(false);
      setError(err.message ?? 'Power OFF failed. Please try again.');
    }
  }

  // ── POWER ON via PIN ───────────────────────────────────────────────
  async function handlePinVerify() {
    setError('');
    const trimmed = pin.trim();
    if (!trimmed || trimmed.length < 4) {
      setError('Enter your 4–8 digit PIN.');
      return;
    }
    setBusy(true);
    try {
      const result = await verifyPowerOperation(deviceId, 'POWER_ON', trimmed);
      router.replace({
        pathname: '/device-usage-history',
        params: {
          deviceId,
          deviceName,
          operation: 'POWER_ON',
          commandId:      result?.commandId ?? '',
          justAuthorised: '1',
        },
      });
    } catch (err) {
      setPin('');
      setError(err.message ?? 'Authorisation failed. Check your PIN.');
      setBusy(false);
      pinRef.current?.focus();
    }
  }

  // ── POWER ON via Fingerprint ───────────────────────────────────────
  async function handleFingerprintVerify() {
    setError('');
    setBusy(true);
    try {
      // Device-bound biometric challenge
      await authenticateWithBiometrics();
      // Send fingerprint marker to Edge Function
      const result = await verifyPowerOperation(deviceId, 'POWER_ON', '__fingerprint__');
      router.replace({
        pathname: '/device-usage-history',
        params: {
          deviceId,
          deviceName,
          operation: 'POWER_ON',
          commandId:      result?.commandId ?? '',
          justAuthorised: '1',
        },
      });
    } catch (err) {
      setError(err.message ?? 'Fingerprint authorisation failed.');
      setBusy(false);
    }
  }

  // ── POWER OFF loading screen ───────────────────────────────────────
  if (!isOn) {
    return (
      <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
        <View style={s.container}>
          <View style={[s.opBanner, s.bannerOff]}>
            <Text style={s.opEmoji}>⏹</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.opLabel}>OPERATION</Text>
              <Text style={[s.opName, s.opNameOff]}>POWER OFF</Text>
              <Text style={s.opDevice}>{deviceName}</Text>
            </View>
          </View>
          <View style={s.offBox}>
            <ActivityIndicator color={palette.red} size="large" />
            <Text style={s.offText}>
              Sending Power OFF command…{'\n'}No re-authentication required.
            </Text>
          </View>
          {error ? (
            <>
              <Text style={s.error}>{error}</Text>
              <Pressable style={[s.btn, s.btnOff]}
                onPress={() => { setError(''); setBusy(true); void executePowerOff(); }}>
                <Text style={s.btnText}>Retry Power OFF</Text>
              </Pressable>
              <Pressable style={s.cancelBtn} onPress={() => router.back()}>
                <Text style={s.cancelText}>Cancel</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  // ── POWER ON: auth UI ──────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.container}>

        <Pressable style={s.back} onPress={() => router.back()} disabled={busy}>
          <Text style={s.backText}>✕  Cancel</Text>
        </Pressable>

        {/* Operation banner */}
        <View style={[s.opBanner, s.bannerOn]}>
          <Text style={s.opEmoji}>⚡</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.opLabel}>OPERATION</Text>
            <Text style={[s.opName, s.opNameOn]}>POWER ON</Text>
            <Text style={s.opDevice}>{deviceName}</Text>
          </View>
        </View>

        {/* Security notice */}
        <View style={s.notice}>
          <Text style={s.noticeText}>
            🔐  Fresh authentication required for every POWER ON.{'\n'}
            Use PIN or fingerprint — one is enough.
          </Text>
        </View>

        {/* Method selector — only show fingerprint tab if available */}
        <View style={s.methodRow}>
          <Pressable
            style={[s.methodBtn, authMethod === 'pin' && s.methodActive]}
            onPress={() => setAuthMethod('pin')}>
            <Text style={[s.methodText, authMethod === 'pin' && s.methodTextActive]}>
              🔢  PIN
            </Text>
          </Pressable>
          {bioAvailable ? (
            <Pressable
              style={[s.methodBtn, authMethod === 'fingerprint' && s.methodActive]}
              onPress={() => setAuthMethod('fingerprint')}>
              <Text style={[s.methodText, authMethod === 'fingerprint' && s.methodTextActive]}>
                👆  Fingerprint
              </Text>
            </Pressable>
          ) : null}
        </View>

        {/* PIN entry */}
        {authMethod === 'pin' ? (
          <>
            <Text style={s.label}>Enter your PACS PIN</Text>
            <TextInput
              ref={pinRef}
              style={[s.pinInput, error ? s.pinInputErr : null]}
              value={pin}
              onChangeText={setPin}
              placeholder="● ● ● ●"
              placeholderTextColor={palette.muted}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={8}
              autoFocus
              onSubmitEditing={handlePinVerify}
              editable={!busy}
            />
            {error ? <Text style={s.error}>{error}</Text> : null}
            <Pressable
              style={[s.btn, s.btnOn, (busy || pin.length < 4) && s.btnDisabled]}
              disabled={busy || pin.length < 4}
              onPress={handlePinVerify}>
              <Text style={s.btnText}>{busy ? 'Verifying…' : 'Authorise Power ON'}</Text>
            </Pressable>
          </>
        ) : null}

        {/* Fingerprint */}
        {authMethod === 'fingerprint' && bioAvailable ? (
          <>
            <View style={s.fpBox}>
              <Text style={s.fpEmoji}>👆</Text>
              <Text style={s.fpTitle}>Fingerprint Authentication</Text>
              <Text style={s.fpDesc}>
                Tap the button below and place your finger on the sensor to
                authorise Power ON for{' '}
                <Text style={{ fontWeight: '800' }}>{deviceName}</Text>.
              </Text>
            </View>
            {error ? <Text style={s.error}>{error}</Text> : null}
            <Pressable
              style={[s.btn, s.btnOn, busy && s.btnDisabled]}
              disabled={busy}
              onPress={handleFingerprintVerify}>
              <Text style={s.btnText}>
                {busy ? 'Authenticating…' : '👆  Authenticate with Fingerprint'}
              </Text>
            </Pressable>
          </>
        ) : null}

      </View>
    </SafeAreaView>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:          { flex: 1, backgroundColor: p.page },
  container:     { flex: 1, padding: 24, maxWidth: 480, alignSelf: 'center', width: '100%' },
  back:          { marginTop: 8, marginBottom: 24, alignSelf: 'flex-start' },
  backText:      { color: p.muted, fontSize: 14, fontWeight: '600' },
  opBanner:      { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 16, padding: 20, marginBottom: 20 },
  bannerOn:      { backgroundColor: p.blueSoft,  borderWidth: 2, borderColor: p.accent },
  bannerOff:     { backgroundColor: p.redSoft,   borderWidth: 2, borderColor: p.red },
  opEmoji:       { fontSize: 36 },
  opLabel:       { color: p.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  opName:        { fontSize: 22, fontWeight: '800', marginTop: 2 },
  opNameOn:      { color: p.accent },
  opNameOff:     { color: p.red },
  opDevice:      { color: p.text, fontSize: 14, marginTop: 4, fontWeight: '600' },
  offBox:        { alignItems: 'center', gap: 16, padding: 24 },
  offText:       { color: p.muted, fontSize: 14, textAlign: 'center', lineHeight: 22 },
  notice:        { backgroundColor: p.surfaceAlt, borderRadius: 12, padding: 14, marginBottom: 20 },
  noticeText:    { color: p.muted, fontSize: 12, lineHeight: 19 },
  methodRow:     { flexDirection: 'row', gap: 10, marginBottom: 20 },
  methodBtn:     { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1.5, borderColor: p.border, backgroundColor: p.surface },
  methodActive:  { borderColor: p.accent, backgroundColor: p.blueSoft },
  methodText:    { color: p.muted, fontSize: 13, fontWeight: '700' },
  methodTextActive: { color: p.accent, fontWeight: '800' },
  label:         { color: p.heading, fontSize: 14, fontWeight: '700', marginBottom: 10 },
  pinInput:      { backgroundColor: p.surface, borderWidth: 2, borderColor: p.border, borderRadius: 14, padding: 18, fontSize: 28, letterSpacing: 14, color: p.text, textAlign: 'center', marginBottom: 8 },
  pinInputErr:   { borderColor: p.red },
  error:         { color: p.red, fontSize: 13, textAlign: 'center', marginBottom: 14, lineHeight: 19 },
  fpBox:         { alignItems: 'center', backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, padding: 24, marginBottom: 20 },
  fpEmoji:       { fontSize: 56, marginBottom: 12 },
  fpTitle:       { color: p.heading, fontSize: 16, fontWeight: '800', marginBottom: 8 },
  fpDesc:        { color: p.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  btn:           { minHeight: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 14, marginTop: 8 },
  btnOn:         { backgroundColor: p.accent },
  btnOff:        { backgroundColor: p.red },
  btnText:       { color: p.white, fontSize: 16, fontWeight: '800' },
  btnDisabled:   { opacity: 0.45 },
  cancelBtn:     { alignItems: 'center', paddingVertical: 14 },
  cancelText:    { color: p.muted, fontSize: 14 },
});
