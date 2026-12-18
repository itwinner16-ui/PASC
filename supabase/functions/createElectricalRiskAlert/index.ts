import { createAdminClient, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

// This function is called via a Supabase Database Webhook on sensor_readings INSERT.
// Webhook payload: { type: 'INSERT', table: 'sensor_readings', record: {...} }
Deno.serve(async (request: Request) => {
  const payload = await request.json().catch(() => null);
  if (!payload || payload.type !== 'INSERT' || !payload.record) {
    return errorResponse('Expected a database webhook INSERT payload.', 400);
  }

  const reading = payload.record;
  if (
    (reading.source !== 'esp32' && reading.source !== 'cloud') ||
    (reading.risk_level !== 'warning' && reading.risk_level !== 'critical')
  ) {
    return jsonResponse({ skipped: true });
  }

  if (typeof reading.device_id !== 'string' || !reading.device_id.trim()) {
    return errorResponse(`Sensor reading ${reading.id} has no valid device ID.`, 422);
  }

  const admin = createAdminClient();

  // Check if previous reading has the same risk level
  const { data: prevReadings } = await admin
    .from('sensor_readings')
    .select('source, risk_level')
    .eq('device_id', reading.device_id)
    .lt('recorded_at', reading.recorded_at)
    .order('recorded_at', { ascending: false })
    .limit(1);
  const previous = prevReadings?.[0];
  if (
    previous &&
    (previous.source === 'esp32' || previous.source === 'cloud') &&
    previous.risk_level === reading.risk_level
  ) {
    return jsonResponse({ skipped: true });
  }

  const severity = reading.risk_level === 'critical' ? 'critical' : 'warning';
  const readingSnapshot = {
    voltage_v: reading.voltage_v ?? null,
    current_a: reading.current_a ?? null,
    power_w: reading.power_w ?? null,
    energy_kwh: reading.energy_kwh ?? null,
    temperature_c: reading.temperature_c ?? null,
    humidity_percent: reading.humidity_percent ?? null,
    risk_level: reading.risk_level,
    power_state: reading.power_state === 'on' || reading.power_state === 'off'
      ? reading.power_state
      : 'unknown',
    recorded_at: reading.recorded_at,
  };
  const now = new Date().toISOString();

  // Check for existing alert for this reading
  const { data: existingAlert } = await admin
    .from('alerts')
    .select('id')
    .eq('id', reading.id)
    .maybeSingle();
  if (existingAlert) return jsonResponse({ skipped: true });

  await admin.from('alerts').insert({
    id: reading.id,
    device_id: reading.device_id,
    source: reading.source,
    severity,
    status: 'open',
    title: severity === 'critical' ? 'Critical risk recorded' : 'Warning risk recorded',
    message:
      severity === 'critical'
        ? 'A critical electrical risk was recorded. Review this device.'
        : 'An elevated electrical risk was recorded. Review this device.',
    reading_snapshot: readingSnapshot,
    acknowledged_by: null,
    acknowledged_at: null,
    event_at: reading.recorded_at,
    created_at: now,
  });

  await admin.from('activity_logs').insert({
    user_id: null,
    device_id: reading.device_id,
    activity_type: 'risk_alert_created',
    description:
      severity === 'critical'
        ? 'Critical electrical risk alert created'
        : 'Warning electrical risk alert created',
    result: severity,
    sensor_snapshot: readingSnapshot,
    measurement_at: reading.recorded_at,
    event_at: reading.recorded_at,
    created_at: now,
  });

  return jsonResponse({ created: true });
});
