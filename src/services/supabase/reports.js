/**
 * reports.js
 *
 * All report data queries for the PACS Reports module.
 * Every function queries real Supabase tables — no mock data.
 *
 * Tables used:
 *   public.activity_logs     — operations, sign-ins, power commands
 *   public.alerts            — electrical risk alerts
 *   public.sensor_readings   — voltage/current/temperature/risk
 *   public.device_usage_logs — per-operation audit (power ON/OFF)
 *   public.access_requests   — device access requests
 *   public.devices           — device list
 *   public.electrical_devices— named device catalogue
 */
import { supabase } from './client';

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function logError(ctx, err) {
  console.error(`[reports] ${ctx}:`, { message: err?.message, code: err?.code });
}

// ── Date helpers ─────────────────────────────────────────────

export function getDateRange(period, referenceDate = new Date()) {
  const end   = new Date(referenceDate);
  const start = new Date(referenceDate);

  if (period === 'Day') {
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else if (period === 'Week') {
    const day = start.getDay();
    const diff = (day + 6) % 7; // Monday = 0
    start.setDate(start.getDate() - diff);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else if (period === 'Month') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else if (period === 'Year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  } else {
    // Custom — caller passes start/end directly
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
  }
  return { start, end };
}

export function formatDateLabel(date) {
  return date.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTimeLabel(date) {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// ── A. Daily / Period Operations Report ──────────────────────

/**
 * Returns all activity_logs entries in the date range.
 * Used for: Daily/Weekly/Monthly/Yearly activity report.
 */
export async function fetchActivityReport(startDate, endDate, userId, isAdmin) {
  const client = requireClient();
  try {
    let query = client
      .from('activity_logs')
      .select('id, user_id, device_id, activity_type, description, result, event_at')
      .gte('event_at', startDate.toISOString())
      .lte('event_at', endDate.toISOString())
      .order('event_at', { ascending: false })
      .limit(500);

    if (!isAdmin && userId) query = query.eq('user_id', userId);

    const { data, error } = await query;
    if (error) { logError('fetchActivityReport', error); throw new Error(error.message); }
    return (data ?? []).map((r) => ({
      id:           r.id,
      userId:       r.user_id,
      deviceId:     r.device_id,
      activityType: r.activity_type,
      description:  r.description,
      result:       r.result,
      eventAt:      r.event_at ? new Date(r.event_at) : null,
    }));
  } catch (err) { logError('fetchActivityReport', err); throw err; }
}

// B. Power ON/OFF operations

/**
 * Returns power command operations from activity_logs.
 * activity_type IN ('power_command_requested','power_command_succeeded','power_command_failed')
 */
export async function fetchPowerOperations(startDate, endDate, userId, isAdmin) {
  const client = requireClient();
  try {
    let query = client
      .from('activity_logs')
      .select('id, user_id, device_id, activity_type, description, result, event_at')
      .in('activity_type', ['power_command_requested', 'power_command_succeeded', 'power_command_failed'])
      .gte('event_at', startDate.toISOString())
      .lte('event_at', endDate.toISOString())
      .order('event_at', { ascending: false })
      .limit(300);

    if (!isAdmin && userId) query = query.eq('user_id', userId);

    const { data, error } = await query;
    if (error) { logError('fetchPowerOperations', error); throw new Error(error.message); }
    return (data ?? []).map((r) => ({
      id:           r.id,
      userId:       r.user_id,
      deviceId:     r.device_id,
      activityType: r.activity_type,
      description:  r.description,
      result:       r.result ?? 'unknown',
      eventAt:      r.event_at ? new Date(r.event_at) : null,
    }));
  } catch (err) { logError('fetchPowerOperations', err); throw err; }
}

// ── C. Access requests report ─────────────────────────────────

export async function fetchAccessRequestsReport(startDate, endDate, userId, isAdmin) {
  const client = requireClient();
  try {
    let query = client
      .from('access_requests')
      .select('id, user_id, device_id, reason, status, created_at, reviewed_at, review_note, electrical_devices(name, device_type)')
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
      .order('created_at', { ascending: false })
      .limit(300);

    if (!isAdmin && userId) query = query.eq('user_id', userId);

    const { data, error } = await query;
    if (error) {
      // Table may not exist yet — return empty gracefully
      if (error.code === '42P01') return [];
      logError('fetchAccessRequestsReport', error);
      throw new Error(error.message);
    }
    return (data ?? []).map((r) => ({
      id:          r.id,
      userId:      r.user_id,
      deviceId:    r.device_id,
      deviceName:  r.electrical_devices?.name ?? `Device ${r.device_id}`,
      deviceType:  r.electrical_devices?.device_type ?? 'unknown',
      reason:      r.reason,
      status:      r.status,
      createdAt:   r.created_at ? new Date(r.created_at) : null,
      reviewedAt:  r.reviewed_at ? new Date(r.reviewed_at) : null,
      reviewNote:  r.review_note,
    }));
  } catch (err) { logError('fetchAccessRequestsReport', err); throw err; }
}

// ── D. Electrical safety / alerts report ─────────────────────

export async function fetchSafetyAlertsReport(startDate, endDate) {
  const client = requireClient();
  try {
    const { data, error } = await client
      .from('alerts')
      .select('id, device_id, source, severity, title, message, status, event_at, reading_snapshot')
      .gte('event_at', startDate.toISOString())
      .lte('event_at', endDate.toISOString())
      .order('event_at', { ascending: false })
      .limit(300);

    if (error) { logError('fetchSafetyAlertsReport', error); throw new Error(error.message); }
    return (data ?? []).map((r) => ({
      id:              r.id,
      deviceId:        r.device_id,
      source:          r.source,
      severity:        r.severity,
      title:           r.title,
      message:         r.message,
      status:          r.status,
      eventAt:         r.event_at ? new Date(r.event_at) : null,
      readingSnapshot: r.reading_snapshot,
    }));
  } catch (err) { logError('fetchSafetyAlertsReport', err); throw err; }
}

// ── E. Sensor readings summary ────────────────────────────────
 
export async function fetchSensorSummary(startDate, endDate, deviceId) {
  const client = requireClient();
  try {
    let query = client
      .from('sensor_readings')
      .select('device_id, voltage_v, current_a, power_w, temperature_c, risk_level, power_state, recorded_at')
      .gte('recorded_at', startDate.toISOString())
      .lte('recorded_at', endDate.toISOString())
      .order('recorded_at', { ascending: true })
      .limit(500);

    if (deviceId) query = query.eq('device_id', deviceId);

    const { data, error } = await query;
    if (error) { logError('fetchSensorSummary', error); throw new Error(error.message); }

    const rows = data ?? [];
    if (rows.length === 0) return null;

    const nums = (key) => rows.map((r) => r[key]).filter((v) => v != null && Number.isFinite(v));
    const avg  = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    const max  = (arr) => arr.length ? Math.max(...arr) : null;
    const min  = (arr) => arr.length ? Math.min(...arr) : null;

    const riskCounts = { normal: 0, warning: 0, critical: 0, unknown: 0 };
    rows.forEach((r) => { if (r.risk_level in riskCounts) riskCounts[r.risk_level]++; });

    // Build chart data — group by hour or day depending on range
    const rangeMs = endDate - startDate;
    const useHour = rangeMs <= 2 * 24 * 60 * 60 * 1000; // ≤ 2 days → hourly

    const buckets = new Map();
    rows.forEach((r) => {
      const d = new Date(r.recorded_at);
      const key = useHour
        ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:00`
        : `${d.getMonth() + 1}/${d.getDate()}`;
      if (!buckets.has(key)) buckets.set(key, { powerW: [], voltageV: [], tempC: [] });
      const b = buckets.get(key);
      if (r.power_w     != null) b.powerW.push(r.power_w);
      if (r.voltage_v   != null) b.voltageV.push(r.voltage_v);
      if (r.temperature_c != null) b.tempC.push(r.temperature_c);
    });

    const chartLabels = [...buckets.keys()];
    const chartPower  = chartLabels.map((k) => avg(buckets.get(k).powerW) ?? 0);
    const chartVolt   = chartLabels.map((k) => avg(buckets.get(k).voltageV) ?? 0);
    const chartTemp   = chartLabels.map((k) => avg(buckets.get(k).tempC) ?? 0);

    return {
      totalReadings: rows.length,
      avgPowerW:     avg(nums('power_w')),
      maxPowerW:     max(nums('power_w')),
      avgVoltageV:   avg(nums('voltage_v')),
      minVoltageV:   min(nums('voltage_v')),
      maxVoltageV:   max(nums('voltage_v')),
      avgCurrentA:   avg(nums('current_a')),
      maxCurrentA:   max(nums('current_a')),
      avgTempC:      avg(nums('temperature_c')),
      maxTempC:      max(nums('temperature_c')),
      riskCounts,
      chartLabels,
      chartPower,
      chartVolt,
      chartTemp,
    };
  } catch (err) { logError('fetchSensorSummary', err); throw err; }
}

// ── F. Device usage summary ───────────────────────────────────

export async function fetchDeviceUsageSummary(startDate, endDate, userId, isAdmin) {
  const client = requireClient();
  try {
    let query = client
      .from('activity_logs')
      .select('device_id, activity_type, result, event_at')
      .in('activity_type', ['power_command_requested', 'power_command_succeeded', 'power_command_failed'])
      .gte('event_at', startDate.toISOString())
      .lte('event_at', endDate.toISOString())
      .limit(1000);

    if (!isAdmin && userId) query = query.eq('user_id', userId);

    const { data, error } = await query;
    if (error) { logError('fetchDeviceUsageSummary', error); throw new Error(error.message); }

    // Group by device_id
    const summary = new Map();
    for (const r of data ?? []) {
      const id = r.device_id ?? 'unknown';
      if (!summary.has(id)) summary.set(id, { deviceId: id, total: 0, succeeded: 0, failed: 0 });
      const entry = summary.get(id);
      entry.total++;
      if (r.result === 'succeeded') entry.succeeded++;
      if (r.result === 'failed')    entry.failed++;
    }
    return [...summary.values()].sort((a, b) => b.total - a.total);
  } catch (err) { logError('fetchDeviceUsageSummary', err); throw err; }
}

// ── G. Security report ────────────────────────────────────────

export async function fetchSecurityReport(startDate, endDate, userId, isAdmin) {
  const client = requireClient();
  try {
    let query = client
      .from('activity_logs')
      .select('id, user_id, device_id, activity_type, description, result, event_at')
      .in('activity_type', [
        'sign_in', 'sign_out', 'password_changed',
        'access_approve', 'access_reject', 'access_suspend',
        'power_command_failed',
      ])
      .gte('event_at', startDate.toISOString())
      .lte('event_at', endDate.toISOString())
      .order('event_at', { ascending: false })
      .limit(300);

    if (!isAdmin && userId) query = query.eq('user_id', userId);

    const { data, error } = await query;
    if (error) { logError('fetchSecurityReport', error); throw new Error(error.message); }
    return (data ?? []).map((r) => ({
      id:           r.id,
      userId:       r.user_id,
      deviceId:     r.device_id,
      activityType: r.activity_type,
      description:  r.description,
      result:       r.result,
      eventAt:      r.event_at ? new Date(r.event_at) : null,
    }));
  } catch (err) { logError('fetchSecurityReport', err); throw err; }
}

// ── H. Report summary stats ───────────────────────────────────

export async function fetchReportStats(startDate, endDate, userId, isAdmin) {
  const client = requireClient();
  try {
    const [opsResult, alertsResult, requestsResult] = await Promise.all([
      client
        .from('activity_logs')
        .select('id, result', { count: 'exact' })
        .gte('event_at', startDate.toISOString())
        .lte('event_at', endDate.toISOString())
        .limit(1),
      client
        .from('alerts')
        .select('id, severity', { count: 'exact' })
        .gte('event_at', startDate.toISOString())
        .lte('event_at', endDate.toISOString())
        .limit(1),
      client
        .from('access_requests')
        .select('id, status', { count: 'exact' })
        .gte('created_at', startDate.toISOString())
        .lte('created_at', endDate.toISOString())
        .limit(1)
        .then((r) => ({ ...r, error: r.error?.code === '42P01' ? null : r.error })),
    ]);

    return {
      totalActivities: opsResult.count ?? 0,
      totalAlerts:     alertsResult.count ?? 0,
      totalRequests:   requestsResult.count ?? 0,
    };
  } catch (err) {
    logError('fetchReportStats', err);
    return { totalActivities: 0, totalAlerts: 0, totalRequests: 0 };
  }
}

// ── I. Build CSV text for export ─────────────────────────────

export function buildCsv(headers, rows) {
  const escape = (v) => {
    if (v == null) return '';
    const str = String(v);
    return str.includes(',') || str.includes('"') || str.includes('\n')
      ? `"${str.replace(/"/g, '""')}"`
      : str;
  };
  const lines = [
    headers.map(escape).join(','),
    ...rows.map((row) => row.map(escape).join(',')),
  ];
  return lines.join('\n');
}
