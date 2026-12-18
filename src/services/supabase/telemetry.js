import { supabase } from './client';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add the public Supabase values to .env.');
  }
  return supabase;
}

function toDate(value) {
  if (typeof value === 'string' && value) {
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  return null;
}

function toNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toAccessibleDevice(row) {
  const id = String(row.id);
  const name = [row.name, row.device_name, row.label].find(
    (v) => typeof v === 'string' && v.trim().length > 0,
  );
  return { id, name: name?.trim() ?? `Device ${id}` };
}

function toSensorSnapshot(data) {
  const riskLevel =
    data.risk_level === 'normal' || data.risk_level === 'warning' || data.risk_level === 'critical'
      ? data.risk_level
      : 'unknown';
  const powerState =
    data.power_state === 'on' || data.power_state === 'off' ? data.power_state : 'unknown';
  return {
    voltageV: toNumber(data.voltage_v),
    currentA: toNumber(data.current_a),
    powerW: toNumber(data.power_w),
    energyKwh: toNumber(data.energy_kwh),
    temperatureC: toNumber(data.temperature_c),
    humidityPercent: toNumber(data.humidity_percent),
    riskLevel,
    powerState,
    recordedAt: toDate(data.recorded_at),
  };
}

function toSensorReading(row) {
  const source =
    row.source === 'esp32' || row.source === 'cloud' || row.source === 'demo'
      ? row.source
      : 'unknown';
  return {
    ...toSensorSnapshot(row),
    deviceId: typeof row.device_id === 'string' ? row.device_id : '',
    receivedAt: toDate(row.received_at),
    source,
    energyIncrementKwh: toNumber(row.energy_increment_kwh),
  };
}

function toDeviceAlert(row) {
  const id = String(row.id);
  if (
    typeof row.device_id !== 'string' ||
    (row.severity !== 'warning' && row.severity !== 'critical') ||
    typeof row.title !== 'string' ||
    typeof row.message !== 'string'
  ) {
    throw new Error(`Alert ${id} is missing required fields.`);
  }
  const readingSnapshot =
    typeof row.reading_snapshot === 'object' && row.reading_snapshot !== null
      ? toSensorSnapshot(row.reading_snapshot)
      : null;
  return {
    id,
    deviceId: row.device_id,
    source: row.source === 'esp32' || row.source === 'cloud' ? row.source : 'unknown',
    severity: row.severity,
    title: row.title,
    message: row.message,
    status: row.status === 'acknowledged' ? 'acknowledged' : 'open',
    acknowledgedBy: typeof row.acknowledged_by === 'string' ? row.acknowledged_by : null,
    acknowledgedAt: toDate(row.acknowledged_at),
    readingSnapshot,
    eventAt: toDate(row.event_at),
    createdAt: toDate(row.created_at),
  };
}

function toSystemActivity(row) {
  const id = String(row.id);
  const eventAt = toDate(row.event_at);
  if (typeof row.activity_type !== 'string' || typeof row.description !== 'string' || !eventAt) {
    throw new Error(`Activity ${id} is missing required fields.`);
  }
  return {
    id,
    userId: typeof row.user_id === 'string' ? row.user_id : null,
    deviceId: typeof row.device_id === 'string' ? row.device_id : null,
    activityType: row.activity_type,
    description: row.description,
    result: typeof row.result === 'string' ? row.result : null,
    eventAt,
  };
}

export function observeAccessibleDevices(userId, onUpdate, onError) {
  const client = requireClient();
  let disposed = false;

  const fetchDevices = async () => {
    if (disposed) return;
    try {
      const { data: { user } } = await client.auth.getUser();
      if (disposed || !user || user.id !== userId) return;

      const isAdmin = user.app_metadata?.role === 'ADMIN' || user.app_metadata?.admin === true;
      if (!isAdmin) {
        // For non-admins, fetch owned + shared devices
        const { data: owned } = await client
          .from('devices')
          .select('*')
          .eq('owner_id', userId)
          .limit(100);
        const { data: shared } = await client
          .from('devices')
          .select('*')
          .contains('authorized_user_ids', [userId])
          .limit(100);
        const allDevices = new Map();
        for (const row of [...(owned ?? []), ...(shared ?? [])]) {
          const device = toAccessibleDevice(row);
          allDevices.set(device.id, device);
        }
        const sorted = [...allDevices.values()].sort((a, b) => a.name.localeCompare(b.name));
        if (!disposed) onUpdate(sorted);
        return;
      }
      const { data, error } = await client.from('devices').select('*').limit(100);
      if (error) throw error;
      const devices = (data ?? [])
        .map((row) => toAccessibleDevice(row))
        .sort((a, b) => a.name.localeCompare(b.name));
      if (!disposed) onUpdate(devices);
    } catch (error) {
      if (!disposed) onError(error instanceof Error ? error : new Error('Failed to load devices.'));
    }
  };

  void fetchDevices();

  const channel = client
    .channel(`devices:${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, () => void fetchDevices())
    .subscribe();

  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export function observeLatestReading(deviceId, onUpdate, onError) {
  const client = requireClient();
  let disposed = false;

  const fetchLatest = () => {
    client
      .from('sensor_readings')
      .select('*')
      .eq('device_id', deviceId)
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (disposed) return;
        if (error) { onError(error); return; }
        onUpdate(data ? toSensorReading(data) : null);
      });
  };

  fetchLatest();

  const channel = client
    .channel(`sensor_readings:${deviceId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'sensor_readings', filter: `device_id=eq.${deviceId}` },
      () => fetchLatest(),
    )
    .subscribe();

  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export function observeAccessibleAlerts(userId, deviceIds, onUpdate, onError) {
  const client = requireClient();
  let disposed = false;
  const maxResults = 100;

  const fetchAlerts = () => {
    const uniqueIds = [...new Set(deviceIds)];
    if (uniqueIds.length === 0) { onUpdate([], false); return; }
    client
      .from('alerts')
      .select('*')
      .in('device_id', uniqueIds)
      .order('created_at', { ascending: false })
      .limit(maxResults)
      .then(({ data, error }) => {
        if (disposed) return;
        if (error) { onError(error); return; }
        try {
          const alerts = (data ?? []).map((row) => toDeviceAlert(row));
          onUpdate(alerts, (data?.length ?? 0) >= maxResults);
        } catch (err) {
          onError(err instanceof Error ? err : new Error('Unable to read alert data.'));
        }
      });
  };

  fetchAlerts();

  const channel = client
    .channel(`alerts:${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts' }, fetchAlerts)
    .subscribe();

  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}

export function observeSystemActivities(userId, deviceIds, startAt, endAt, onUpdate, onError) {
  const client = requireClient();
  let disposed = false;
  const maxResults = 200;

  const fetchActivities = async () => {
    if (disposed) return;
    try {
      const { data: { user } } = await client.auth.getUser();
      if (disposed || !user || user.id !== userId) return;
      const isAdmin = user.app_metadata?.role === 'ADMIN' || user.app_metadata?.admin === true;

      const startIso = startAt.toISOString();
      const endIso = endAt.toISOString();

      if (isAdmin) {
        const { data, error } = await client
          .from('activity_logs')
          .select('*')
          .gte('event_at', startIso)
          .lte('event_at', endIso)
          .order('event_at', { ascending: false })
          .limit(maxResults);
        if (error) throw error;
        const activities = (data ?? []).map((row) => toSystemActivity(row));
        if (!disposed) onUpdate(activities, (data?.length ?? 0) >= maxResults);
        return;
      }

      const uniqueIds = [...new Set(deviceIds)];
      const makeQuery = (q) => Promise.resolve(q);
      const queryList = [
        makeQuery(
          client
            .from('activity_logs')
            .select('*')
            .eq('user_id', userId)
            .gte('event_at', startIso)
            .lte('event_at', endIso)
            .order('event_at', { ascending: false })
            .limit(maxResults),
        ),
      ];
      if (uniqueIds.length > 0) {
        queryList.push(
          makeQuery(
            client
              .from('activity_logs')
              .select('*')
              .in('device_id', uniqueIds)
              .gte('event_at', startIso)
              .lte('event_at', endIso)
              .order('event_at', { ascending: false })
              .limit(maxResults),
          ),
        );
      }
      const results = await Promise.all(queryList);
      for (const { error } of results) { if (error) throw error; }

      const activitiesById = new Map();
      for (const { data } of results) {
        for (const row of data ?? []) {
          const activity = toSystemActivity(row);
          activitiesById.set(activity.id, activity);
        }
      }
      const allActivities = [...activitiesById.values()].sort(
        (a, b) => b.eventAt.getTime() - a.eventAt.getTime(),
      );
      const activities = allActivities.slice(0, maxResults);
      if (!disposed) onUpdate(activities, allActivities.length > maxResults);
    } catch (error) {
      if (!disposed) onError(error instanceof Error ? error : new Error('Unable to read system activity.'));
    }
  };

  void fetchActivities();

  const channel = client
    .channel(`activity_logs:${userId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_logs' }, () => void fetchActivities())
    .subscribe();

  return () => {
    disposed = true;
    void client.removeChannel(channel);
  };
}
