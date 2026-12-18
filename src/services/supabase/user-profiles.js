import { supabase } from './client';

const roles = ['ADMIN', 'AUTHORIZED_USER', 'PENDING_USER'];
const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured. Add the project values to .env.');
  return supabase;
}

function parseUserProfile(value) {
  if (typeof value !== 'object' || value === null) return null;
  const data = value;
  if (
    typeof data.uid !== 'string' ||
    typeof data.full_name !== 'string' ||
    typeof data.email !== 'string' ||
    typeof data.phone_number !== 'string' ||
    !roles.includes(data.role) ||
    !statuses.includes(data.status)
  ) {
    return null;
  }

  return {
    uid: data.uid,
    fullName: data.full_name,
    email: data.email,
    phoneNumber: data.phone_number,
    role: data.role,
    status: data.status,
    createdAt: data.created_at ? new Date(data.created_at) : null,
    approvedAt: data.approved_at ? new Date(data.approved_at) : null,
    approvedBy: typeof data.approved_by === 'string' ? data.approved_by : null,
  };
}

export async function fetchUserProfile(uid) {
  const client = requireClient();
  const { data, error } = await client
    .from('users')
    .select('*')
    .eq('uid', uid)
    .maybeSingle();

  if (error) {
    // Log every field so the real cause is always visible in the console
    console.error('[fetchUserProfile] Supabase error:', {
      message: error.message,
      code:    error.code,
      details: error.details,
      hint:    error.hint,
      status:  error.status,
    });
    throw error;
  }

  // No row found — caller decides what to do (create profile, show message, etc.)
  if (!data) return null;

  const profile = parseUserProfile(data);
  if (!profile) {
    // Row exists but is missing required fields — log what we got
    console.error('[fetchUserProfile] parseUserProfile returned null. Raw row:', data);
    throw new Error('The account profile is invalid. Contact a PACS administrator.');
  }

  return profile;
}

export function observeUserProfile(uid, onProfile, onError) {
  const client = requireClient();
  const channel = client
    .channel(`user-profile:${uid}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'users', filter: `uid=eq.${uid}` },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          onProfile(null);
          return;
        }
        const profile = parseUserProfile(payload.new);
        onProfile(profile);
      },
    )
    .subscribe();

  // Initial fetch — errors go to onError, NOT re-thrown into void
  fetchUserProfile(uid)
    .then(onProfile)
    .catch((err) => {
      console.error('[observeUserProfile] fetchUserProfile failed:', {
        message: err?.message,
        code:    err?.code,
        details: err?.details,
        hint:    err?.hint,
        status:  err?.status,
      });
      // Pass the original error — do NOT wrap it in a new Error() that
      // hides the real cause from the hook and from the developer.
      onError(err instanceof Error ? err : new Error(err?.message ?? 'Failed to load profile.'));
    });

  return () => { void client.removeChannel(channel); };
}

export function observeManageableUsers(onUsers, onError) {
  const client = requireClient();

  const fetchUsers = () => {
    client
      .from('users')
      .select('*')
      .in('status', ['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED'])
      .limit(100)
      .then(({ data, error }) => {
        if (error) { onError(error); return; }
        const profiles = [];
        for (const row of data ?? []) {
          const profile = parseUserProfile(row);
          if (!profile) {
            onError(new Error(`The profile for ${row.uid} is invalid.`));
            return;
          }
          profiles.push(profile);
        }
        profiles.sort((left, right) => {
          const leftTime = left.createdAt instanceof Date ? left.createdAt.getTime() : 0;
          const rightTime = right.createdAt instanceof Date ? right.createdAt.getTime() : 0;
          return rightTime - leftTime;
        });
        onUsers(profiles);
      });
  };

  fetchUsers();

  const channel = client
    .channel('manageable-users')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, fetchUsers)
    .subscribe();

  return () => { void client.removeChannel(channel); };
}
