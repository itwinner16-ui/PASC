import { supabase } from './client';

export async function acknowledgeDeviceAlert(alertId) {
  if (!supabase) throw new Error('Supabase is not configured.');

  const now = new Date().toISOString();

  const { error } = await supabase
    .from('alerts')
    .update({
      status: 'acknowledged',
      acknowledged_at: now,
    })
    .eq('id', alertId)
    .eq('status', 'open');

  if (error) throw new Error(error.message ?? 'Alert acknowledgement failed.');

  // Log the activity
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: alert } = await supabase
      .from('alerts')
      .select('device_id, severity, reading_snapshot, event_at')
      .eq('id', alertId)
      .maybeSingle();

    await supabase.from('activity_logs').insert({
      user_id: user.id,
      device_id: alert?.device_id ?? null,
      activity_type: 'alert_acknowledged',
      description: `${alert?.severity === 'critical' ? 'Critical' : 'Warning'} risk alert acknowledged`,
      result: 'acknowledged',
      sensor_snapshot: alert?.reading_snapshot ?? null,
      measurement_at: alert?.event_at ?? null,
      event_at: now,
      created_at: now,
    });
  }
}
