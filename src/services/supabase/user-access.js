import { supabase } from './client';
import { observeManageableUsers } from './user-profiles';

export function observeAdminUsers(onUsers, onError) {
  return observeManageableUsers(onUsers, onError);
}

export async function reviewUserAccess(uid, action, role) {
  if (!supabase) throw new Error('Supabase is not configured.');

  if (action !== 'approve' && action !== 'reject' && action !== 'suspend') {
    throw new Error('A valid access decision is required.');
  }
  if (action === 'approve' && role !== 'AUTHORIZED_USER' && role !== 'ADMIN') {
    throw new Error('Choose an approved user role.');
  }

  const nextStatus =
    action === 'approve' ? 'APPROVED' :
    action === 'reject'  ? 'REJECTED' :
    'SUSPENDED';

  const nextRole =
    action === 'approve'
      ? (role === 'ADMIN' ? 'ADMIN' : 'AUTHORIZED_USER')
      : 'PENDING_USER';

  const now = new Date().toISOString();

  const updateData = {
    status: nextStatus,
    role: nextRole,
    updated_at: now,
    approved_at:  action === 'approve' ? now : null,
    rejected_at:  action === 'reject'  ? now : null,
    suspended_at: action === 'suspend' ? now : null,
  };

  const { error } = await supabase
    .from('users')
    .update(updateData)
    .eq('uid', uid);

  if (error) throw new Error(error.message ?? 'Access review failed.');

  // Log the activity
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    await supabase.from('activity_logs').insert({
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
  }
}
