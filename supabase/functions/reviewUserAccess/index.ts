import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (request: Request) => {
  const adminUser = await getUserFromRequest(request);
  if (!adminUser) return errorResponse('Sign in is required.', 401);

  const admin = createAdminClient();
  const { data: adminProfile } = await admin
    .from('users')
    .select('role, status')
    .eq('uid', adminUser.id)
    .maybeSingle();
  if (
    adminUser.app_metadata?.role !== 'ADMIN' ||
    !adminProfile ||
    adminProfile.role !== 'ADMIN' ||
    adminProfile.status !== 'APPROVED'
  ) {
    return errorResponse('Administrator access is required.', 403);
  }

  const body = await request.json().catch(() => ({}));
  const { uid, action, role } = body;
  if (typeof uid !== 'string' || !uid || uid === adminUser.id) {
    return errorResponse('A valid user and access decision are required.', 400);
  }
  if (action !== 'approve' && action !== 'reject' && action !== 'suspend') {
    return errorResponse('A valid user and access decision are required.', 400);
  }
  if (action === 'approve' && role !== 'AUTHORIZED_USER' && role !== 'ADMIN') {
    return errorResponse('Choose an approved user role.', 400);
  }

  const { data: target } = await admin.from('users').select('*').eq('uid', uid).maybeSingle();
  if (!target) return errorResponse('The user profile was not found.', 404);

  const nextStatus = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'SUSPENDED';
  const nextRole = action === 'approve' ? (role === 'ADMIN' ? 'ADMIN' : 'AUTHORIZED_USER') : 'PENDING_USER';
  const grantAdmin = action === 'approve' && nextRole === 'ADMIN';
  const now = new Date().toISOString();

  // Set custom claims via admin API
  const { data: authUserData } = await admin.auth.admin.getUserById(uid);
  const existingClaims = authUserData.user?.app_metadata ?? {};
  await admin.auth.admin.updateUserById(uid, {
    app_metadata: { ...existingClaims, role: nextRole, admin: grantAdmin },
  });

  const updateData: Record<string, unknown> = {
    status: nextStatus,
    role: nextRole,
    updated_at: now,
    approved_at: action === 'approve' ? now : null,
    approved_by: action === 'approve' ? adminUser.id : null,
    rejected_at: action === 'reject' ? now : null,
    rejected_by: action === 'reject' ? adminUser.id : null,
    suspended_at: action === 'suspend' ? now : null,
    suspended_by: action === 'suspend' ? adminUser.id : null,
  };
  await admin.from('users').update(updateData).eq('uid', uid);

  await admin.from('activity_logs').insert({
    user_id: uid,
    device_id: null,
    activity_type: `access_${action}`,
    description:
      action === 'approve'
        ? `Account approved as ${nextRole.replace('_', ' ').toLowerCase()}`
        : action === 'reject'
        ? 'Account access rejected'
        : 'Account access suspended',
    result: nextStatus.toLowerCase(),
    sensor_snapshot: null,
    measurement_at: null,
    event_at: now,
    created_at: now,
  });

  return jsonResponse({ uid, role: nextRole, status: nextStatus });
});
