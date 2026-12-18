import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (request: Request) => {
  const user = await getUserFromRequest(request);
  if (!user) return errorResponse('Sign in is required.', 401);

  const body = await request.json().catch(() => ({}));
  const activityType = body.activityType;
  const descriptions: Record<string, string> = {
    sign_in: 'User signed in',
    sign_out: 'User signed out',
    password_changed: 'Account password changed',
  };
  if (typeof activityType !== 'string' || !descriptions[activityType]) {
    return errorResponse('A supported account activity is required.', 400);
  }

  const admin = createAdminClient();
  const now = new Date().toISOString();
  await admin.from('activity_logs').insert({
    user_id: user.id,
    device_id: null,
    activity_type: activityType,
    description: descriptions[activityType],
    result: 'succeeded',
    sensor_snapshot: null,
    measurement_at: null,
    event_at: now,
    created_at: now,
  });

  return jsonResponse({ recorded: true });
});
