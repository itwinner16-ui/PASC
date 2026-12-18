import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (request: Request) => {
  const user = await getUserFromRequest(request);
  if (!user) return errorResponse('Sign in is required.', 401);

  const body = await request.json().catch(() => ({}));
  const alertId = body.alertId;
  if (typeof alertId !== 'string' || !alertId || alertId.includes('/')) {
    return errorResponse('A valid alert is required.', 400);
  }

  const admin = createAdminClient();
  const uid = user.id;

  const { data: profile } = await admin
    .from('users')
    .select('role, status')
    .eq('uid', uid)
    .maybeSingle();
  if (!profile || profile.status !== 'APPROVED' || !['ADMIN', 'AUTHORIZED_USER'].includes(profile.role)) {
    return errorResponse('This account is not active.', 403);
  }

  const { data: alert } = await admin
    .from('alerts')
    .select('*')
    .eq('id', alertId)
    .maybeSingle();
  if (!alert) return errorResponse('The alert was not found.', 404);

  const { data: device } = await admin
    .from('devices')
    .select('owner_id, authorized_user_ids')
    .eq('id', alert.device_id)
    .maybeSingle();

  const isAdmin = user.app_metadata?.role === 'ADMIN' || profile.role === 'ADMIN';
  const isAuthorized =
    isAdmin ||
    device?.owner_id === uid ||
    (Array.isArray(device?.authorized_user_ids) && device.authorized_user_ids.includes(uid));
  if (!device || !isAuthorized) return errorResponse('You are not authorized for this alert.', 403);
  if (alert.status === 'acknowledged') return jsonResponse({ alertId, status: 'acknowledged' });
  if (alert.status !== 'open') return errorResponse('This alert cannot be acknowledged.', 422);

  const now = new Date().toISOString();
  await admin.from('alerts').update({
    status: 'acknowledged',
    acknowledged_by: uid,
    acknowledged_at: now,
  }).eq('id', alertId);

  await admin.from('activity_logs').insert({
    user_id: uid,
    device_id: alert.device_id,
    activity_type: 'alert_acknowledged',
    description: `${alert.severity === 'critical' ? 'Critical' : 'Warning'} risk alert acknowledged`,
    result: 'acknowledged',
    sensor_snapshot: alert.reading_snapshot ?? null,
    measurement_at: alert.event_at ?? null,
    event_at: now,
    created_at: now,
  });

  return jsonResponse({ alertId, status: 'acknowledged' });
});
