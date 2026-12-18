/**
 * Admin: Approval Details Screen
 * Full request details — approve with optional expiry, reject with note,
 * or revoke an existing active permission.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import {
  approveAccessRequest,
  fetchAdminAccessRequests,
  rejectAccessRequest,
  revokeDevicePermission,
} from '@/services/supabase/device-access';

const EXPIRY_OPTIONS = [
  { label: 'No expiry',  hours: null },
  { label: '8 hours',    hours: 8 },
  { label: '1 day',      hours: 24 },
  { label: '1 week',     hours: 168 },
  { label: '1 month',    hours: 720 },
];

export default function ApprovalDetailsScreen() {
  const { requestId } = useLocalSearchParams();
  const { profile } = useSmartPacsAuth();
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [request,     setRequest]     = useState(null);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const [note,        setNote]        = useState('');
  const [expiryHours, setExpiryHours] = useState(null);
  const [busy,        setBusy]        = useState(false);
  const [done,        setDone]        = useState('');

  if (profile && profile.role !== 'ADMIN') {
    return <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}><Text style={s.error}>Administrator access required.</Text></SafeAreaView>;
  }

  useEffect(() => {
    if (!requestId) return;
    void (async () => {
      try {
        const all = await fetchAdminAccessRequests(null);
        const found = all.find((r) => r.id === requestId);
        setRequest(found ?? null);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [requestId]);

  async function handleApprove() {
    setBusy(true); setError('');
    try {
      const exp = expiryHours
        ? new Date(Date.now() + expiryHours * 3600_000).toISOString()
        : null;
      await approveAccessRequest(requestId, exp, note);
      setDone('approved');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function handleReject() {
    if (!note.trim()) { setError('Enter a note explaining the rejection.'); return; }
    setBusy(true); setError('');
    try {
      await rejectAccessRequest(requestId, note);
      setDone('rejected');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function handleRevoke(permissionId) {
    setBusy(true); setError('');
    try {
      await revokeDevicePermission(permissionId, note || 'Revoked by administrator');
      setDone('revoked');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  if (done) return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.doneContainer}>
        <Text style={s.doneIcon}>{done === 'approved' ? '✅' : done === 'rejected' ? '❌' : '🚫'}</Text>
        <Text style={s.doneTitle}>Request {done.charAt(0).toUpperCase() + done.slice(1)}</Text>
        <Text style={s.doneBody}>The user has been notified.</Text>
        <Pressable style={[s.btn, s.btnPrimary]} onPress={() => router.replace('/access-management')}>
          <Text style={s.btnPrimaryText}>Back to Requests</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );

  if (loading) return <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}><Text style={s.loading}>Loading…</Text></SafeAreaView>;
  if (!request) return <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}><Text style={s.error}>Request not found.</Text></SafeAreaView>;

  const isPending   = request.status === 'pending';
  const isApproved  = request.status === 'approved';

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">

        <Pressable style={s.back} onPress={() => router.back()}>
          <Text style={s.backText}>← Back</Text>
        </Pressable>

        <Text style={s.title}>Request Details</Text>

        {/* User */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Requesting User</Text>
          <InfoRow label="Name"  value={request.user?.full_name ?? '—'} palette={palette} />
          <InfoRow label="Email" value={request.user?.email ?? '—'} palette={palette} />
          <InfoRow label="Phone" value={request.user?.phone_number || '—'} palette={palette} />
        </View>

        {/* Device */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Requested Device</Text>
          <InfoRow label="Name"     value={request.device?.name ?? '—'} palette={palette} />
          <InfoRow label="Type"     value={request.device?.device_type ?? '—'} palette={palette} />
          <InfoRow label="Location" value={request.device?.location ?? '—'} palette={palette} />
        </View>

        {/* Request details */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Request Details</Text>
          <InfoRow label="Status"    value={request.status.toUpperCase()} palette={palette} />
          <InfoRow label="Submitted" value={request.createdAt?.toLocaleDateString() ?? '—'} palette={palette} />
          <InfoRow label="Duration"  value={request.durationHours ? `${request.durationHours}h` : 'No expiry'} palette={palette} />
        </View>

        <View style={s.reasonBox}>
          <Text style={s.reasonLabel}>Reason provided</Text>
          <Text style={s.reasonText}>{request.reason}</Text>
        </View>

        {error ? <Text style={s.error}>{error}</Text> : null}

        {/* Admin actions — only for pending requests */}
        {isPending ? (
          <>
            <Text style={s.sectionTitle}>Admin Decision</Text>

            {/* Expiry */}
            <Text style={s.label}>Permission duration</Text>
            <View style={s.expiryRow}>
              {EXPIRY_OPTIONS.map((opt) => (
                <Pressable
                  key={String(opt.hours)}
                  style={[s.expiryBtn, expiryHours === opt.hours && s.expiryBtnSelected]}
                  onPress={() => setExpiryHours(opt.hours)}>
                  <Text style={[s.expiryText, expiryHours === opt.hours && s.expiryTextSelected]}>
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Note */}
            <Text style={s.label}>Note to user (required for rejection)</Text>
            <TextInput
              style={s.noteInput}
              value={note}
              onChangeText={setNote}
              placeholder="Optional note for the user…"
              placeholderTextColor={palette.muted}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />

            <Pressable
              style={[s.btn, s.btnApprove, busy && s.btnDisabled]}
              disabled={busy}
              onPress={handleApprove}>
              <Text style={s.btnApproveText}>{busy ? 'Processing…' : '✓  Approve Access'}</Text>
            </Pressable>

            <Pressable
              style={[s.btn, s.btnReject, busy && s.btnDisabled]}
              disabled={busy}
              onPress={handleReject}>
              <Text style={s.btnRejectText}>{busy ? 'Processing…' : '✕  Reject Request'}</Text>
            </Pressable>
          </>
        ) : null}

        {/* Revoke — for already approved requests */}
        {isApproved ? (
          <>
            <Text style={s.label}>Revocation reason</Text>
            <TextInput
              style={s.noteInput}
              value={note}
              onChangeText={setNote}
              placeholder="Reason for revoking this permission…"
              placeholderTextColor={palette.muted}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
            <Pressable
              style={[s.btn, s.btnRevoke, busy && s.btnDisabled]}
              disabled={busy}
              onPress={() => handleRevoke(request.id)}>
              <Text style={s.btnRevokeText}>{busy ? 'Revoking…' : '🚫  Revoke Permission'}</Text>
            </Pressable>
          </>
        ) : null}

      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, palette }) {
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: palette.border }}>
      <Text style={{ width: 90, color: palette.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ flex: 1, color: palette.text, fontSize: 13, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:             { flex: 1, backgroundColor: p.page },
  content:          { padding: 20, paddingBottom: 48 },
  loading:          { margin: 24, color: p.muted, textAlign: 'center' },
  back:             { marginBottom: 16 },
  backText:         { color: p.accent, fontSize: 14, fontWeight: '600' },
  title:            { color: p.heading, fontSize: 22, fontWeight: '800', marginBottom: 20 },
  section:          { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, paddingHorizontal: 16, marginBottom: 14 },
  sectionTitle:     { color: p.heading, fontSize: 13, fontWeight: '800', marginTop: 14, marginBottom: 4 },
  reasonBox:        { backgroundColor: p.surfaceAlt, borderRadius: 12, padding: 14, marginBottom: 20 },
  reasonLabel:      { color: p.muted, fontSize: 11, fontWeight: '700', marginBottom: 6 },
  reasonText:       { color: p.text, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },
  error:            { color: p.red, fontSize: 13, marginBottom: 12 },
  label:            { color: p.heading, fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 4 },
  expiryRow:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  expiryBtn:        { borderWidth: 1, borderColor: p.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: p.surface },
  expiryBtnSelected:{ borderColor: p.accent, backgroundColor: p.blueSoft },
  expiryText:       { color: p.muted, fontSize: 12, fontWeight: '600' },
  expiryTextSelected:{ color: p.accent, fontWeight: '800' },
  noteInput:        { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 12, padding: 12, color: p.text, fontSize: 13, minHeight: 80, marginBottom: 14 },
  btn:              { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14, marginBottom: 10 },
  btnApprove:       { backgroundColor: p.green },
  btnApproveText:   { color: p.white, fontSize: 15, fontWeight: '800' },
  btnReject:        { borderWidth: 2, borderColor: p.red },
  btnRejectText:    { color: p.red, fontSize: 15, fontWeight: '700' },
  btnRevoke:        { borderWidth: 2, borderColor: p.orange },
  btnRevokeText:    { color: p.orange, fontSize: 15, fontWeight: '700' },
  btnDisabled:      { opacity: 0.5 },
  btnPrimary:       { backgroundColor: p.accent },
  btnPrimaryText:   { color: p.white, fontSize: 15, fontWeight: '700' },
  doneContainer:    { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  doneIcon:         { fontSize: 56, marginBottom: 16 },
  doneTitle:        { color: p.heading, fontSize: 24, fontWeight: '800', marginBottom: 8 },
  doneBody:         { color: p.muted, fontSize: 14, marginBottom: 32 },
});
