import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { fetchMyUsageLogs } from '@/services/supabase/device-access';

const RESULT_CONFIG = {
  authorized: { label: 'Authorised', color: 'green' },
  denied:     { label: 'Denied',     color: 'red'   },
  expired:    { label: 'Expired',    color: 'orange' },
  failed:     { label: 'Failed',     color: 'red'   },
  error:      { label: 'Error',      color: 'red'   },
};

const OP_ICONS = { POWER_ON: '⚡', POWER_OFF: '⏹', GET_STATUS: '📊' };

export default function DeviceUsageHistoryScreen() {
  const { justAuthorised, operation, deviceName } = useLocalSearchParams();
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [logs,      setLogs]      = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [error,     setError]     = useState('');

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try { setLogs(await fetchMyUsageLogs(60)); }
    catch (err) { setError(err.message ?? 'Could not load history.'); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { void load(); }, []);

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.header}>
        <Text style={s.title}>Device Usage History</Text>
        <Text style={s.subtitle}>Your electrical operation log</Text>
      </View>

      {/* Success banner after a just-authorised operation */}
      {justAuthorised === '1' ? (
        <View style={s.successBanner}>
          <Text style={s.successText}>
            {OP_ICONS[operation] ?? '⚡'}  {operation?.replace('_', ' ')} authorised for{' '}
            <Text style={{ fontWeight: '800' }}>{deviceName}</Text>.
            {'\n'}Command sent to device.
          </Text>
        </View>
      ) : null}

      {error ? <Text style={s.error}>{error}</Text> : null}
      {loading && !refreshing ? <Text style={s.loading}>Loading…</Text> : null}

      <FlatList
        data={logs}
        keyExtractor={(l) => l.id}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
        renderItem={({ item }) => {
          const cfg = RESULT_CONFIG[item.result] ?? RESULT_CONFIG.error;
          const icon = OP_ICONS[item.operation] ?? '⚡';
          return (
            <View style={s.card}>
              <View style={s.cardLeft}>
                <Text style={s.opIcon}>{icon}</Text>
              </View>
              <View style={s.cardBody}>
                <View style={s.cardTop}>
                  <Text style={s.opText}>{item.operation?.replace('_', ' ')}</Text>
                  <View style={[s.resultBadge, { backgroundColor: palette[cfg.color + 'Soft'] }]}>
                    <Text style={[s.resultText, { color: palette[cfg.color] }]}>{cfg.label}</Text>
                  </View>
                </View>
                <Text style={s.deviceText}>
                  {item.device?.name ?? 'Unknown'} · {item.device?.location ?? ''}
                </Text>
                {item.denialReason ? (
                  <Text style={s.denialText}>Reason: {item.denialReason}</Text>
                ) : null}
                <Text style={s.timeText}>
                  {item.eventAt?.toLocaleString() ?? '—'}
                </Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={!loading ? (
          <Text style={s.empty}>No operations recorded yet.</Text>
        ) : null}
      />
    </SafeAreaView>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:          { flex: 1, backgroundColor: p.page },
  header:        { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title:         { color: p.heading, fontSize: 22, fontWeight: '800' },
  subtitle:      { color: p.muted, fontSize: 12, marginTop: 3 },
  successBanner: { marginHorizontal: 20, marginBottom: 12, backgroundColor: p.greenSoft, borderRadius: 12, padding: 14 },
  successText:   { color: p.green, fontSize: 13, lineHeight: 20 },
  error:         { color: p.red, margin: 20, fontSize: 13 },
  loading:       { color: p.muted, textAlign: 'center', margin: 24 },
  list:          { paddingHorizontal: 20, paddingBottom: 32 },
  card:          { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, padding: 14, marginBottom: 10, gap: 12 },
  cardLeft:      { width: 44, height: 44, borderRadius: 12, backgroundColor: p.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  opIcon:        { fontSize: 22 },
  cardBody:      { flex: 1 },
  cardTop:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  opText:        { color: p.heading, fontSize: 13, fontWeight: '800' },
  resultBadge:   { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  resultText:    { fontSize: 10, fontWeight: '800' },
  deviceText:    { color: p.text, fontSize: 12, marginBottom: 2 },
  denialText:    { color: p.orange, fontSize: 11, marginBottom: 2, fontStyle: 'italic' },
  timeText:      { color: p.muted, fontSize: 11 },
  empty:         { color: p.muted, textAlign: 'center', marginTop: 48, fontSize: 14 },
});
