import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { submitAccessRequest } from '@/services/supabase/device-access';

const DURATION_OPTIONS = [
  { label: 'No expiry',  value: null },
  { label: '1 hour',     value: 1 },
  { label: '8 hours',    value: 8 },
  { label: '1 day',      value: 24 },
  { label: '1 week',     value: 168 },
  { label: '1 month',    value: 720 },
];

export default function RequestDeviceAccessScreen() {
  const { deviceId, deviceName } = useLocalSearchParams();
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [reason,   setReason]   = useState('');
  const [duration, setDuration] = useState(null);
  const [busy,     setBusy]     = useState(false);
  const [error,    setError]    = useState('');
  const [success,  setSuccess]  = useState(false);

  async function handleSubmit() {
    setError('');
    if (!reason.trim() || reason.trim().length < 5) {
      setError('Please explain why you need access (at least 5 characters).');
      return;
    }
    setBusy(true);
    try {
      await submitAccessRequest(deviceId, reason.trim(), duration);
      setSuccess(true);
    } catch (err) {
      setError(err.message ?? 'Could not submit request.');
    } finally {
      setBusy(false);
    }
  }

  if (success) return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.successContainer}>
        <Text style={s.successIcon}>✅</Text>
        <Text style={s.successTitle}>Request Submitted</Text>
        <Text style={s.successBody}>
          Your access request for{'\n'}
          <Text style={{ fontWeight: '800' }}>{deviceName}</Text>
          {'\n'}has been sent to an administrator for review.
        </Text>
        <Pressable style={[s.btn, s.btnPrimary]} onPress={() => router.replace('/my-access-requests')}>
          <Text style={s.btnPrimaryText}>View My Requests</Text>
        </Pressable>
        <Pressable style={s.linkBtn} onPress={() => router.back()}>
          <Text style={s.linkText}>Go back</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

        <Pressable style={s.back} onPress={() => router.back()}>
          <Text style={s.backText}>← Back</Text>
        </Pressable>

        <Text style={s.title}>Request Device Access</Text>
        <Text style={s.subtitle}>
          Requesting access to{' '}
          <Text style={{ fontWeight: '800', color: palette.accent }}>{deviceName}</Text>
        </Text>

        {/* Reason */}
        <View style={s.fieldGroup}>
          <Text style={s.label}>Reason for access *</Text>
          <TextInput
            style={s.textArea}
            value={reason}
            onChangeText={setReason}
            placeholder="Explain why you need access to this device…"
            placeholderTextColor={palette.muted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            maxLength={500}
          />
          <Text style={s.charCount}>{reason.length}/500</Text>
        </View>

        {/* Duration */}
        <View style={s.fieldGroup}>
          <Text style={s.label}>Requested duration (optional)</Text>
          <View style={s.durationGrid}>
            {DURATION_OPTIONS.map((opt) => (
              <Pressable
                key={String(opt.value)}
                style={[s.durationBtn, duration === opt.value && s.durationBtnSelected]}
                onPress={() => setDuration(opt.value)}>
                <Text style={[s.durationText, duration === opt.value && s.durationTextSelected]}>
                  {opt.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {error ? <Text style={s.error}>{error}</Text> : null}

        <Pressable
          style={[s.btn, s.btnPrimary, busy && s.btnDisabled]}
          disabled={busy}
          onPress={handleSubmit}>
          <Text style={s.btnPrimaryText}>{busy ? 'Submitting…' : 'Submit Request'}</Text>
        </Pressable>

        <Text style={s.note}>
          An administrator will review your request. You will be notified when a decision is made.
        </Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:                 { flex: 1, backgroundColor: p.page },
  content:              { padding: 20, paddingBottom: 48 },
  back:                 { marginBottom: 16 },
  backText:             { color: p.accent, fontSize: 14, fontWeight: '600' },
  title:                { color: p.heading, fontSize: 24, fontWeight: '800' },
  subtitle:             { color: p.muted, fontSize: 13, marginTop: 6, marginBottom: 24, lineHeight: 20 },
  fieldGroup:           { marginBottom: 20 },
  label:                { color: p.heading, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  textArea:             { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 12, padding: 12, color: p.text, fontSize: 14, minHeight: 100 },
  charCount:            { color: p.muted, fontSize: 11, textAlign: 'right', marginTop: 4 },
  durationGrid:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  durationBtn:          { borderWidth: 1, borderColor: p.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: p.surface },
  durationBtnSelected:  { borderColor: p.accent, backgroundColor: p.blueSoft },
  durationText:         { color: p.muted, fontSize: 12, fontWeight: '600' },
  durationTextSelected: { color: p.accent, fontWeight: '800' },
  error:                { color: p.red, fontSize: 13, marginBottom: 12 },
  btn:                  { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, marginBottom: 12 },
  btnPrimary:           { backgroundColor: p.accent },
  btnPrimaryText:       { color: p.white, fontSize: 15, fontWeight: '700' },
  btnDisabled:          { opacity: 0.5 },
  note:                 { color: p.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  successContainer:     { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  successIcon:          { fontSize: 56, marginBottom: 16 },
  successTitle:         { color: p.heading, fontSize: 24, fontWeight: '800', marginBottom: 12 },
  successBody:          { color: p.muted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginBottom: 32 },
  linkBtn:              { marginTop: 8 },
  linkText:             { color: p.accent, fontSize: 14, fontWeight: '600' },
});
