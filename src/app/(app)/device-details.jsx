import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import {
  checkDevicePermission,
  fetchElectricalDevice,
} from '@/services/supabase/device-access';

const DEVICE_ICONS = {
  light: '💡', socket: '🔌', multiplug: '🔋',
  motor: '⚙️', hvac: '❄️', general: '⚡', other: '🔧',
};

export default function DeviceDetailsScreen() {
  const { deviceId, deviceName } = useLocalSearchParams();
  const palette = usePacsPalette();
  const s = makeStyles(palette);

  const [device,  setDevice]  = useState(null);
  const [hasPerm, setHasPerm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    if (!deviceId) return;
    void (async () => {
      try {
        const [dev, perm] = await Promise.all([
          fetchElectricalDevice(deviceId),
          checkDevicePermission(deviceId),
        ]);
        setDevice(dev);
        setHasPerm(perm);
      } catch (err) {
        setError(err.message ?? 'Could not load device.');
      } finally {
        setLoading(false);
      }
    })();
  }, [deviceId]);

  if (loading) return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <Text style={s.loadingText}>Loading…</Text>
    </SafeAreaView>
  );

  if (error || !device) return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <Pressable style={s.back} onPress={() => router.back()}>
        <Text style={s.backText}>← Back</Text>
      </Pressable>
      <Text style={s.errorText}>{error || 'Device not found.'}</Text>
    </SafeAreaView>
  );

  const icon = DEVICE_ICONS[device.deviceType] ?? '⚡';

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        <Pressable style={s.back} onPress={() => router.back()}>
          <Text style={s.backText}>← Devices</Text>
        </Pressable>

        {/* Device header */}
        <View style={s.headerCard}>
          <View style={s.iconWrap}>
            <Text style={s.iconText}>{icon}</Text>
          </View>
          <View style={s.headerInfo}>
            <Text style={s.deviceName}>{device.name}</Text>
            <Text style={s.deviceMeta}>
              {device.deviceType.toUpperCase()} · {device.location}
            </Text>
          </View>
          <View style={[s.statusBadge, device.status === 'active' ? s.statusGreen : s.statusGrey]}>
            <Text style={[s.statusText, device.status === 'active' ? s.statusTextGreen : s.statusTextGrey]}>
              {device.status.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Info rows */}
        <View style={s.infoCard}>
          {device.description ? <InfoRow label="Description" value={device.description} palette={palette} /> : null}
          {device.hardwareId  ? <InfoRow label="Hardware ID"  value={device.hardwareId}  palette={palette} /> : null}
          <InfoRow label="Visibility" value={device.isPublic ? 'Public' : 'Restricted'} palette={palette} />
        </View>

        {/* Permission status */}
        <View style={[s.permCard, hasPerm ? s.permGranted : s.permNone]}>
          <Text style={[s.permTitle, hasPerm ? s.permTitleGreen : s.permTitleOrange]}>
            {hasPerm ? '✓  You have active access' : '✗  No access permission'}
          </Text>
          {!hasPerm && (
            <Text style={s.permDesc}>
              Submit a request to ask an administrator for access to this device.
            </Text>
          )}
        </View>

        {/* Actions */}
        {hasPerm ? (
          <View style={s.actionGroup}>
            <Pressable
              style={[s.btn, s.btnOn]}
              onPress={() => router.push({
                pathname: '/power-authentication',
                params: { deviceId: device.id, deviceName: device.name, operation: 'POWER_ON' },
              })}>
              <Text style={s.btnOnText}>⚡  Power ON</Text>
            </Pressable>
            <Pressable
              style={[s.btn, s.btnOff]}
              onPress={() => router.push({
                pathname: '/power-authentication',
                params: { deviceId: device.id, deviceName: device.name, operation: 'POWER_OFF' },
              })}>
              <Text style={s.btnOffText}>⏹  Power OFF</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            style={[s.btn, s.btnRequest]}
            onPress={() => router.push({
              pathname: '/request-device-access',
              params: { deviceId: device.id, deviceName: device.name },
            })}>
            <Text style={s.btnRequestText}>Request Access</Text>
          </Pressable>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

function InfoRow({ label, value, palette }) {
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: palette.border }}>
      <Text style={{ width: 110, color: palette.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ flex: 1, color: palette.text, fontSize: 13, fontWeight: '600' }}>{value}</Text>
    </View>
  );
}

const makeStyles = (p) => StyleSheet.create({
  safe:            { flex: 1, backgroundColor: p.page },
  content:         { padding: 20, paddingBottom: 48 },
  loadingText:     { margin: 24, color: p.muted, textAlign: 'center', fontSize: 14 },
  errorText:       { margin: 24, color: p.red, fontSize: 13 },
  back:            { marginBottom: 16 },
  backText:        { color: p.accent, fontSize: 14, fontWeight: '600' },
  headerCard:      { flexDirection: 'row', alignItems: 'center', backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 16, padding: 16, marginBottom: 14, gap: 12 },
  iconWrap:        { width: 50, height: 50, borderRadius: 14, backgroundColor: p.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  iconText:        { fontSize: 26 },
  headerInfo:      { flex: 1 },
  deviceName:      { color: p.heading, fontSize: 17, fontWeight: '800' },
  deviceMeta:      { color: p.muted, fontSize: 12, marginTop: 3 },
  statusBadge:     { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  statusGreen:     { backgroundColor: p.greenSoft },
  statusGrey:      { backgroundColor: p.surfaceAlt },
  statusText:      { fontSize: 10, fontWeight: '800' },
  statusTextGreen: { color: p.green },
  statusTextGrey:  { color: p.muted },
  infoCard:        { backgroundColor: p.surface, borderWidth: 1, borderColor: p.border, borderRadius: 14, paddingHorizontal: 16, marginBottom: 14 },
  permCard:        { borderRadius: 14, padding: 16, marginBottom: 20 },
  permGranted:     { backgroundColor: p.greenSoft },
  permNone:        { backgroundColor: p.orangeSoft },
  permTitle:       { fontSize: 14, fontWeight: '800' },
  permTitleGreen:  { color: p.green },
  permTitleOrange: { color: p.orange },
  permDesc:        { color: p.muted, fontSize: 12, marginTop: 6, lineHeight: 18 },
  actionGroup:     { gap: 12 },
  btn:             { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  btnOn:           { backgroundColor: p.accent },
  btnOnText:       { color: p.white, fontSize: 15, fontWeight: '700' },
  btnOff:          { borderWidth: 2, borderColor: p.red },
  btnOffText:      { color: p.red, fontSize: 15, fontWeight: '700' },
  btnRequest:      { backgroundColor: p.accent },
  btnRequestText:  { color: p.white, fontSize: 15, fontWeight: '700' },
});
