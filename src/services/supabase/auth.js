import AsyncStorage from '@react-native-async-storage/async-storage';
import { isE164PhoneNumber } from '@/services/phone-numbers';

import { supabase } from './client';
import { isSupabaseConfigured } from './config';

const REMEMBER_SESSION_KEY = 'smartpacs.auth.remember-session';

function requireClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Add the public Supabase values to .env.');
  }
  return supabase;
}

// ---------------------------------------------------------------------------
// ensurePendingUserProfile — idempotent upsert, auto-approves new users
// ---------------------------------------------------------------------------
export async function ensurePendingUserProfile(input) {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) return;

  const fullName    = (input?.fullName    ?? '').trim().slice(0, 120);
  const phoneNumber = (input?.phoneNumber ?? '').trim().slice(0, 40);
  const email       = user.email ?? '';
  const now         = new Date().toISOString();

  const { data: existing, error: selectError } = await client
    .from('users')
    .select('uid, role, status, full_name, email, phone_number')
    .eq('uid', user.id)
    .maybeSingle();

  if (selectError) {
    console.error('[ensurePendingUserProfile] select error:', {
      message: selectError.message, code: selectError.code,
    });
    throw new Error(selectError.message);
  }

  if (existing) {
    const preserveAccess =
      ['ADMIN', 'AUTHORIZED_USER', 'PENDING_USER'].includes(existing.role) &&
      ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(existing.status);
    const { error: updateError } = await client.from('users').update({
      full_name:    existing.full_name    || fullName    || user.user_metadata?.full_name    || 'PACS user',
      email:        existing.email        || email,
      phone_number: existing.phone_number || phoneNumber || user.user_metadata?.phone_number || '',
      role:         preserveAccess ? existing.role   : 'AUTHORIZED_USER',
      status:       preserveAccess ? existing.status : 'APPROVED',
      updated_at:   now,
    }).eq('uid', user.id);
    if (updateError) {
      console.error('[ensurePendingUserProfile] update error:', { message: updateError.message, code: updateError.code });
      throw new Error(updateError.message);
    }
    return;
  }

  const { error: insertError } = await client.from('users').insert({
    uid:          user.id,
    full_name:    fullName    || user.user_metadata?.full_name    || 'PACS user',
    email,
    phone_number: phoneNumber || user.user_metadata?.phone_number || '',
    role:         'AUTHORIZED_USER',
    status:       'APPROVED',
    created_at:   now,
    updated_at:   now,
  });

  if (insertError) {
    if (insertError.code === '23505') { console.log('[ensurePendingUserProfile] 23505 — OK'); return; }
    console.error('[ensurePendingUserProfile] insert error:', { message: insertError.message, code: insertError.code });
    throw new Error(insertError.message);
  }
}

// ---------------------------------------------------------------------------
// Activity logging — non-critical
// ---------------------------------------------------------------------------
async function recordAccountActivity(activityType) {
  try {
    const client = requireClient();
    const { data: { user } } = await client.auth.getUser();
    if (!user) return;
    const descriptions = {
      sign_in: 'User signed in', sign_out: 'User signed out',
      password_changed: 'Account password changed', register: 'User registered',
    };
    const now = new Date().toISOString();
    await client.from('activity_logs').insert({
      user_id: user.id, device_id: null,
      activity_type: activityType,
      description: descriptions[activityType] ?? activityType,
      result: 'succeeded', sensor_snapshot: null,
      measurement_at: null, event_at: now, created_at: now,
    });
  } catch (err) {
    console.warn('[recordAccountActivity] non-critical:', err?.message);
  }
}

// ---------------------------------------------------------------------------
// REGISTER
// ---------------------------------------------------------------------------
export async function register(input) {
  const client = requireClient();
  const fullName    = (input.fullName    ?? '').trim();
  const email       = (input.email       ?? '').trim().toLowerCase();
  const phoneNumber = (input.phoneNumber ?? '').trim();
  const password    = input.password ?? '';

  if (!fullName)    throw new Error('Full name is required.');
  if (!email)       throw new Error('Email address is required.');
  if (!phoneNumber) throw new Error('Phone number is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new Error('Enter a valid email address (e.g. name@example.com).');
  if (!isE164PhoneNumber(phoneNumber))
    throw new Error('Enter a valid phone number in international format.');
  if (!password || password.length < 8)
    throw new Error('Password must be at least 8 characters long.');
  if (!/[a-z]/.test(password)) throw new Error('Password must include at least one lowercase letter.');
  if (!/[A-Z]/.test(password)) throw new Error('Password must include at least one uppercase letter.');
  if (!/\d/.test(password))    throw new Error('Password must include at least one number.');

  await AsyncStorage.setItem(REMEMBER_SESSION_KEY, 'true');

  const { data, error } = await client.auth.signUp({
    email, password,
    options: { data: { full_name: fullName, phone_number: phoneNumber } },
  });

  if (error) {
    console.error('[register] signUp error:', { message: error.message, code: error.code, status: error.status });
    throw error;
  }

  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
    throw new Error('An account already uses this email. Sign in or reset your password.');

  if (!data.user) throw new Error('Registration failed. Please try again.');

  if (data.session) {
    await ensurePendingUserProfile({ fullName, phoneNumber });
    await recordAccountActivity('register');
  }
  return data.user;
}

// ---------------------------------------------------------------------------
// SIGN IN
// ---------------------------------------------------------------------------
export async function signIn(email, password, rememberSession) {
  const client = requireClient();
  await AsyncStorage.setItem(REMEMBER_SESSION_KEY, String(rememberSession));

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim().toLowerCase(), password,
  });

  if (error) {
    console.error('[signIn] error:', { message: error.message, code: error.code, status: error.status });
    throw error;
  }
  if (!data.user || !data.session) throw new Error('Sign in failed. Please try again.');

  await ensurePendingUserProfile({
    fullName:    data.user.user_metadata?.full_name    ?? '',
    phoneNumber: data.user.user_metadata?.phone_number ?? '',
  });
  await recordAccountActivity('sign_in');
  return data.user;
}

