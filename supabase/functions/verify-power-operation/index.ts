import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

// Allowed operations
const ALLOWED_OPS = ['POWER_ON', 'POWER_OFF', 'GET_STATUS'];

// PIN attempt tracking (in-memory per instance, not shared across replicas)
// For production use a Supabase table for distributed rate limiting.
const failedAttempts = new Map<string, { count: number; lockedUntil: number }>();
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS   = 5 * 60 * 1000; // 5 minutes

Deno.serve(async (req: Request) => {
  const user = await getUserFromRequest(req);
  if (!user) return errorResponse('Sign in required.', 401);

  const body = await req.json().catch(() => ({}));
  const { deviceId, operation, pin } = body;

  if (!deviceId || typeof deviceId !== 'string')
    return errorResponse('deviceId is required.', 400);
  if (!ALLOWED_OPS.includes(operation))
    return errorResponse('Invalid operation. Must be POWER_ON, POWER_OFF or GET_STATUS.', 400);
  if (operation !== 'GET_STATUS' && (typeof pin !== 'string' || pin.trim().length < 4))
    return errorResponse('PIN is required for power operations.', 400);

  // Rate limiting
  const attemptKey = `${user.id}:${deviceId}`;
  const attempts = failedAttempts.get(attemptKey);
  if (attempts && attempts.lockedUntil > Date.now())
    return errorResponse('Too many failed PIN attempts. Try again in 5 minutes.', 429);

  const admin = createAdminClient();
  const now = new Date();

  // 1. Check active non-expired permission
  const { data: perm } = await admin
    .from('device_permissions')
    .select('id, expires_at, status')
    .eq('user_id', user.id)
    .eq('device_id', deviceId)
    .eq('status', 'active')
    .maybeSingle();

  if (!perm) {
    await logUsage(admin, user.id, deviceId, null, operation, 'denied', 'No active permission');
    return errorResponse('No active permission for this device.', 403);
  }

  if (perm.expires_at && new Date(perm.expires_at) < now) {
    // Auto-expire it
    await admin.from('device_permissions')
      .update({ status: 'expired', updated_at: now.toISOString() })
      .eq('id', perm.id);
    await logUsage(admin, user.id, deviceId, perm.id, operation, 'expired', 'Permission expired');
    return errorResponse('Your permission has expired.', 403);
  }

  // 2. Verify PIN for power operations (GET_STATUS skips PIN)
  if (operation !== 'GET_STATUS') {
    const { data: userData } = await admin.auth.admin.getUserById(user.id);
    const storedPin = userData.user?.user_metadata?.pacs_pin;

    // If no PIN is stored, refuse (admin must set one)
    if (!storedPin) {
      await logUsage(admin, user.id, deviceId, perm.id, operation, 'denied', 'No PIN configured');
      return errorResponse('No PIN configured. Contact administrator.', 403);
    }

    if (pin.trim() !== storedPin) {
      // Track failed attempts
      const current = failedAttempts.get(attemptKey) ?? { count: 0, lockedUntil: 0 };
      current.count += 1;
      if (current.count >= MAX_ATTEMPTS) {
        current.lockedUntil = Date.now() + LOCKOUT_MS;
        current.count = 0;
      }
      failedAttempts.set(attemptKey, current);
      await logUsage(admin, user.id, deviceId, perm.id, operation, 'denied', 'Incorrect PIN');
      return errorResponse('Incorrect PIN.', 403);
    }

    // Clear failed attempts on success
    failedAttempts.delete(attemptKey);
  }

  // 3. Issue a short-lived one-time command token (30 seconds)
  const token = crypto.randomUUID();
  const tokenExpiresAt = new Date(now.getTime() + 30_000).toISOString();

  const { data: logRow } = await admin.from('device_usage_logs').insert({
    user_id:          user.id,
    device_id:        deviceId,
    permission_id:    perm.id,
    operation,
    result:           'authorized',
    command_token:    token,
    token_expires_at: tokenExpiresAt,
    event_at:         now.toISOString(),
    created_at:       now.toISOString(),
  }).select('id').single();

  return jsonResponse({
    authorized: true,
    token,
    tokenExpiresAt,
    commandId: logRow?.id ?? null,
    operation,
    deviceId,
  });
});

async function logUsage(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  deviceId: string,
  permissionId: string | null,
  operation: string,
  result: string,
  denialReason: string | null,
) {
  const now = new Date().toISOString();
  await admin.from('device_usage_logs').insert({
    user_id: userId, device_id: deviceId, permission_id: permissionId,
    operation, result, denial_reason: denialReason,
    event_at: now, created_at: now,
  }).then(() => {});
}
