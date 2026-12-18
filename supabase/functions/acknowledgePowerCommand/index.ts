import { createAdminClient, getUserFromRequest, jsonResponse, errorResponse } from '../_shared/supabase-admin.ts';

Deno.serve(async (request: Request) => {
  const user = await getUserFromRequest(request);
  if (!user) return errorResponse('Device authentication is required.', 401);

  const deviceId = user.app_metadata?.deviceId as string | undefined;
  const body = await request.json().catch(() => ({}));
  const { commandId, executed, responseMessage } = body;
  if (
    typeof deviceId !== 'string' ||
    typeof commandId !== 'string' ||
    typeof executed !== 'boolean' ||
    (responseMessage !== undefined && typeof responseMessage !== 'string')
  ) {
    return errorResponse('Invalid device command response.', 400);
  }

  const admin = createAdminClient();
  const { data: command } = await admin
    .from('device_commands')
    .select('*')
    .eq('id', commandId)
    .maybeSingle();

  if (!command || command.device_id !== deviceId) {
    return errorResponse('Command not found for this device.', 404);
  }
  if (command.command_status !== 'requested') {
    return errorResponse('Command has already received a response.', 422);
  }

  const result = executed ? 'succeeded' : 'failed';
  const response = typeof responseMessage === 'string' ? responseMessage.slice(0, 500) : null;
  const now = new Date().toISOString();

  await admin.from('device_commands').update({
    command_status: result,
    executed_at: now,
    response_message: response,
  }).eq('id', commandId);

  await admin.from('activity_logs').insert({
    user_id: command.user_id ?? null,
    device_id: deviceId,
    activity_type: `power_command_${result}`,
    description: response ?? `Controller reported power command ${result}`,
    result,
    sensor_snapshot: null,
    measurement_at: null,
    event_at: now,
    created_at: now,
  });

  return jsonResponse({ commandStatus: executed ? 'succeeded' : 'failed' });
});
