import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (request: Request) => {
  const user = await getUserFromRequest(request);
  if (!user) return errorResponse('Sign in is required.', 401);

  const body = await request.json().catch(() => ({}));
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
  const phoneNumber = typeof body.phoneNumber === 'string' ? body.phoneNumber.trim().slice(0, 40) : '';

  const admin = createAdminClient();

  // Get auth user details
  const { data: authUser, error: authError } = await admin.auth.admin.getUserById(user.id);
  if (authError || !authUser.user?.email) {
    return errorResponse('An email address is required.', 422);
  }
  const email = authUser.user.email;
  const displayName = authUser.user.user_metadata?.full_name as string | undefined;
  const phoneFromAuth = authUser.user.user_metadata?.phone_number as string | undefined;

  const { data: existing } = await admin
    .from('users')
    .select('*')
    .eq('uid', user.id)
    .maybeSingle();

  const now = new Date().toISOString();

  if (existing) {
    const preserveAccess =
      ['ADMIN', 'AUTHORIZED_USER', 'PENDING_USER'].includes(existing.role) &&
      ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(existing.status);
    const preserveApproval = preserveAccess && existing.status === 'APPROVED';

    await admin.from('users').update({
      uid: user.id,
      full_name: existing.full_name || fullName || displayName || 'SmartPACS user',
      email: existing.email || email,
      phone_number: existing.phone_number || phoneNumber || phoneFromAuth || '',
      role: preserveAccess ? existing.role : 'PENDING_USER',
      status: preserveAccess ? existing.status : 'PENDING',
      approved_at: preserveApproval ? existing.approved_at : null,
      approved_by: preserveApproval ? existing.approved_by : null,
      updated_at: now,
    }).eq('uid', user.id);
  } else {
    await admin.from('users').insert({
      uid: user.id,
      full_name: fullName || displayName || 'SmartPACS user',
      email,
      phone_number: phoneNumber || phoneFromAuth || '',
      role: 'PENDING_USER',
      status: 'PENDING',
      created_at: now,
      updated_at: now,
    });
    await admin.from('activity_logs').insert({
      user_id: user.id,
      device_id: null,
      activity_type: 'account_registered',
      description: 'Account registered and is awaiting access review',
      result: 'pending',
      sensor_snapshot: null,
      measurement_at: null,
      event_at: now,
      created_at: now,
    });
  }

  const { data: profile } = await admin
    .from('users')
    .select('role, status')
    .eq('uid', user.id)
    .maybeSingle();

  return jsonResponse({ role: profile?.role ?? null, status: profile?.status ?? null });
});
