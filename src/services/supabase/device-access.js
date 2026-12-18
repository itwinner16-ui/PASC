/**
 * device-access.js
 *
 * Client-side service for the Device Access Request and Approval system.
 * All writes that change permissions or approvals go through Edge Functions.
 * Reads use direct Supabase queries protected by RLS.
 */
import { supabase } from './client';

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

function logError(context, err) {
  console.error(`[device-access] ${context}:`, {
    message: err?.message,
    code:    err?.code,
    details: err?.details,
    status:  err?.status,
  });
}

// ── ELECTRICAL DEVICES ───────────────────────────────────────

/**
 * Fetch all active public electrical devices.
 * Returns devices enriched with the current user's permission status.
 */
export async function fetchElectricalDevices() {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in required.');

  const [devicesResult, permissionsResult] = await Promise.all([
    client
      .from('electrical_devices')
      .select('*')
      .eq('status', 'active')
      .order('name'),
    client
      .from('device_permissions')
      .select('device_id, status, expires_at')
      .eq('user_id', user.id)
      .eq('status', 'active'),
  ]);

  if (devicesResult.error) {
    logError('fetchElectricalDevices devices', devicesResult.error);
    throw new Error(devicesResult.error.message);
  }

  const permissionMap = new Map(
    (permissionsResult.data ?? []).map((p) => [p.device_id, p]),
  );

  return (devicesResult.data ?? []).map((d) => {
    const perm = permissionMap.get(d.id);
    const isExpired = perm?.expires_at ? new Date(perm.expires_at) < new Date() : false;
    return {
      id:           d.id,
      name:         d.name,
      deviceType:   d.device_type,
      location:     d.location,
      hardwareId:   d.hardware_id,
      description:  d.description,
      status:       d.status,
      isPublic:     d.is_public,
      hasPermission: Boolean(perm && !isExpired),
      permission:   perm ?? null,
    };
  });
}

/**
 * Fetch a single electrical device by id.
 */
export async function fetchElectricalDevice(deviceId) {
  const client = requireClient();
  const { data, error } = await client
    .from('electrical_devices')
    .select('*')
    .eq('id', deviceId)
    .maybeSingle();
  if (error) { logError('fetchElectricalDevice', error); throw new Error(error.message); }
  if (!data) return null;
  return {
    id:          data.id,
    name:        data.name,
    deviceType:  data.device_type,
    location:    data.location,
    hardwareId:  data.hardware_id,
    description: data.description,
    status:      data.status,
    isPublic:    data.is_public,
  };
}

// ── ACCESS REQUESTS ──────────────────────────────────────────

/**
 * Submit a new access request.
 * Calls the submit-access-request Edge Function to prevent duplicates server-side.
 */
export async function submitAccessRequest(deviceId, reason, durationHours) {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('submit-access-request', {
    body: { deviceId, reason, durationHours: durationHours ?? null },
  });
  if (error) { logError('submitAccessRequest', error); throw new Error(error.message); }
  return data;
}

/**
 * Fetch the current user's access requests.
 */
