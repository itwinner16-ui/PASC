import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { fetchElectricalDevices } from '@/services/supabase/device-access';

const DEVICE_ICONS = {
  light: '💡', socket: '🔌', multiplug: '🔋', motor: '⚙️', hvac: '❄️', general: '⚡', other: '🔧',
};

export default function ElectricalDevicesScreen() {
  const palette = usePacsPalette();
  const [devices, setDevices]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]           = useState('');

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const data = await fetchElectricalDevices();
      setDevices(data);
    } catch (err) {
      setError(err.message ?? 'Could not load devices.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const s = styles(palette);

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.header}>
        <Text style={s.title}>Electrical Devices</Text>
        <Text style={s.subtitle}>Tap a device to view details or request access</Text>
      </View>

      {error ? <Text style={s.error}>{error}</Text> : null}
      {loading && !refreshing ? <Text style={s.loading}>Loading devices…</Text> : null}

      <FlatList
        data={devices}
        keyExtractor={(d) => d.id}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
        renderItem={({ item }) => (
          <Pressable
            style={s.card}
            onPress={() => router.push({ pathname: '/device-details', params: { deviceId: item.id } })}>
            <View style={s.cardLeft}>
              <Text style={s.icon}>{DEVICE_ICONS[item.deviceType] ?? '⚡'}</Text>
            </View>
            <View style={s.cardBody}>
              <Text style={s.deviceName}>{item.name}</Text>
              <Text style={s.deviceMeta}>{item.deviceType.toUpperCase()} · {item.location}</Text>
              {item.description ? <Text style={s.deviceDesc}>{item.description}</Text> : null}
            </View>
            <View style={s.cardRight}>
              <View style={[s.permBadge, item.hasPermission ? s.permGranted : s.permNone]}>
                <Text style={[s.permText, item.hasPermission ? s.permTextGranted : s.permTextNone]}>
                  {item.hasPermission ? 'Allowed' : 'No Access'}
                </Text>
              </View>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={!loading ? <Text style={s.empty}>No devices available.</Text> : null}
      />
    </SafeAreaView>
  );
}

const styles = (p) => StyleSheet.create({
  safe:         { flex: 1, backgroundColor: p.page },
  header:       { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 },
  title:        { color: p.heading, fontSize: 24, fontWeight: '800' },
  subtitle:     { color: p.muted, fontSize: 12, marginTop: 4 },
  list:         { paddingHorizontal: 20, paddingBottom: 32 },
  error:        { color: p.red, margin: 20, fontSize: 13 },
  loading:      { color: p.muted, margin: 20, fontSize: 13, textAlign: 'center' },
  empty:        { color: p.muted, textAlign: 'center', marginTop: 48, fontSize: 14 },
  card:         { flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, padding: 14, marginBottom: 12, gap: 12 },
  cardLeft:     { width: 44, height: 44, borderRadius: 12, backgroundColor: p.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  icon:         { fontSize: 22 },
  cardBody:     { flex: 1 },
  deviceName:   { color: p.heading, fontSize: 14, fontWeight: '700' },
  deviceMeta:   { color: p.muted, fontSize: 11, marginTop: 2 },
  deviceDesc:   { color: p.muted, fontSize: 11, marginTop: 2, fontStyle: 'italic' },
  cardRight:    { alignItems: 'flex-end' },
  permBadge:    { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  permGranted:  { backgroundColor: p.greenSoft },
  permNone:     { backgroundColor: p.surfaceAlt },
  permText:     { fontSize: 10, fontWeight: '800' },
  permTextGranted: { color: p.green },
  permTextNone: { color: p.muted },
});
