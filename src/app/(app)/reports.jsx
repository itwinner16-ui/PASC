/**
 * Reports Page — Daily / Weekly / Monthly / Yearly
 * All data from real Supabase queries. No mock data.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getPacsScreenColors } from '@/constants/pacs-palette';
import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { supabase } from '@/services/supabase/client';

// ─────────────────────────────────────────────────────────────
// Date helpers
// ─────────────────────────────────────────────────────────────
function getRange(period) {
  const now   = new Date();
  const start = new Date(now);
  if (period === 'Day') {
    start.setHours(0, 0, 0, 0);
  } else if (period === 'Week') {
    const diff = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
  } else if (period === 'Month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  } else {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
  }
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function fmtDate(d) {
  if (!d) return '—';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

function fmtTime(d) {
  if (!d) return '—';
  return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

// ─────────────────────────────────────────────────────────────
// Minimal pure-JS bar chart
// ─────────────────────────────────────────────────────────────
function BarChart({ values = [], labels = [], color = '#032B5E' }) {
  const max = Math.max(...values, 1);
  const data  = values.slice(0, 8);
  const lbls  = labels.slice(0, 8);
  if (data.length === 0) {
    return <Text style={{ color: '#aaa', textAlign: 'center', paddingVertical: 16, fontSize: 12 }}>No data</Text>;
  }
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 4 }}>
        {data.map((v, i) => {
          const h = Math.max(4, (v / max) * 80);
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
              <Text style={{ color: '#aaa', fontSize: 7, marginBottom: 2 }}>
                {v > 0 ? (Number.isInteger(v) ? v : v.toFixed(1)) : ''}
              </Text>
              <View style={{ width: '80%', height: h, backgroundColor: color, borderRadius: 3 }} />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 4, gap: 4 }}>
        {lbls.map((l, i) => (
          <Text key={i} numberOfLines={1}
            style={{ flex: 1, color: '#aaa', fontSize: 7, textAlign: 'center' }}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Stat card
// ─────────────────────────────────────────────────────────────
function Stat({ label, value, color }) {
  return (
    <View style={[st.card, { borderLeftColor: color }]}>
      <Text style={[st.num, { color }]}>{value ?? '—'}</Text>
      <Text style={st.lbl}>{label}</Text>
    </View>
  );
}
const st = StyleSheet.create({
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#D7E0EB', borderLeftWidth: 4, padding: 12, alignItems: 'center' },
  num:  { fontSize: 22, fontWeight: '800' },
  lbl:  { color: '#526174', fontSize: 10, fontWeight: '700', marginTop: 3, textAlign: 'center' },
});

// ─────────────────────────────────────────────────────────────
// Row item
// ─────────────────────────────────────────────────────────────
function Row({ item, colors }) {
  const LABELS = {
    sign_in: 'Signed in', sign_out: 'Signed out', password_changed: 'Password changed',
    register: 'Registered', power_command_requested: 'Power command',
    power_command_succeeded: 'Power succeeded', power_command_failed: 'Power failed',
    access_approve: 'Access approved', access_reject: 'Access rejected',
    access_suspend: 'Suspended', risk_alert_created: 'Risk alert',
    alert_acknowledged: 'Alert reviewed',
  };
  const title = LABELS[item.activity_type] ?? item.activity_type?.replace(/_/g, ' ') ?? '';
  const r     = (item.result ?? '').toLowerCase();
  const dot   = r === 'succeeded' || r === 'approved' ? colors.green
              : r === 'failed'    || r === 'rejected'  ? colors.red
              : colors.muted;

  return (
    <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderWidth: 1, borderColor: '#D7E0EB', borderRadius: 10, padding: 12, marginBottom: 6, gap: 10, alignItems: 'flex-start' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot, marginTop: 4 }} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: '#18283E' }} numberOfLines={1}>{title}</Text>
          {item.result ? (
            <View style={{ borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: `${dot}22` }}>
              <Text style={{ fontSize: 8, fontWeight: '800', color: dot, textTransform: 'uppercase' }}>{item.result}</Text>
            </View>
          ) : null}
        </View>
        {item.description ? (
          <Text style={{ color: '#526174', fontSize: 11, lineHeight: 15, marginTop: 2 }} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <Text style={{ color: '#aaa', fontSize: 10, marginTop: 3 }}>
          {item.event_at ? fmtTime(new Date(item.event_at)) : '—'}
        </Text>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Alert row
// ─────────────────────────────────────────────────────────────
function AlertRow({ item, colors }) {
  const dot = item.severity === 'critical' ? colors.red : colors.orange;
  return (
    <View style={{ flexDirection: 'row', backgroundColor: '#fff', borderWidth: 1, borderColor: '#D7E0EB', borderLeftWidth: 3, borderLeftColor: dot, borderRadius: 10, padding: 12, marginBottom: 6, gap: 10 }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#18283E', flex: 1 }} numberOfLines={1}>{item.title}</Text>
          <View style={{ borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: `${dot}22` }}>
            <Text style={{ fontSize: 8, fontWeight: '800', color: dot, textTransform: 'uppercase' }}>{item.severity}</Text>
          </View>
        </View>
        <Text style={{ color: '#526174', fontSize: 11, marginTop: 2 }} numberOfLines={2}>{item.message}</Text>
        <Text style={{ color: '#aaa', fontSize: 10, marginTop: 3 }}>
          {item.event_at ? fmtTime(new Date(item.event_at)) : '—'}
          {' · '}{item.status === 'acknowledged' ? 'Reviewed' : 'Open'}
        </Text>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Main screen
// ─────────────────────────────────────────────────────────────
const PERIODS = [
  { id: 'Day',   emoji: '📅', label: 'Daily'   },
  { id: 'Week',  emoji: '📆', label: 'Weekly'  },
  { id: 'Month', emoji: '🗓️', label: 'Monthly' },
  { id: 'Year',  emoji: '📊', label: 'Yearly'  },
];

const TABS = [
  { id: 'overview', emoji: '', label: 'Overview' },
  { id: 'power',    emoji: '', label: 'Power'    },
  { id: 'alerts',   emoji: '', label: 'Alerts'   },
  { id: 'sensor',   emoji: '', label: 'Sensor'   },
  { id: 'security', emoji: '', label: 'Security' },
];

export default function ReportsScreen() {
  const palette = usePacsPalette();
  const colors  = useMemo(() => getPacsScreenColors(palette), [palette]);
  const styles  = useMemo(() => makeStyles(colors, palette), [colors, palette]);

  const { profile, user } = useSmartPacsAuth();
  const isAdmin = profile?.role === 'ADMIN';
  const userId  = user?.id ?? null;

  const [period,     setPeriod]     = useState('Day');
  const [tab,        setTab]        = useState('overview');
  const [loading,    setLoading]    = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting,  setExporting]  = useState(false);
  const [error,      setError]      = useState('');

  // Data
  const [activities, setActivities] = useState([]);
  const [alertsData, setAlertsData] = useState([]);
  const [sensorSum,  setSensorSum]  = useState(null);
  const [powerOps,   setPowerOps]   = useState([]);
  const [secEvents,  setSecEvents]  = useState([]);

  const range = useMemo(() => getRange(period), [period]);

  // ── Fetch ─────────────────────────────────────────────────
  const load = useCallback(async (isRefresh = false) => {
    if (!supabase || !userId) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');

    const { start, end } = range;
    const s = start.toISOString();
    const e = end.toISOString();

    try {
      // 1. All activity logs
      let actQuery = supabase
        .from('activity_logs')
        .select('id, user_id, activity_type, description, result, event_at')
        .gte('event_at', s).lte('event_at', e)
        .order('event_at', { ascending: false }).limit(300);
      if (!isAdmin) actQuery = actQuery.eq('user_id', userId);
      const { data: actData, error: actErr } = await actQuery;
      if (!actErr) setActivities(actData ?? []);

      // 2. Power ops
      const powerRows = (actData ?? []).filter((r) =>
        r.activity_type?.startsWith('power_command')
      );
      setPowerOps(powerRows);

      // 3. Security events
      const secRows = (actData ?? []).filter((r) =>
        ['sign_in','sign_out','password_changed','access_approve','access_reject','access_suspend','power_command_failed'].includes(r.activity_type)
      );
      setSecEvents(secRows);

      // 4. Alerts
      const { data: alData, error: alErr } = await supabase
        .from('alerts')
        .select('id, device_id, severity, title, message, status, event_at')
        .gte('event_at', s).lte('event_at', e)
        .order('event_at', { ascending: false }).limit(200);
      if (!alErr) setAlertsData(alData ?? []);

      // 5. Sensor summary
      let senQuery = supabase
        .from('sensor_readings')
        .select('voltage_v, current_a, power_w, temperature_c, risk_level, recorded_at')
        .gte('recorded_at', s).lte('recorded_at', e)
        .order('recorded_at', { ascending: true }).limit(500);
      const { data: senData, error: senErr } = await senQuery;
      if (!senErr && senData && senData.length > 0) {
        const nums  = (key) => senData.map((r) => r[key]).filter((v) => v != null && isFinite(v));
        const avg   = (arr) => arr.length ? arr.reduce((a,b) => a+b, 0)/arr.length : null;
        const max   = (arr) => arr.length ? Math.max(...arr) : null;
        const risks = { normal:0, warning:0, critical:0 };
        senData.forEach((r) => { if (r.risk_level in risks) risks[r.risk_level]++; });

        // Build chart buckets
        const rangeMs = end - start;
        const byHour  = rangeMs <= 2 * 86400000;
        const buckets = new Map();
        senData.forEach((r) => {
          const d  = new Date(r.recorded_at);
          const lk = byHour
            ? `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}h`
            : `${d.getMonth()+1}/${d.getDate()}`;
          if (!buckets.has(lk)) buckets.set(lk, { p:[], v:[], t:[] });
          const b = buckets.get(lk);
          if (r.power_w       != null) b.p.push(r.power_w);
          if (r.voltage_v     != null) b.v.push(r.voltage_v);
          if (r.temperature_c != null) b.t.push(r.temperature_c);
        });
        const bk = [...buckets.keys()];
        const a  = (arr) => arr.length ? arr.reduce((s,n)=>s+n,0)/arr.length : 0;

        setSensorSum({
          total:      senData.length,
          avgPower:   avg(nums('power_w')),
          maxPower:   max(nums('power_w')),
          avgVolt:    avg(nums('voltage_v')),
          minVolt:    Math.min(...nums('voltage_v')),
          avgCurrent: avg(nums('current_a')),
          maxCurrent: max(nums('current_a')),
          avgTemp:    avg(nums('temperature_c')),
          maxTemp:    max(nums('temperature_c')),
          risks,
          chartLabels:  bk,
          chartPower:   bk.map((k) => a(buckets.get(k).p)),
          chartVoltage: bk.map((k) => a(buckets.get(k).v)),
          chartTemp:    bk.map((k) => a(buckets.get(k).t)),
        });
      } else {
        setSensorSum(null);
      }
    } catch (err) {
      setError(err.message ?? 'Could not load report.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [range, userId, isAdmin]);

  useEffect(() => { void load(); }, [load]);

  // ── Export CSV ────────────────────────────────────────────
  async function handleExport() {
    setExporting(true);
    try {
      const rows = tab === 'alerts'
        ? alertsData.map((r) => `${r.severity},${r.title},${r.status},${r.event_at ? new Date(r.event_at).toLocaleString() : ''}`)
        : (tab === 'power' ? powerOps : tab === 'security' ? secEvents : activities)
            .map((r) => `${r.activity_type},${r.description ?? ''},${r.result ?? ''},${r.event_at ? new Date(r.event_at).toLocaleString() : ''}`);
      const header = tab === 'alerts'
        ? 'Severity,Title,Status,Time'
        : 'Activity Type,Description,Result,Time';
      const csv = [header, ...rows].join('\n');
      await Share.share({
        title:   `PACS ${TABS.find((t) => t.id === tab)?.label} Report — ${period}`,
        message: `PACS Report — ${period} — ${fmtDate(range.start)} to ${fmtDate(range.end)}\n\n${csv}`,
      });
    } catch (err) {
      console.error('[Reports] export:', err);
    } finally {
      setExporting(false);
    }
  }

  // ── Derived stats ─────────────────────────────────────────
  const powerSucceeded = powerOps.filter((r) => r.result === 'succeeded').length;
  const powerFailed    = powerOps.filter((r) => r.result === 'failed').length;
  const critical       = alertsData.filter((a) => a.severity === 'critical').length;
  const warnings       = alertsData.filter((a) => a.severity === 'warning').length;
  const signIns        = secEvents.filter((r) => r.activity_type === 'sign_in').length;

  // ─────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}>

        {/* ── Header ───────────────────────────── */}
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>PACS ANALYTICS</Text>
            <Text style={styles.title}>Reports</Text>
          </View>
          <Pressable style={[styles.expBtn, (exporting||loading) && {opacity:0.4}]}
            disabled={exporting||loading} onPress={handleExport}>
            <Text style={styles.expTxt}>{exporting ? '…' : '↑ CSV'}</Text>
          </Pressable>
        </View>

        {/* ── Period: Daily / Weekly / Monthly / Yearly ─── */}
        <View style={styles.periodRow}>
          {PERIODS.map((p) => (
            <Pressable key={p.id}
              style={[styles.periodBtn, period === p.id && styles.periodBtnOn]}
              onPress={() => setPeriod(p.id)}>
              <Text style={styles.periodEmoji}>{p.emoji}</Text>
              <Text style={[styles.periodLbl, period === p.id && styles.periodLblOn]}>
                {p.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Date range label */}
        <Text style={styles.dateRange}>
          {fmtDate(range.start)}{period !== 'Day' ? ` — ${fmtDate(range.end)}` : ''}
        </Text>

        {/* ── Loading / Error ───────────────────── */}
        {loading ? (
          <View style={styles.loadBox}>
            <ActivityIndicator color={colors.blue} size="large" />
            <Text style={styles.loadTxt}>Loading {PERIODS.find((p)=>p.id===period)?.label.toLowerCase()} report…</Text>
          </View>
        ) : error ? (
          <View style={styles.errBox}>
            <Text style={styles.errTitle}>Could not load report</Text>
            <Text style={styles.errMsg}>{error}</Text>
            <Pressable style={styles.retryBtn} onPress={() => load()}>
              <Text style={styles.retryTxt}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* ── Summary stats ─────────────────── */}
            <View style={styles.row3}>
              <Stat label="Total Events"   value={activities.length} color={colors.blue}   />
              <Stat label="Power Ops"      value={powerOps.length}   color={colors.orange} />
              <Stat label="Alerts"         value={alertsData.length} color={colors.red}    />
            </View>

            {/* ── Report type tabs ──────────────── */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabList}>
              {TABS.map((t) => (
                <Pressable key={t.id}
                  style={[styles.tabBtn, tab === t.id && styles.tabBtnOn]}
                  onPress={() => setTab(t.id)}>
                  <Text style={styles.tabEmoji}>{t.emoji}</Text>
                  <Text style={[styles.tabLbl, tab === t.id && styles.tabLblOn]}>{t.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* ════════════════════════════════════
                OVERVIEW
            ════════════════════════════════════ */}
            {tab === 'overview' && (
              <View>
                <Text style={styles.secTitle}>
                  {PERIODS.find((p)=>p.id===period)?.label} Activity Summary
                </Text>
                <View style={styles.row3}>
                  <Stat label="Succeeded"  value={activities.filter((r)=>r.result==='succeeded').length} color={colors.green}  />
                  <Stat label="Failed"     value={activities.filter((r)=>r.result==='failed').length}    color={colors.red}    />
                  <Stat label="Sign-ins"   value={signIns}                                               color={colors.blue}   />
                </View>
                <Text style={styles.secTitle}>All Events ({activities.length})</Text>
                {activities.length === 0 ? <Empty period={period} /> : (
                  <>
                    {activities.slice(0, 30).map((item, i) => <Row key={item.id??i} item={item} colors={colors} />)}
                    {activities.length > 30 && <Text style={styles.moreNote}>Showing 30 of {activities.length} — export CSV for full list.</Text>}
                  </>
                )}
              </View>
            )}

            {/* ════════════════════════════════════
                POWER OPERATIONS
            ════════════════════════════════════ */}
            {tab === 'power' && (
              <View>
                <Text style={styles.secTitle}>
                  {PERIODS.find((p)=>p.id===period)?.label} Power Operations
                </Text>
                <View style={styles.row3}>
                  <Stat label="Total"     value={powerOps.length} color={colors.blue}   />
                  <Stat label="Succeeded" value={powerSucceeded}   color={colors.green}  />
                  <Stat label="Failed"    value={powerFailed}      color={colors.red}    />
                </View>
                <Text style={styles.secTitle}>Power History ({powerOps.length})</Text>
                {powerOps.length === 0 ? <Empty period={period} msg="No power operations in this period." /> : (
                  <>
                    {powerOps.slice(0, 40).map((item, i) => <Row key={item.id??i} item={item} colors={colors} />)}
                    {powerOps.length > 40 && <Text style={styles.moreNote}>Showing 40 of {powerOps.length}.</Text>}
                  </>
                )}
              </View>
            )}

            {/* ════════════════════════════════════
                ALERTS
            ════════════════════════════════════ */}
            {tab === 'alerts' && (
              <View>
                <Text style={styles.secTitle}>
                  {PERIODS.find((p)=>p.id===period)?.label} Safety Alerts
                </Text>
                <View style={styles.row3}>
                  <Stat label="Total"    value={alertsData.length} color={colors.orange} />
                  <Stat label="Critical" value={critical}           color={colors.red}    />
                  <Stat label="Warning"  value={warnings}           color={colors.orange} />
                </View>
                {alertsData.length > 1 && (
                  <>
                    <Text style={styles.secTitle}>Alert Distribution</Text>
                    <View style={styles.chartCard}>
                      <BarChart values={[critical, warnings]} labels={['Critical','Warning']} color={colors.red} />
                    </View>
                  </>
                )}
                <Text style={styles.secTitle}>Alert History ({alertsData.length})</Text>
                {alertsData.length === 0 ? <Empty period={period} msg="No alerts in this period. ✅" /> : (
                  <>
                    {alertsData.slice(0, 40).map((item, i) => <AlertRow key={item.id??i} item={item} colors={colors} />)}
                    {alertsData.length > 40 && <Text style={styles.moreNote}>Showing 40 of {alertsData.length}.</Text>}
                  </>
                )}
              </View>
            )}

            {/* ════════════════════════════════════
                SENSOR DATA
            ════════════════════════════════════ */}
            {tab === 'sensor' && (
              <View>
                <Text style={styles.secTitle}>
                  {PERIODS.find((p)=>p.id===period)?.label} Sensor Readings
                </Text>
                {!sensorSum ? (
                  <Empty period={period} msg="No sensor readings in this period." />
                ) : (
                  <>
                    <View style={styles.row3}>
                      <Stat label="Readings" value={sensorSum.total}                                   color={colors.blue}   />
                      <Stat label="Normal"   value={sensorSum.risks.normal}                            color={colors.green}  />
                      <Stat label="Risk"     value={(sensorSum.risks.warning??0)+(sensorSum.risks.critical??0)} color={colors.red} />
                    </View>
                    {/* Electrical averages grid */}
                    <Text style={styles.secTitle}>Electrical Averages</Text>
                    <View style={styles.sensorGrid}>
                      {[
                        { lbl:'Avg Power',   v: sensorSum.avgPower,   unit:'W',  c: colors.blue   },
                        { lbl:'Max Power',   v: sensorSum.maxPower,   unit:'W',  c: colors.orange },
                        { lbl:'Avg Voltage', v: sensorSum.avgVolt,    unit:'V',  c: colors.blue   },
                        { lbl:'Min Voltage', v: sensorSum.minVolt,    unit:'V',  c: colors.red    },
                        { lbl:'Avg Current', v: sensorSum.avgCurrent, unit:'A',  c: colors.blue   },
                        { lbl:'Max Current', v: sensorSum.maxCurrent, unit:'A',  c: colors.orange },
                        { lbl:'Avg Temp',    v: sensorSum.avgTemp,    unit:'°C', c: colors.orange },
                        { lbl:'Max Temp',    v: sensorSum.maxTemp,    unit:'°C', c: colors.red    },
                      ].map((m) => (
                        <View key={m.lbl} style={[styles.sensorCard, { borderLeftColor: m.c }]}>
                          <Text style={[styles.sensorVal, { color: m.c }]}>
                            {m.v != null ? `${m.v.toFixed(m.unit==='°C'?1:2)} ${m.unit}` : '—'}
                          </Text>
                          <Text style={styles.sensorLbl}>{m.lbl}</Text>
                        </View>
                      ))}
                    </View>
                    {/* Power chart */}
                    {sensorSum.chartPower?.length > 0 && (
                      <>
                        <Text style={styles.secTitle}>Power (W) Over Time</Text>
                        <View style={styles.chartCard}>
                          <BarChart values={sensorSum.chartPower} labels={sensorSum.chartLabels} color={colors.blue} />
                        </View>
                      </>
                    )}
                    {/* Voltage chart */}
                    {sensorSum.chartVoltage?.length > 0 && (
                      <>
                        <Text style={styles.secTitle}>Voltage (V) Over Time</Text>
                        <View style={styles.chartCard}>
                          <BarChart values={sensorSum.chartVoltage} labels={sensorSum.chartLabels} color={colors.orange} />
                        </View>
                      </>
                    )}
                    {/* Temperature chart */}
                    {sensorSum.chartTemp?.length > 0 && (
                      <>
                        <Text style={styles.secTitle}>Temperature (°C) Over Time</Text>
                        <View style={styles.chartCard}>
                          <BarChart values={sensorSum.chartTemp} labels={sensorSum.chartLabels} color={colors.red} />
                        </View>
                      </>
                    )}
                    <Text style={styles.readNote}>Based on {sensorSum.total} readings.</Text>
                  </>
                )}
              </View>
            )}

            {/* ════════════════════════════════════
                SECURITY
            ════════════════════════════════════ */}
            {tab === 'security' && (
              <View>
                <Text style={styles.secTitle}>
                  {PERIODS.find((p)=>p.id===period)?.label} Security Events
                </Text>
                <View style={styles.row3}>
                  <Stat label="Events"    value={secEvents.length}                                                    color={colors.blue}  />
                  <Stat label="Failures"  value={secEvents.filter((r)=>r.result==='failed').length}                   color={colors.red}   />
                  <Stat label="Sign-ins"  value={secEvents.filter((r)=>r.activity_type==='sign_in').length}            color={colors.green} />
                </View>
                <Text style={styles.secTitle}>Security Log ({secEvents.length})</Text>
                {secEvents.length === 0 ? <Empty period={period} msg="No security events in this period." /> : (
                  <>
                    {secEvents.slice(0, 40).map((item, i) => <Row key={item.id??i} item={item} colors={colors} />)}
                    {secEvents.length > 40 && <Text style={styles.moreNote}>Showing 40 of {secEvents.length}.</Text>}
                  </>
                )}
              </View>
            )}

          </>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

function Empty({ period, msg }) {
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#D7E0EB', padding: 24, alignItems: 'center', marginVertical: 8 }}>
      <Text style={{ fontSize: 32, marginBottom: 8 }}>📭</Text>
      <Text style={{ color: '#18283E', fontSize: 14, fontWeight: '800', marginBottom: 4 }}>No data</Text>
      <Text style={{ color: '#526174', fontSize: 12, textAlign: 'center' }}>
        {msg ?? `No events recorded for this ${period.toLowerCase()} period.`}
      </Text>
    </View>
  );
}

function makeStyles(colors, palette) {
  return StyleSheet.create({
    safe:        { flex: 1, backgroundColor: colors.page },
    content:     { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 48, maxWidth: 760, alignSelf: 'center', width: '100%' },
    header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
    eyebrow:     { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
    title:       { color: colors.heading, fontSize: 24, fontWeight: '800', marginTop: 2 },
    expBtn:      { backgroundColor: palette.brandSurface, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
    expTxt:      { color: '#fff', fontSize: 12, fontWeight: '700' },
    periodRow:   { flexDirection: 'row', gap: 8, marginBottom: 10 },
    periodBtn:   { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
    periodBtnOn: { backgroundColor: palette.brandSurface, borderColor: palette.brandSurface },
    periodEmoji: { fontSize: 16, marginBottom: 3 },
    periodLbl:   { color: colors.muted, fontSize: 10, fontWeight: '700' },
    periodLblOn: { color: '#fff' },
    dateRange:   { color: colors.muted, fontSize: 11, textAlign: 'center', marginBottom: 14 },
    loadBox:     { alignItems: 'center', paddingVertical: 48, gap: 12 },
    loadTxt:     { color: colors.muted, fontSize: 13 },
    errBox:      { borderRadius: 12, padding: 18, alignItems: 'center', backgroundColor: colors.redSoft, marginVertical: 16 },
    errTitle:    { color: colors.red, fontSize: 14, fontWeight: '800', marginBottom: 4 },
    errMsg:      { color: colors.muted, fontSize: 12, textAlign: 'center' },
    retryBtn:    { marginTop: 12, backgroundColor: colors.blue, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 9 },
    retryTxt:    { color: '#fff', fontSize: 13, fontWeight: '700' },
    row3:        { flexDirection: 'row', gap: 8, marginBottom: 12 },
    tabList:     { gap: 8, paddingBottom: 14 },
    tabBtn:      { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white, paddingHorizontal: 12, paddingVertical: 7 },
    tabBtnOn:    { backgroundColor: palette.brandSurface, borderColor: palette.brandSurface },
    tabEmoji:    { fontSize: 13 },
    tabLbl:      { color: colors.muted, fontSize: 11, fontWeight: '700' },
    tabLblOn:    { color: '#fff' },
    secTitle:    { color: colors.heading, fontSize: 14, fontWeight: '800', marginBottom: 10, marginTop: 4 },
    moreNote:    { color: colors.muted, fontSize: 11, textAlign: 'center', marginTop: 8, marginBottom: 12 },
    chartCard:   { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 14, marginBottom: 14 },
    sensorGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
    sensorCard:  { width: '47.5%', backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderLeftWidth: 4, borderRadius: 12, padding: 12 },
    sensorVal:   { fontSize: 16, fontWeight: '800' },
    sensorLbl:   { color: colors.muted, fontSize: 10, fontWeight: '600', marginTop: 3 },
    readNote:    { color: colors.muted, fontSize: 11, textAlign: 'center', marginVertical: 8 },
  });
}
