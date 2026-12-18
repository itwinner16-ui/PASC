import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (request: Request) => {
  const user = await getUserFromRequest(request);
  if (!user) return errorResponse('Sign in is required.', 401);

  const body = await request.json().catch(() => ({}));
  const { deviceId, desiredState } = body;
  if (typeof deviceId !== 'string' || !deviceId || (desiredState !== 'on' && desiredState !== 'off')) {
    return errorResponse('A device and ON/OFF state are required.', 400);
  }

  const admin = createAdminClient();
  const uid = user.id;
  const [{ data: profile }, { data: device }] = await Promise.all([
    admin.from('users').select('role, status').eq('uid', uid).maybeSingle(),
    admin.from('devices').select('*').eq('id', deviceId).maybeSingle(),
  ]);
  if (!profile || profile.status !== 'APPROVED' || !['ADMIN', 'AUTHORIZED_USER'].includes(profile.role)) {
    return errorResponse('This account is not active.', 403);
  }
  if (!device) return errorResponse('The requested device was not found.', 404);

  const isAdmin = user.app_metadata?.role === 'ADMIN' && profile.role === 'ADMIN';
  const authorized =
    isAdmin ||
    device.owner_id === uid ||
    (Array.isArray(device.authorized_user_ids) && device.authorized_user_ids.includes(uid));
  if (!authorized) return errorResponse('You are not authorized for this device.', 403);

  const commandType = desiredState === 'on' ? 'power_on' : 'power_off';
  const now = new Date().toISOString();

  const { data: command, error: commandError } = await admin
    .from('device_commands')
    .insert({
      user_id: uid,
      device_id: deviceId,
      command_type: commandType,
      command_status: 'requested',
      requested_at: now,
      executed_at: null,
      response_message: null,
    })
    .select('id')
    .single();
  if (commandError) return errorResponse('Failed to create command.', 500);

  await admin.from('activity_logs').insert({
    user_id: uid,
    device_id: deviceId,
    activity_type: 'power_command_requested',
    description: `Power ${desiredState.toUpperCase()} requested`,
    result: 'requested',
    sensor_snapshot: null,
    measurement_at: null,
    event_at: now,
    created_at: now,
  });

  return jsonResponse({
    commandId: command.id,
    commandStatus: 'requested',
    message: 'Awaiting controller response. This request is not a successful execution.',
  });
});
