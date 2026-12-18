import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (req: Request) => {
  const user = await getUserFromRequest(req);
  if (!user) return errorResponse('Sign in required.', 401);

  const body = await req.json().catch(() => ({}));
  const { deviceId, reason, durationHours } = body;

  if (typeof deviceId !== 'string' || !deviceId)
    return errorResponse('deviceId is required.', 400);
  if (typeof reason !== 'string' || reason.trim().length < 5)
    return errorResponse('Reason must be at least 5 characters.', 400);

  const admin = createAdminClient();
  const now = new Date().toISOString();

  // Verify device exists and is active
  const { data: device } = await admin
    .from('electrical_devices').select('id, name, status').eq('id', deviceId).maybeSingle();
  if (!device) return errorResponse('Device not found.', 404);
  if (device.status !== 'active') return errorResponse('Device is not available for requests.', 422);

  // Prevent duplicate pending requests
  const { data: existing } = await admin
    .from('access_requests')
    .select('id')
    .eq('user_id', user.id)
    .eq('device_id', deviceId)
    .eq('status', 'pending')
    .maybeSingle();
  if (existing) return errorResponse('You already have a pending request for this device.', 409);

  // Check if user already has an active permission
  const { data: existingPerm } = await admin
    .from('device_permissions')
    .select('id, expires_at')
    .eq('user_id', user.id)
    .eq('device_id', deviceId)
    .eq('status', 'active')
    .maybeSingle();
  if (existingPerm) {
    const notExpired = !existingPerm.expires_at || new Date(existingPerm.expires_at) > new Date();
    if (notExpired) return errorResponse('You already have active permission for this device.', 409);
  }

  const { data: request, error: insertError } = await admin
    .from('access_requests')
    .insert({
      user_id: user.id,
      device_id: deviceId,
      reason: reason.trim(),
      requested_duration_hours: typeof durationHours === 'number' ? durationHours : null,
      status: 'pending',
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single();
  if (insertError) return errorResponse(insertError.message, 500);

  // Notify all admins
  const { data: admins } = await admin
    .from('users').select('uid').eq('role', 'ADMIN').eq('status', 'APPROVED');
  if (admins && admins.length > 0) {
    await admin.from('in_app_notifications').insert(
      admins.map((a: { uid: string }) => ({
        user_id:      a.uid,
        title:        'New Access Request',
        body:         `A user has requested access to ${device.name}.`,
        type:         'new_request_admin',
        reference_id: request.id,
        created_at:   now,
      }))
    );
  }

  return jsonResponse({ requestId: request.id, status: 'pending' });
});
