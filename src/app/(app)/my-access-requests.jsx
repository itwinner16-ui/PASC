import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { cancelAccessRequest, fetchMyAccessRequests } from '@/services/supabase/device-access';

const STATUS_CONFIG = {
  pending:   { label: 'Pending',   bg: 'orangeSoft', text: 'orange' },
  approved:  { label: 'Approved',  bg: 'greenSoft',  text: 'green'  },
  rejected:  { label: 'Rejected',  bg: 'redSoft',    text: 'red'    },
  cancelled: { label: 'Cancelled', bg: 'surfaceAlt',  text: 'muted'  },
  expired:   { label: 'Expired',   bg: 'surfaceAlt',  text: 'muted'  },
};

export default function MyAccessRequestsScreen() {
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [requests,  setRequests]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [error,     setError]     = useState('');
  const [cancelling,setCancelling]= useState(null);

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      setRequests(await fetchMyAccessRequests());
    } catch (err) {
      setError(err.message ?? 'Could not load requests.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function handleCancel(requestId) {
    setCancelling(requestId);
    try {
      await cancelAccessRequest(requestId);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelling(null);
    }
  }

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.header}>
        <Text style={s.title}>My Access Requests</Text>
        <Pressable
          style={s.newBtn}
          onPress={() => router.push('/electrical-devices')}>
          <Text style={s.newBtnText}>+ New Request</Text>
        </Pressable>
      </View>

      {error ? <Text style={s.error}>{error}</Text> : null}
      {loading && !refreshing ? <Text style={s.loading}>Loading…</Text> : null}

      <FlatList
        data={requests}
        keyExtractor={(r) => r.id}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
        renderItem={({ item }) => {
          const cfg = STATUS_CONFIG[item.status] ?? STATUS_CONFIG.pending;
          return (
            <View style={s.card}>
              <View style={s.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.deviceName}>{item.device?.name ?? 'Unknown Device'}</Text>
                  <Text style={s.deviceMeta}>
                    {item.device?.device_type?.toUpperCase()} · {item.device?.location}
                  </Text>
                </View>
                <View style={[s.badge, { backgroundColor: palette[cfg.bg] }]}>
                  <Text style={[s.badgeText, { color: palette[cfg.text] }]}>{cfg.label}</Text>
                </View>
              </View>

              <Text style={s.reason}>"{item.reason}"</Text>

              {item.durationHours ? (
                <Text style={s.meta}>Requested duration: {item.durationHours}h</Text>
              ) : (
                <Text style={s.meta}>No expiry requested</Text>
              )}

              <Text style={s.meta}>
                Submitted: {item.createdAt?.toLocaleDateString() ?? '—'}
              </Text>

              {item.reviewNote ? (
                <View style={s.reviewNote}>
                  <Text style={s.reviewNoteLabel}>Admin note:</Text>
                  <Text style={s.reviewNoteText}>{item.reviewNote}</Text>
                </View>
              ) : null}

              {item.status === 'pending' ? (
                <Pressable
                  style={[s.cancelBtn, cancelling === item.id && s.cancelBtnBusy]}
                  disabled={cancelling === item.id}
                  onPress={() => handleCancel(item.id)}>
                  <Text style={s.cancelText}>
                    {cancelling === item.id ? 'Cancelling…' : 'Cancel Request'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          );
        }}
        ListEmptyComponent={!loading ? (
          <View style={s.empty}>
            <Text style={s.emptyText}>No access requests yet.</Text>
            <Pressable onPress={() => router.push('/electrical-devices')}>
              <Text style={s.emptyLink}>Browse devices to request access →</Text>
            </Pressable>
          </View>
        ) : null}
      />
    </SafeAreaView>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:            { flex: 1, backgroundColor: p.page },
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title:           { color: p.heading, fontSize: 22, fontWeight: '800' },
  newBtn:          { backgroundColor: p.accent, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  newBtnText:      { color: p.white, fontSize: 12, fontWeight: '700' },
  error:           { color: p.red, marginHorizontal: 20, marginBottom: 8, fontSize: 13 },
  loading:         { color: p.muted, textAlign: 'center', margin: 24 },
  list:            { paddingHorizontal: 20, paddingBottom: 32 },
  card:            { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, padding: 16, marginBottom: 12 },
  cardTop:         { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  deviceName:      { color: p.heading, fontSize: 15, fontWeight: '800' },
  deviceMeta:      { color: p.muted, fontSize: 11, marginTop: 2 },
  badge:           { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText:       { fontSize: 10, fontWeight: '800' },
  reason:          { color: p.text, fontSize: 13, fontStyle: 'italic', marginBottom: 8, lineHeight: 18 },
  meta:            { color: p.muted, fontSize: 11, marginBottom: 2 },
  reviewNote:      { backgroundColor: p.surfaceAlt, borderRadius: 8, padding: 10, marginTop: 8 },
  reviewNoteLabel: { color: p.muted, fontSize: 11, fontWeight: '700', marginBottom: 2 },
  reviewNoteText:  { color: p.text, fontSize: 13 },
  cancelBtn:       { marginTop: 12, alignItems: 'center', paddingVertical: 8, borderWidth: 1, borderColor: p.red, borderRadius: 8 },
  cancelBtnBusy:   { opacity: 0.5 },
  cancelText:      { color: p.red, fontSize: 12, fontWeight: '700' },
  empty:           { alignItems: 'center', paddingTop: 48 },
  emptyText:       { color: p.muted, fontSize: 14, marginBottom: 12 },
  emptyLink:       { color: p.accent, fontSize: 13, fontWeight: '600' },
});
