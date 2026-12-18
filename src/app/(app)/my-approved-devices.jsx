import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { fetchMyApprovedDevices } from '@/services/supabase/device-access';

const DEVICE_ICONS = {
  light: '💡', socket: '🔌', multiplug: '🔋',
  motor: '⚙️', hvac: '❄️', general: '⚡', other: '🔧',
};

export default function MyApprovedDevicesScreen() {
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [items,     setItems]     = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing,setRefreshing]= useState(false);
  const [error,     setError]     = useState('');

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try { setItems(await fetchMyApprovedDevices()); }
    catch (err) { setError(err.message ?? 'Could not load.'); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => { void load(); }, []);

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.header}>
        <Text style={s.title}>My Approved Devices</Text>
      </View>

      {error ? <Text style={s.error}>{error}</Text> : null}
      {loading && !refreshing ? <Text style={s.loading}>Loading…</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(i) => i.permissionId}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
        renderItem={({ item }) => {
          const icon = DEVICE_ICONS[item.device?.device_type] ?? '⚡';
          const expiry = item.expiresAt
            ? `Expires ${item.expiresAt.toLocaleDateString()}`
            : 'No expiry';
          return (
            <View style={s.card}>
              <View style={s.cardLeft}>
                <Text style={s.icon}>{icon}</Text>
              </View>
              <View style={s.cardBody}>
                <Text style={s.deviceName}>{item.device?.name}</Text>
                <Text style={s.deviceMeta}>
                  {item.device?.device_type?.toUpperCase()} · {item.device?.location}
                </Text>
                <Text style={[s.expiry, item.isExpired && s.expiryExpired]}>
                  {item.isExpired ? '⚠ Expired' : expiry}
                </Text>
              </View>
              <View style={s.cardActions}>
                <Pressable
                  style={s.actionBtn}
                  onPress={() => router.push({
                    pathname: '/power-authentication',
                    params: {
                      deviceId:   item.device?.id,
                      deviceName: item.device?.name,
                      operation:  'POWER_ON',
                    },
                  })}>
                  <Text style={s.actionBtnText}>⚡ ON</Text>
                </Pressable>
                <Pressable
                  style={[s.actionBtn, s.actionBtnOff]}
                  onPress={() => router.push({
                    pathname: '/power-authentication',
                    params: {
                      deviceId:   item.device?.id,
                      deviceName: item.device?.name,
                      operation:  'POWER_OFF',
                    },
                  })}>
                  <Text style={s.actionBtnOffText}>⏹ OFF</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={!loading ? (
          <View style={s.empty}>
            <Text style={s.emptyText}>No approved devices yet.</Text>
            <Pressable onPress={() => router.push('/electrical-devices')}>
              <Text style={s.emptyLink}>Request access to a device →</Text>
            </Pressable>
          </View>
        ) : null}
      />
    </SafeAreaView>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:           { flex: 1, backgroundColor: p.page },
  header:         { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title:          { color: p.heading, fontSize: 22, fontWeight: '800' },
  error:          { color: p.red, margin: 20, fontSize: 13 },
  loading:        { color: p.muted, textAlign: 'center', margin: 24 },
  list:           { paddingHorizontal: 20, paddingBottom: 32 },
  card:           { flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, padding: 14, marginBottom: 12, gap: 12 },
  cardLeft:       { width: 44, height: 44, borderRadius: 12, backgroundColor: p.greenSoft, alignItems: 'center', justifyContent: 'center' },
  icon:           { fontSize: 22 },
  cardBody:       { flex: 1 },
  deviceName:     { color: p.heading, fontSize: 14, fontWeight: '700' },
  deviceMeta:     { color: p.muted, fontSize: 11, marginTop: 2 },
  expiry:         { color: p.green, fontSize: 11, marginTop: 4, fontWeight: '600' },
  expiryExpired:  { color: p.red },
  cardActions:    { gap: 6 },
  actionBtn:      { backgroundColor: p.accent, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, alignItems: 'center' },
  actionBtnText:  { color: p.white, fontSize: 11, fontWeight: '700' },
  actionBtnOff:   { backgroundColor: 'transparent', borderWidth: 1, borderColor: p.red },
  actionBtnOffText:{ color: p.red, fontSize: 11, fontWeight: '700' },
  empty:          { alignItems: 'center', paddingTop: 48 },
  emptyText:      { color: p.muted, fontSize: 14, marginBottom: 12 },
  emptyLink:      { color: p.accent, fontSize: 13, fontWeight: '600' },
});
