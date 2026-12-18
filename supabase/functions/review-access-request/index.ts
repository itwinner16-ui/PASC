import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (req: Request) => {
  const adminUser = await getUserFromRequest(req);
  if (!adminUser) return errorResponse('Sign in required.', 401);

  const admin = createAdminClient();

  // Verify admin role from DB (never trust frontend)
  const { data: adminProfile } = await admin
    .from('users').select('role, status').eq('uid', adminUser.id).maybeSingle();
  if (!adminProfile || adminProfile.role !== 'ADMIN' || adminProfile.status !== 'APPROVED')
    return errorResponse('Administrator access required.', 403);

  const body = await req.json().catch(() => ({}));
  const { requestId, action, expiresAt, note } = body;

  if (typeof requestId !== 'string') return errorResponse('requestId required.', 400);
  if (action !== 'approve' && action !== 'reject') return errorResponse('action must be approve or reject.', 400);

  const { data: request } = await admin
    .from('access_requests').select('*').eq('id', requestId).maybeSingle();
  if (!request) return errorResponse('Request not found.', 404);
  if (request.status !== 'pending') return errorResponse('Request is no longer pending.', 409);

  const now = new Date().toISOString();

  if (action === 'approve') {
    // Upsert permission
    const { data: perm, error: permError } = await admin
      .from('device_permissions')
      .upsert({
        user_id:    request.user_id,
        device_id:  request.device_id,
        request_id: requestId,
        granted_by: adminUser.id,
        granted_at: now,
        expires_at: expiresAt ?? null,
        status:     'active',
        updated_at: now,
      }, { onConflict: 'user_id,device_id' })
      .select('id').single();
    if (permError) return errorResponse(permError.message, 500);

    await admin.from('access_requests').update({
      status: 'approved', reviewed_by: adminUser.id, reviewed_at: now, review_note: note ?? '',
    }).eq('id', requestId);

    // Approval log
    await admin.from('access_approval_logs').insert({
      request_id: requestId, permission_id: perm.id,
      admin_id: adminUser.id, user_id: request.user_id,
      device_id: request.device_id, action: 'approved', note: note ?? '', event_at: now,
    });

    // Notify user
    await admin.from('in_app_notifications').insert({
      user_id: request.user_id, title: 'Access Request Approved',
      body: 'Your device access request has been approved.',
      type: 'request_approved', reference_id: requestId, created_at: now,
    });

    return jsonResponse({ status: 'approved', permissionId: perm.id });
  }

  // reject
  await admin.from('access_requests').update({
    status: 'rejected', reviewed_by: adminUser.id, reviewed_at: now, review_note: note ?? '',
  }).eq('id', requestId);

  await admin.from('access_approval_logs').insert({
    request_id: requestId,
    admin_id: adminUser.id, user_id: request.user_id,
    device_id: request.device_id, action: 'rejected', note: note ?? '', event_at: now,
  });

  await admin.from('in_app_notifications').insert({
    user_id: request.user_id, title: 'Access Request Rejected',
    body: `Your access request was not approved. ${note ?? ''}`.trim(),
    type: 'request_rejected', reference_id: requestId, created_at: now,
  });

  return jsonResponse({ status: 'rejected' });
});
