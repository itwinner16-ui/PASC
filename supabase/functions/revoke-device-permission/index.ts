import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (req: Request) => {
  const adminUser = await getUserFromRequest(req);
  if (!adminUser) return errorResponse('Sign in required.', 401);

  const admin = createAdminClient();
  const { data: adminProfile } = await admin
    .from('users').select('role, status').eq('uid', adminUser.id).maybeSingle();
  if (!adminProfile || adminProfile.role !== 'ADMIN' || adminProfile.status !== 'APPROVED')
    return errorResponse('Administrator access required.', 403);

  const body = await req.json().catch(() => ({}));
  const { permissionId, reason } = body;
  if (typeof permissionId !== 'string') return errorResponse('permissionId required.', 400);

  const { data: perm } = await admin
    .from('device_permissions').select('*').eq('id', permissionId).maybeSingle();
  if (!perm) return errorResponse('Permission not found.', 404);
  if (perm.status !== 'active') return errorResponse('Permission is not active.', 409);

  const now = new Date().toISOString();
  await admin.from('device_permissions').update({
    status: 'revoked', revoked_by: adminUser.id, revoked_at: now,
    revoke_reason: reason ?? '', updated_at: now,
  }).eq('id', permissionId);

  await admin.from('access_approval_logs').insert({
    permission_id: permissionId, admin_id: adminUser.id,
    user_id: perm.user_id, device_id: perm.device_id,
    action: 'revoked', note: reason ?? '', event_at: now,
  });

  await admin.from('in_app_notifications').insert({
    user_id: perm.user_id, title: 'Device Access Revoked',
    body: `Your access permission has been revoked. ${reason ?? ''}`.trim(),
    type: 'permission_revoked', reference_id: permissionId, created_at: now,
  });

  return jsonResponse({ status: 'revoked' });
});
