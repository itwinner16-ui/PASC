/**
 * Dashboard — src/app/(app)/index.tsx
 *
 * Supabase connections:
 *   public.sensor_readings  → useSmartpacsTelemetry (latest reading per device)
 *   public.activity_logs    → recent operations (direct query)
 *   public.alerts           → open alerts count + recent (direct query)
 *   power_state per device  → socket summary (direct query on sensor_readings)
 */
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getPacsScreenColors } from '@/constants/pacs-palette';
import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { useSmartpacsTelemetry } from '@/hooks/use-smartpacs-telemetry';
import { useSystemPreferences } from '@/hooks/use-system-preferences';
import { formatTemperatureValue, getTemperatureUnitLabel } from '@/services/measurement-format';
import { supabase } from '@/services/supabase/client';
// ── helpers ──────────────────────────────────────────────────
function fmtVal(v) {
    if (v == null)
        return '—';
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
}
function getEsp32Status(reading) {
    if (!reading?.recordedAt)
        return { label: 'No signal', key: 'red' };
    const ms = Date.now() - reading.recordedAt.getTime();
    if (ms < 2 * 60_000)
        return { label: 'Connected', key: 'green' };
    if (ms < 10 * 60_000)
        return { label: 'Intermittent', key: 'orange' };
    return { label: 'Disconnected', key: 'red' };
}
function getRiskStyle(level, colors) {
    switch (level) {
        case 'normal': return { accent: colors.green, bg: colors.greenSoft, label: 'Normal', title: 'Normal risk' };
        case 'warning': return { accent: colors.orange, bg: colors.orangeSoft, label: 'Warning', title: 'Warning detected' };
        case 'critical': return { accent: colors.red, bg: colors.redSoft, label: 'Critical', title: 'Critical risk' };
        default: return { accent: colors.muted, bg: colors.white, label: 'Unknown', title: 'Risk unavailable' };
    }
}
// ─────────────────────────────────────────────────────────────
export default function HomeScreen() {
    const palette = usePacsPalette();
    const colors = useMemo(() => getPacsScreenColors(palette), [palette]);
    const styles = useMemo(() => createStyles(colors, palette), [colors, palette]);
    const { profile } = useSmartPacsAuth();
    const { preferences } = useSystemPreferences();
    const { activeDevice, activeDeviceId, authReady, devices, error, isConfigured, latestReading, loadingDevices, loadingReading, setSelectedDeviceId, userId, } = useSmartpacsTelemetry();
    // Recent ops and alerts from Supabase
    const [recentOps, setRecentOps] = useState([]);
    const [recentAlerts, setRecentAlerts] = useState([]);
    // Per-device confirmed power_state from sensor_readings
    const [deviceStates, setDeviceStates] = useState({});
    useEffect(() => {
        if (!supabase || !userId)
            return;
        // Recent operations
        void supabase
            .from('activity_logs')
            .select('id, description, result, event_at')
            .eq('user_id', userId)
            .order('event_at', { ascending: false })
            .limit(5)
            .then(({ data }) => setRecentOps((data ?? []).map((r) => ({ id: r.id, description: r.description, result: r.result ?? 'unknown', eventAt: r.event_at }))));
        // Open alerts
        void supabase
            .from('alerts')
            .select('id, title, severity')
            .eq('status', 'open')
            .order('event_at', { ascending: false })
            .limit(3)
            .then(({ data }) => setRecentAlerts((data ?? []).map((r) => ({ id: r.id, title: r.title, severity: r.severity }))));
    }, [userId]);
    // Socket summary: latest confirmed power_state per device
    useEffect(() => {
        if (!supabase || devices.length === 0)
            return;
        const ids = devices.map((d) => d.id);
        void supabase
            .from('sensor_readings')
            .select('device_id, power_state, recorded_at')
            .in('device_id', ids)
            .order('recorded_at', { ascending: false })
            .then(({ data }) => {
            const map = {};
            for (const row of data ?? []) {
                if (!map[row.device_id])
                    map[row.device_id] = row.power_state;
            }
            setDeviceStates(map);
        });
    }, [devices]);
    const reading = latestReading?.source === 'esp32' || latestReading?.source === 'cloud' ? latestReading : null;
    const esp32 = getEsp32Status(reading);
    const risk = getRiskStyle(reading?.riskLevel, colors);
    const activeSockets = Object.values(deviceStates).filter((s) => s === 'on').length;
    const totalSockets = devices.length;
    const notice = !isConfigured
        ? { title: 'Setup required', message: 'Configure Supabase to load system readings.', accent: colors.orange }
        : !authReady
            ? { title: 'Checking access', message: 'Verifying access to authorised devices.', accent: colors.blue }
            : !userId
                ? { title: 'Sign-in required', message: 'Sign in to view system readings.', accent: colors.orange }
                : error
                    ? { title: 'Data unavailable', message: error, accent: colors.red }
                    : loadingDevices
                        ? { title: 'Loading devices', message: 'Checking authorised devices.', accent: colors.blue }
                        : devices.length === 0
                            ? { title: 'No device linked', message: 'No authorised device is linked to this account.', accent: colors.orange }
                            : loadingReading
                                ? { title: 'Loading readings', message: 'Retrieving latest sensor values.', accent: colors.blue }
                                : null;
    return (<SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <Image
        accessible={false}
        contentFit="contain"
        pointerEvents="none"
        source={require('../../../assets/images/logo-glow.png')}
        style={styles.backgroundGlow}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* ── Header ───────────────────────────────────────── */}
        <View style={styles.header}>
          {/* ESP32 connection status */}
          <View accessible accessibilityLabel={`ESP32 status: ${esp32.label}`} style={[styles.esp32Pill, { backgroundColor: colors[esp32.key + 'Soft'] }]}>
            <View style={[styles.esp32Dot, { backgroundColor: colors[esp32.key] }]}/>
            <Text accessibilityElementsHidden style={[styles.esp32Text, { color: colors[esp32.key] }]}>
              ESP32 · {esp32.label}
            </Text>
          </View>
        </View>

        <Text accessibilityRole="header" style={styles.pageTitle}>Dashboard</Text>
        {profile ? <Text style={styles.welcome}>Welcome, {profile.fullName}</Text> : null}

        {/* ── Notice ───────────────────────────────────────── */}
        {notice ? (<View accessible accessibilityLabel={`${notice.title}. ${notice.message}`} accessibilityRole="alert" style={[styles.noticeCard, { borderLeftColor: notice.accent }]}>
            <View style={[styles.noticeDot, { backgroundColor: notice.accent }]}/>
            <View style={{ flex: 1 }}>
              <Text accessibilityElementsHidden style={styles.noticeTitle}>{notice.title}</Text>
              <Text accessibilityElementsHidden style={styles.noticeMsg}>{notice.message}</Text>
            </View>
          </View>) : null}
        {/* ── Socket summary ───────────────────────────────── */}
        <Text accessibilityRole="header" style={styles.sectionTitle}>Socket Summary</Text>
        <View style={styles.socketRow}>
          <View accessible accessibilityLabel={`${totalSockets} ${totalSockets === 1 ? 'total socket' : 'total sockets'}`} style={[styles.socketCard, { borderTopColor: colors.blue }]}>
            <Text style={[styles.socketNum, { color: colors.blue }]}>{totalSockets}</Text>
            <Text accessibilityElementsHidden style={styles.socketLbl}>Total{'\n'}Sockets</Text>
          </View>
          <View accessible accessibilityLabel={`${activeSockets} ${activeSockets === 1 ? 'active socket' : 'active sockets'}`} style={[styles.socketCard, { borderTopColor: colors.green }]}>
            <Text style={[styles.socketNum, { color: colors.green }]}>{activeSockets}</Text>
            <Text accessibilityElementsHidden style={styles.socketLbl}>Active{'\n'}(ON)</Text>
          </View>
          <View accessible accessibilityLabel={`${totalSockets - activeSockets} ${(totalSockets - activeSockets) === 1 ? 'inactive socket' : 'inactive sockets'}`} style={[styles.socketCard, { borderTopColor: colors.muted }]}>
            <Text style={[styles.socketNum, { color: colors.muted }]}>{totalSockets - activeSockets}</Text>
            <Text accessibilityElementsHidden style={styles.socketLbl}>Inactive{'\n'}(OFF)</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${recentAlerts.length} ${recentAlerts.length === 1 ? 'open alert' : 'open alerts'}`} accessibilityHint="Opens the system alerts screen" style={[styles.socketCard, { borderTopColor: recentAlerts.length > 0 ? colors.red : colors.green }]} onPress={() => router.push('/alerts')}>
            <Text style={[styles.socketNum, { color: recentAlerts.length > 0 ? colors.red : colors.green }]}>
              {recentAlerts.length}
            </Text>
            <Text accessibilityElementsHidden style={styles.socketLbl}>Open{'\n'}Alerts</Text>
          </Pressable>
        </View>

        {/* ── Device selector ──────────────────────────────── */}
        {devices.length > 1 ? (<>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Active Device</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipList}>
              {devices.map((d) => {
                const sel = d.id === activeDeviceId;
                return (<Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`Select device ${d.name}`} accessibilityState={{ selected: sel }} style={[styles.chip, sel && styles.chipSel]} onPress={() => setSelectedDeviceId(d.id)}>
                    <Text style={[styles.chipTxt, sel && styles.chipTxtSel]}>{d.name}</Text>
                  </Pressable>);
            })}
            </ScrollView>
          </>) : null}

      

        {/* ── Readings grid ────────────────────────────────── */}
        <Text accessibilityRole="header" style={styles.sectionTitle}>Electrical Readings</Text>
        <View style={styles.metricsGrid}>
          {[
            { label: 'Voltage', value: fmtVal(reading?.voltageV), unit: 'V' },
            { label: 'Current', value: fmtVal(reading?.currentA), unit: 'A' },
            { label: 'Energy', value: fmtVal(reading?.energyKwh), unit: 'kWh' },
            {
                label: 'Temperature',
                value: reading?.temperatureC != null
                    ? formatTemperatureValue(reading.temperatureC, preferences.temperatureUnit)
                    : '—',
                unit: reading?.temperatureC != null
                    ? getTemperatureUnitLabel(preferences.temperatureUnit)
                    : '',
            },
        ].map((m) => (<View key={m.label} accessible accessibilityLabel={`${m.label}: ${m.value}${m.unit ? ` ${m.unit}` : ''}`} style={styles.metricCard}>
              <Text style={styles.metricLbl}>{m.label}</Text>
              <View style={styles.metricRow}>
                <Text style={styles.metricVal}>{m.value}</Text>
                {m.unit ? <Text style={styles.metricUnit}>{m.unit}</Text> : null}
              </View>
            </View>))}
        </View>

        {/* ── Risk level ───────────────────────────────────── */}
        <Text accessibilityRole="header" style={styles.sectionTitle}>Electrical Risk</Text>
        <View style={[styles.riskCard, { backgroundColor: risk.bg }]}>
          <View style={[styles.riskDot, { backgroundColor: risk.accent }]}/>
          <View style={{ flex: 1 }}>
            <Text style={[styles.riskTitle, { color: risk.accent }]}>{risk.title}</Text>
            <Text style={styles.riskSub}>
              Power: {reading?.powerState?.toUpperCase() ?? '—'}
              {reading?.recordedAt
            ? `  ·  ${reading.recordedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            : ''}
            </Text>
          </View>
        </View>

        {/* ── Quick actions ─────────────────────────────────── */}
        <Text accessibilityRole="header" style={styles.sectionTitle}>Quick Actions</Text>
        <View style={styles.quickRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={activeDevice ? `Turn on ${activeDevice.name}` : 'Find a device to turn on'} accessibilityHint={activeDevice ? 'Opens authorization for this device' : 'Opens the device list'} style={[styles.quickBtn, styles.qBtnOn]} onPress={() => activeDevice
            ? router.push({ pathname: '/power-authentication', params: { deviceId: activeDevice.id, deviceName: activeDevice.name, operation: 'POWER_ON' } })
            : router.push('/electrical-devices')}>
            <Text style={styles.qBtnOnTxt}>⚡ Power ON</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={activeDevice ? `Turn off ${activeDevice.name}` : 'Find a device to turn off'} accessibilityHint={activeDevice ? 'Opens authorization for this device' : 'Opens the device list'} style={[styles.quickBtn, styles.qBtnOff]} onPress={() => activeDevice
            ? router.push({ pathname: '/power-authentication', params: { deviceId: activeDevice.id, deviceName: activeDevice.name, operation: 'POWER_OFF' } })
            : router.push('/electrical-devices')}>
            <Text style={styles.qBtnOffTxt}>⏹ Power OFF</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="View devices" onPress={() => router.push('/electrical-devices')} style={[styles.quickBtn, styles.qBtnDev]}>
            <Text style={styles.qBtnDevTxt}>⚙️ Devices</Text>
          </Pressable>
        </View>

        {/* ── Recent operations ─────────────────────────────── */}
        {recentOps.length > 0 ? (<>
            <View style={styles.sRow}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Recent Operations</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="View all recent operations" onPress={() => router.push('/reports')}>
                <Text style={styles.sLink}>View all →</Text>
              </Pressable>
            </View>
            <View style={styles.listCard}>
              {recentOps.map((op, i) => (<View key={op.id} style={[styles.listRow, i === 0 && styles.listRowFirst]}>
                  <View style={[styles.lDot,
                    op.result === 'succeeded' || op.result === 'authorized'
                        ? styles.lDotGreen : styles.lDotRed]}/>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTxt}>{op.description}</Text>
                    <Text style={styles.listMeta}>
                      {op.eventAt ? new Date(op.eventAt).toLocaleString() : ''}
                    </Text>
                  </View>
                </View>))}
            </View>
          </>) : null}

        {/* ── Open alerts ───────────────────────────────────── */}
        {recentAlerts.length > 0 ? (<>
            <View style={styles.sRow}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Open Alerts</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="View all open alerts" onPress={() => router.push('/alerts')}>
                <Text style={styles.sLink}>View all →</Text>
              </Pressable>
            </View>
            <View style={styles.listCard}>
              {recentAlerts.map((al, i) => (<View key={al.id} style={[styles.listRow, i === 0 && styles.listRowFirst]}>
                  <View style={[styles.lDot,
                    al.severity === 'critical' ? styles.lDotRed : styles.lDotOrange]}/>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTxt}>{al.title}</Text>
                    <Text style={[styles.listMeta, { textTransform: 'uppercase' }]}>{al.severity}</Text>
                  </View>
                </View>))}
            </View>
          </>) : null}

      </ScrollView>
    </SafeAreaView>);
}
function createStyles(colors, palette) {
    return StyleSheet.create({
        safe: { flex: 1, backgroundColor: colors.page },
        backgroundGlow: {
            position: 'absolute',
            width: 420,
            height: 420,
            top: -150,
            right: -155,
            opacity: palette.isDark ? 0.18 : 0.1,
        },
        content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 40, maxWidth: 760, alignSelf: 'center', width: '100%' },
        header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginBottom: 4 },
        esp32Pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
        esp32Dot: { width: 7, height: 7, borderRadius: 4 },
        esp32Text: { fontSize: 10, fontWeight: '700' },
        pageTitle: { color: colors.heading, fontSize: 24, fontWeight: '800', marginTop: 10, marginBottom: 2 },
        welcome: { color: colors.muted, fontSize: 12, marginBottom: 16 },
        noticeCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.white, borderWidth: 1, borderLeftWidth: 4, borderColor: colors.line, borderRadius: 12, padding: 12, marginBottom: 16 },
        noticeDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
        noticeTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
        noticeMsg: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 2 },
        sectionTitle: { color: colors.heading, fontSize: 15, fontWeight: '800', marginBottom: 10, marginTop: 4 },
        sRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, marginBottom: 10 },
        sLink: { color: colors.blue, fontSize: 12, fontWeight: '700' },
        socketRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
        socketCard: { flex: 1, backgroundColor: colors.white, borderTopWidth: 3, borderRadius: 10, padding: 10, alignItems: 'center', borderColor: colors.line, borderWidth: 1 },
        socketNum: { fontSize: 22, fontWeight: '800' },
        socketLbl: { color: colors.muted, fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 3, lineHeight: 15 },
        chipList: { gap: 8, paddingBottom: 12 },
        chip: { minHeight: 44, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 8 },
        chipSel: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
        chipTxt: { color: colors.muted, fontSize: 11, fontWeight: '700' },
        chipTxtSel: { color: colors.blue, fontWeight: '800' },
        heroCard: { backgroundColor: palette.brandSurface, borderRadius: 20, padding: 22, marginBottom: 20 },
        heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
        heroDevice: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '700' },
        heroIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
        heroIconTxt: { color: colors.blue, fontSize: 12, fontWeight: '800' },
        powerRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 18 },
        powerVal: { color: colors.white, fontSize: 48, fontWeight: '800', letterSpacing: -1.5 },
        powerUnit: { color: 'rgba(255,255,255,0.7)', fontSize: 18, fontWeight: '700' },
        heroFootnote: { color: 'rgba(255,255,255,0.65)', fontSize: 11, marginTop: 4 },
        metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
        metricCard: { width: '47.5%', backgroundColor: colors.white, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 14 },
        metricLbl: { color: colors.muted, fontSize: 11, fontWeight: '600' },
        metricRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 6 },
        metricVal: { color: colors.ink, fontSize: 22, fontWeight: '800' },
        metricUnit: { color: colors.muted, fontSize: 10, fontWeight: '600' },
        riskCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, padding: 16, marginBottom: 20 },
        riskDot: { width: 12, height: 12, borderRadius: 6 },
        riskTitle: { fontSize: 15, fontWeight: '800' },
        riskSub: { color: colors.muted, fontSize: 11, marginTop: 3 },
        quickRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
        quickBtn: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
        qBtnOn: { backgroundColor: palette.accent },
        qBtnOnTxt: { color: colors.white, fontSize: 12, fontWeight: '800' },
        qBtnOff: { borderWidth: 2, borderColor: colors.red },
        qBtnOffTxt: { color: colors.red, fontSize: 12, fontWeight: '800' },
        qBtnDev: { backgroundColor: colors.blueSoft },
        qBtnDevTxt: { color: colors.blue, fontSize: 12, fontWeight: '800' },
        listCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 12, marginBottom: 16 },
        listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: colors.line },
        listRowFirst: { borderTopWidth: 0 },
        lDot: { width: 8, height: 8, borderRadius: 4 },
        lDotGreen: { backgroundColor: colors.green },
        lDotRed: { backgroundColor: colors.red },
        lDotOrange: { backgroundColor: colors.orange },
        listTxt: { color: colors.ink, fontSize: 12, fontWeight: '600' },
        listMeta: { color: colors.muted, fontSize: 11, marginTop: 1 },
    });
}
