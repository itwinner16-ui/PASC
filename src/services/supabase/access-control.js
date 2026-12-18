/**
 * access-control.js
 *
 * Handles PIN and fingerprint-based access grants for electricity devices.
 * Writes to two tables:
 *   - device_access_grants  : active grants (who has PIN/fingerprint access to which device)
 *   - device_access_logs    : immutable audit trail of every grant/revoke/use event
 *
 * All functions follow the same pattern as the other .js service files:
 *   - requireClient() guard
 *   - explicit error logging with { message, code, details }
 *   - never swallow errors silently (except non-critical logging)
 */

import { supabase } from './client';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Add the project values to .env.');
  }
  return supabase;
}

// ---------------------------------------------------------------------------
// GRANT ACCESS
// Creates or refreshes a PIN/fingerprint grant for a user on a device.
// method: 'pin' | 'fingerprint' | 'both'
// ---------------------------------------------------------------------------
export async function grantDeviceAccess(deviceId, method, grantedByUserId) {
  const client = requireClient();

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('You must be signed in to grant access.');

  const now = new Date().toISOString();

  // Upsert the grant row (one row per user+device combination)
  const { data: grant, error: grantError } = await client
    .from('device_access_grants')
    .upsert(
      {
        user_id:         user.id,
        device_id:       deviceId,
        method,
        granted_by:      grantedByUserId ?? user.id,
        granted_at:      now,
        is_active:       true,
        updated_at:      now,
      },
      { onConflict: 'user_id,device_id' },
    )
    .select('id')
    .single();

  if (grantError) {
    console.error('[grantDeviceAccess] error:', {
      message: grantError.message, code: grantError.code, details: grantError.details,
    });
    throw new Error(grantError.message);
  }

  // Log the event
  await logAccessEvent({
    grantId:    grant.id,
    deviceId,
    userId:     user.id,
    eventType:  'granted',
    method,
    success:    true,
    notes:      `Access granted via ${method}`,
  });

  return grant;
}

// ---------------------------------------------------------------------------
// REVOKE ACCESS
// Marks the grant as inactive and logs the revocation.
// ---------------------------------------------------------------------------
export async function revokeDeviceAccess(deviceId) {
  const client = requireClient();

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('You must be signed in to revoke access.');

  const now = new Date().toISOString();

  const { data: grant, error: fetchError } = await client
    .from('device_access_grants')
    .select('id, method')
    .eq('user_id',  user.id)
    .eq('device_id', deviceId)
    .eq('is_active', true)
    .maybeSingle();

  if (fetchError) {
    console.error('[revokeDeviceAccess] fetch error:', {
      message: fetchError.message, code: fetchError.code, details: fetchError.details,
    });
    throw new Error(fetchError.message);
  }

  if (!grant) {
    // No active grant — nothing to revoke
    return;
  }

  const { error: revokeError } = await client
    .from('device_access_grants')
    .update({ is_active: false, updated_at: now })
    .eq('id', grant.id);

  if (revokeError) {
    console.error('[revokeDeviceAccess] update error:', {
      message: revokeError.message, code: revokeError.code, details: revokeError.details,
    });
    throw new Error(revokeError.message);
  }

  await logAccessEvent({
    grantId:   grant.id,
    deviceId,
    userId:    user.id,
    eventType: 'revoked',
    method:    grant.method,
    success:   true,
    notes:     'Access revoked by user',
  });
}

// ---------------------------------------------------------------------------
// VERIFY ACCESS (use this when the user presents their PIN or fingerprint)
// Records the attempt and returns true/false.
// ---------------------------------------------------------------------------
export async function verifyDeviceAccess(deviceId, method, success, notes) {
  const client = requireClient();

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('You must be signed in to verify access.');

  // Check for an active grant
  const { data: grant, error: fetchError } = await client
    .from('device_access_grants')
    .select('id, method, is_active')
    .eq('user_id',   user.id)
    .eq('device_id', deviceId)
    .eq('is_active', true)
    .maybeSingle();

  if (fetchError) {
    console.error('[verifyDeviceAccess] fetch error:', {
      message: fetchError.message, code: fetchError.code, details: fetchError.details,
    });
    throw new Error(fetchError.message);
  }

  const hasGrant = Boolean(grant);

  // Always log the attempt whether it succeeded or not
  await logAccessEvent({
    grantId:   grant?.id ?? null,
    deviceId,
    userId:    user.id,
    eventType: success ? 'access_granted' : 'access_denied',
    method,
    success:   hasGrant && success,
    notes:     notes ?? (hasGrant ? `${method} verification` : 'No active grant found'),
  });

  return hasGrant && success;
}

// ---------------------------------------------------------------------------
// GET USER GRANTS
// Returns all active grants for the current user.
// ---------------------------------------------------------------------------
export async function getUserDeviceGrants() {
  const client = requireClient();

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('You must be signed in.');

  const { data, error } = await client
    .from('device_access_grants')
    .select(`
      id,
      device_id,
      method,
      granted_at,
      is_active,
      devices ( name )
    `)
    .eq('user_id',  user.id)
    .eq('is_active', true)
    .order('granted_at', { ascending: false });

  if (error) {
    console.error('[getUserDeviceGrants] error:', {
      message: error.message, code: error.code, details: error.details,
    });
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id:          row.id,
    deviceId:    row.device_id,
    deviceName:  row.devices?.name ?? `Device ${row.device_id}`,
    method:      row.method,
    grantedAt:   row.granted_at ? new Date(row.granted_at) : null,
    isActive:    row.is_active,
  }));
}

// ---------------------------------------------------------------------------
// GET ACCESS LOGS
// Returns the last 100 access events for the current user.
// ---------------------------------------------------------------------------
export async function getUserAccessLogs(limit = 100) {
  const client = requireClient();

  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError || !user) throw new Error('You must be signed in.');

  const { data, error } = await client
    .from('device_access_logs')
    .select(`
      id,
      device_id,
      event_type,
      method,
      success,
      notes,
      event_at,
      devices ( name )
    `)
    .eq('user_id', user.id)
    .order('event_at', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('[getUserAccessLogs] error:', {
      message: error.message, code: error.code, details: error.details,
    });
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id:          row.id,
    deviceId:    row.device_id,
    deviceName:  row.devices?.name ?? `Device ${row.device_id}`,
    eventType:   row.event_type,
    method:      row.method,
    success:     row.success,
    notes:       row.notes,
    eventAt:     row.event_at ? new Date(row.event_at) : null,
  }));
}

// ---------------------------------------------------------------------------
// INTERNAL: logAccessEvent
// Always non-throwing — log failures must never block the auth flow.
// ---------------------------------------------------------------------------
async function logAccessEvent({ grantId, deviceId, userId, eventType, method, success, notes }) {
  try {
    const client = requireClient();
    const now = new Date().toISOString();
    await client.from('device_access_logs').insert({
      grant_id:   grantId ?? null,
      device_id:  deviceId,
      user_id:    userId,
      event_type: eventType,
      method,
      success,
      notes:      notes ?? null,
      event_at:   now,
      created_at: now,
    });
  } catch (err) {
    console.warn('[logAccessEvent] non-critical error:', err);
  }
}