// ---------------------------------------------------------------------------
// SIGN OUT
// ---------------------------------------------------------------------------
export async function signOut() {
  const client = requireClient();
  await recordAccountActivity('sign_out');
  const { error } = await client.auth.signOut();
  if (error) {
    console.error('[signOut] error:', { message: error.message, code: error.code });
    throw error;
  }
  await AsyncStorage.removeItem(REMEMBER_SESSION_KEY);
}

// ---------------------------------------------------------------------------
// SESSION HELPERS
// ---------------------------------------------------------------------------
export async function shouldRememberSession() {
  const stored = await AsyncStorage.getItem(REMEMBER_SESSION_KEY);
  return stored !== 'false';
}

export async function requestPasswordReset(email) {
  const client = requireClient();
  const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// ERROR -> USER-FRIENDLY MESSAGE
// ---------------------------------------------------------------------------
export function getAuthenticationErrorMessage(error, fallback) {
  if (!error) return fallback;
  console.error('[auth error]', {
    message: error?.message, code: error?.code, status: error?.status,
    details: error?.details, name: error?.name,
  });
  const message = (error?.message ?? '').toLowerCase();
  const code    = error?.code    ?? '';
  const status  = error?.status  ?? 0;

  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' ||
      message.includes('rate limit') || message.includes('security purposes') ||
      message.includes('only request this after') || message.includes('too many') || status === 429)
    return 'Too many attempts. Please wait a moment before trying again.';

  if (code === 'user_already_exists' || status === 422 ||
      message.includes('already registered') || message.includes('already in use') ||
      message.includes('email already') || message.includes('user already'))
    return 'An account already uses this email. Sign in or reset your password.';

  if (code === 'email_not_confirmed' || message.includes('email not confirmed') ||
      message.includes('confirm your email'))
    return 'Please confirm your email address before signing in. Check your inbox.';

  if (code === 'invalid_credentials' || message.includes('invalid login credentials') ||
      message.includes('invalid credentials') || message.includes('wrong password') ||
      message.includes('user not found'))
    return 'The email or password is incorrect.';

  if (message.includes('weak password') || message.includes('password should be'))
    return 'Choose a stronger password with at least 8 characters.';

  if (message.includes('network') || message.includes('fetch') ||
      message.includes('unable to resolve') || message.includes('hostname') ||
      message.includes('connection'))
    return 'Connection failed. Check your internet connection and try again.';

  if (message.includes('session') && message.includes('expired'))
    return 'Your session has expired. Please sign in again.';

  if (message.includes('signup') && message.includes('disabled'))
    return 'New registrations are currently disabled. Contact the administrator.';

  if (message.includes('permission denied') || message.includes('42501'))
    return 'A database permission error occurred. Please try again or contact support.';

  return error?.message ?? fallback;
}

// ---------------------------------------------------------------------------
// CHANGE PASSWORD
// ---------------------------------------------------------------------------
export async function changePassword(currentPassword, newPassword) {
  const client = requireClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user?.email) throw new Error('Sign in before changing your password.');
  if (newPassword.length < 8) throw new Error('Use a password with at least 8 characters.');
  const { error: signInError } = await client.auth.signInWithPassword({ email: user.email, password: currentPassword });
  if (signInError) throw new Error('Current password is incorrect.');
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw error;
  await recordAccountActivity('password_changed');
}

// ---------------------------------------------------------------------------
// AUTH STATE OBSERVER
// ---------------------------------------------------------------------------
export function observeAuthState(listener) {
  const client = requireClient();
  const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
    listener(session?.user ?? null);
  });
  return () => subscription.unsubscribe();
}