export async function fetchMyAccessRequests() {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in required.');

  const { data, error } = await client
    .from('access_requests')
    .select(`
      id, status, reason, requested_duration_hours,
      created_at, reviewed_at, review_note,
      electrical_devices ( id, name, device_type, location )
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) { logError('fetchMyAccessRequests', error); throw new Error(error.message); }
  return (data ?? []).map(mapRequest);
}

/**
 * Cancel a pending request.
 */
export async function cancelAccessRequest(requestId) {
  const client = requireClient();
  const { error } = await client
    .from('access_requests')
    .update({ status: 'cancelled' })
    .eq('id', requestId);
  if (error) { logError('cancelAccessRequest', error); throw new Error(error.message); }
}

// ── DEVICE PERMISSIONS ───────────────────────────────────────

/**
 * Fetch the current user's active approved devices.
 */
export async function fetchMyApprovedDevices() {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in required.');

  const { data, error } = await client
    .from('device_permissions')
    .select(`
      id, status, granted_at, expires_at,
      electrical_devices ( id, name, device_type, location, hardware_id, status )
    `)
    .eq('user_id', user.id)
    .eq('status', 'active')
    .order('granted_at', { ascending: false });

  if (error) { logError('fetchMyApprovedDevices', error); throw new Error(error.message); }
  return (data ?? []).map((row) => ({
    permissionId: row.id,
    grantedAt:    row.granted_at ? new Date(row.granted_at) : null,
    expiresAt:    row.expires_at ? new Date(row.expires_at) : null,
    isExpired:    row.expires_at ? new Date(row.expires_at) < new Date() : false,
    device:       row.electrical_devices,
  }));
}

/**
 * Check if the current user has an active non-expired permission for a device.
 */
export async function checkDevicePermission(deviceId) {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return false;

  const { data, error } = await client
    .from('device_permissions')
    .select('id, expires_at, status')
    .eq('user_id', user.id)
    .eq('device_id', deviceId)
    .eq('status', 'active')
    .maybeSingle();

  if (error || !data) return false;
  if (data.expires_at && new Date(data.expires_at) < new Date()) return false;
  return true;
}

// ── DEVICE USAGE LOGS ────────────────────────────────────────

/**
 * Fetch the current user's device usage history.
 */
export async function fetchMyUsageLogs(limit = 50) {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) throw new Error('Sign in required.');

  const { data, error } = await client
    .from('device_usage_logs')
    .select(`
      id, operation, result, denial_reason, event_at,
      electrical_devices ( name, device_type, location )
    `)
    .eq('user_id', user.id)
    .order('event_at', { ascending: false })
    .limit(limit);

  if (error) { logError('fetchMyUsageLogs', error); throw new Error(error.message); }
  return (data ?? []).map((row) => ({
    id:          row.id,
    operation:   row.operation,
    result:      row.result,
    denialReason: row.denial_reason,
    eventAt:     row.event_at ? new Date(row.event_at) : null,
    device:      row.electrical_devices,
  }));
}

// ── ADMIN FUNCTIONS ──────────────────────────────────────────

/**
 * Admin: fetch all pending access requests with user info.
 */
export async function fetchAdminAccessRequests(statusFilter) {
  const client = requireClient();
  let query = client
    .from('access_requests')
    .select(`
      id, status, reason, requested_duration_hours,
      created_at, reviewed_at, review_note,
      users!access_requests_user_id_fkey ( uid, full_name, email, phone_number ),
      electrical_devices ( id, name, device_type, location )
    `)
    .order('created_at', { ascending: false });

  if (statusFilter) query = query.eq('status', statusFilter);

  const { data, error } = await query;
  if (error) { logError('fetchAdminAccessRequests', error); throw new Error(error.message); }
  return (data ?? []).map(mapAdminRequest);
}

/**
 * Admin: approve a request via Edge Function.
 */
export async function approveAccessRequest(requestId, expiresAt, note) {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('review-access-request', {
    body: { requestId, action: 'approve', expiresAt: expiresAt ?? null, note: note ?? '' },
  });
  if (error) { logError('approveAccessRequest', error); throw new Error(error.message); }
  return data;
}

/**
 * Admin: reject a request via Edge Function.
 */
export async function rejectAccessRequest(requestId, note) {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('review-access-request', {
    body: { requestId, action: 'reject', note: note ?? '' },
  });
  if (error) { logError('rejectAccessRequest', error); throw new Error(error.message); }
  return data;
}

/**
 * Admin: revoke an existing permission via Edge Function.
 */
export async function revokeDevicePermission(permissionId, reason) {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('revoke-device-permission', {
    body: { permissionId, reason: reason ?? '' },
  });
  if (error) { logError('revokeDevicePermission', error); throw new Error(error.message); }
  return data;
}

/**
 * Admin: fetch all devices with management detail.
 */
export async function fetchAdminDevices() {
  const client = requireClient();
  const { data, error } = await client
    .from('electrical_devices')
    .select('*')
    .order('name');
  if (error) { logError('fetchAdminDevices', error); throw new Error(error.message); }
  return data ?? [];
}

/**
 * Admin: create a new device.
 */
export async function createElectricalDevice(device) {
  const client = requireClient();
  const { data, error } = await client
    .from('electrical_devices')
    .insert({
      name:        device.name,
      device_type: device.deviceType ?? 'general',
      location:    device.location ?? '',
      hardware_id: device.hardwareId ?? null,
      description: device.description ?? '',
      is_public:   device.isPublic ?? true,
    })
    .select('id')
    .single();
  if (error) { logError('createElectricalDevice', error); throw new Error(error.message); }
  return data;
}

/**
 * Admin: update a device.
 */
export async function updateElectricalDevice(deviceId, updates) {
  const client = requireClient();
  const { error } = await client
    .from('electrical_devices')
    .update({
      name:        updates.name,
      device_type: updates.deviceType,
      location:    updates.location,
      hardware_id: updates.hardwareId,
      description: updates.description,
      status:      updates.status,
      is_public:   updates.isPublic,
    })
    .eq('id', deviceId);
  if (error) { logError('updateElectricalDevice', error); throw new Error(error.message); }
}

// ── POWER OPERATION ──────────────────────────────────────────

/**
 * Verify PIN and issue a one-time power operation token.
 * Calls verify-power-operation Edge Function.
 * Returns { token, expiresAt } on success.
 */
export async function verifyPowerOperation(deviceId, operation, pin) {
  const client = requireClient();
  const { data, error } = await client.functions.invoke('verify-power-operation', {
    body: { deviceId, operation, pin },
  });
  if (error) { logError('verifyPowerOperation', error); throw new Error(error.message); }
  return data; // { token, expiresAt, commandId }
}

// ── NOTIFICATIONS ────────────────────────────────────────────

/**
 * Fetch current user's unread notifications.
 */
export async function fetchMyNotifications(limit = 20) {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return [];

  const { data, error } = await client
    .from('in_app_notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) { logError('fetchMyNotifications', error); return []; }
  return data ?? [];
}

/**
 * Mark a notification as read.
 */
export async function markNotificationRead(notificationId) {
  const client = requireClient();
  await client
    .from('in_app_notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
}

// ── INTERNAL HELPERS ─────────────────────────────────────────

function mapRequest(row) {
  return {
    id:               row.id,
    status:           row.status,
    reason:           row.reason,
    durationHours:    row.requested_duration_hours,
    createdAt:        row.created_at ? new Date(row.created_at) : null,
    reviewedAt:       row.reviewed_at ? new Date(row.reviewed_at) : null,
    reviewNote:       row.review_note,
    device:           row.electrical_devices,
  };
}

function mapAdminRequest(row) {
  return {
    ...mapRequest(row),
    user: row.users,
  };
}
