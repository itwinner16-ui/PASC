/**
 * Admin Dashboard — src/app/admin.jsx
 *
 * Phase 2 Fixes applied:
 *   1. user?.uid → user?.id  (Supabase auth User uses .id not .uid)
 *   2. Added router for quick-nav grid
 *   3. Added live stats from public.users Realtime subscription
 *   4. Added 8-card quick-navigation grid
 *   5. Improved visual design to match PACS brand
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthRoute } from '@/components/auth-route';
import { AuthButton, AuthMessage, authColors } from '@/components/auth-ui';
import { PacsBrandBanner } from '@/components/pacs-brand-banner';
import { pacsPalette } from '@/constants/pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { signOut } from '@/services/supabase/auth';
import {
    observeAdminUsers,
    reviewUserAccess,
} from '@/services/supabase/user-access';

const QUICK_NAV = [
  { id: 'requests', emoji: '📋', label: 'Access Requests',  desc: 'Review device access',    route: '/access-management',    accent: '#B42318' },
  { id: 'devices',  emoji: '⚙️',  label: 'Manage Devices',  desc: 'Register & edit devices', route: '/device-management',    accent: '#995A0A' },
  { id: 'approved', emoji: '✅',  label: 'Approved Devices',desc: 'Active permissions',       route: '/my-approved-devices',  accent: '#147A4A' },
  { id: 'history',  emoji: '📊',  label: 'Usage History',   desc: 'Operation audit log',     route: '/device-usage-history', accent: '#526174' },
  { id: 'access',   emoji: '🔐',  label: 'Access Control',  desc: 'PIN & fingerprint',       route: '/access-control',       accent: '#032B5E' },
  { id: 'alerts',   emoji: '🔔',  label: 'System Alerts',   desc: 'Electrical risk alerts',  route: '/alerts',               accent: '#B42318' },
  { id: 'monitor',  emoji: '📡',  label: 'Monitoring',      desc: 'Live sensor readings',    route: '/monitoring',           accent: '#032B5E' },
  { id: 'reports',  emoji: '📈',  label: 'Reports',         desc: 'Activity reports',        route: '/reports',              accent: '#526174' },
];

export default function AdminScreen() {
  return <AuthRoute><AdminDashboard /></AuthRoute>;
}

function AdminDashboard() {
  const { user, profile } = useSmartPacsAuth();
  const [users,   setUsers]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState(null);
  const [error,   setError]   = useState('');
  const [message, setMessage] = useState('');

  // Live Realtime subscription to public.users
  useEffect(() => observeAdminUsers(
    (u) => { setUsers(u); setLoading(false); setError(''); },
    (r) => { setError(r.message); setLoading(false); },
  ), []);

  async function review(target, action, role) {
    setBusyUid(target.uid);
    setError(''); setMessage('');
    try {
      await reviewUserAccess(target.uid, action, role);
      setMessage('Decision saved.');
    } catch (r) {
      setError(r instanceof Error ? r.message : 'Access change failed.');
    } finally {
      setBusyUid(null);
    }
  }

  async function logOut() {
    setError('');
    try { await signOut(); }
    catch (r) { setError(r instanceof Error ? r.message : 'Sign out failed.'); }
  }

  const pendingCount  = users.filter((u) => u.status === 'PENDING').length;
  const approvedCount = users.filter((u) => u.status === 'APPROVED').length;

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <PacsBrandBanner />
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={s.header}>
          <View style={s.hLeft}>
            <View style={s.avatar}>
              <Text style={s.avatarTxt}>
                {(profile?.fullName ?? user?.email ?? 'A').slice(0, 1).toUpperCase()}
              </Text>
            </View>
            <View>
              <Text style={s.eyebrow}>PACS ADMINISTRATION</Text>
              <Text style={s.title}>Admin Dashboard</Text>
              <Text style={s.adminName}>{profile?.fullName ?? 'Administrator'}</Text>
            </View>
          </View>
          <Pressable onPress={logOut} style={s.signOutChip}>
            <Text style={s.signOutTxt}>Sign out</Text>
          </Pressable>
        </View>

        {/* Live stats */}
        <Text style={s.sLabel}>LIVE STATISTICS</Text>
        <View style={s.statsRow}>
          <Pressable style={[s.stat, { borderLeftColor: pacsPalette.orange }]}
            onPress={() => router.push('/access-management')}>
            <Text style={s.statN}>{pendingCount}</Text>
            <Text style={s.statL}>Pending</Text>
            {pendingCount > 0 ? <Text style={s.statHint}>Review →</Text> : null}
          </Pressable>
          <Pressable style={[s.stat, { borderLeftColor: pacsPalette.green }]}
            onPress={() => router.push('/my-approved-devices')}>
            <Text style={s.statN}>{approvedCount}</Text>
            <Text style={s.statL}>Approved</Text>
          </Pressable>
          <View style={[s.stat, { borderLeftColor: authColors.blue }]}>
            <Text style={s.statN}>{users.length}</Text>
            <Text style={s.statL}>Total</Text>
          </View>
        </View>

        {/* Quick navigation grid */}
        <Text style={s.sLabel}>QUICK NAVIGATION</Text>
        <View style={s.navGrid}>
          {QUICK_NAV.map((item) => (
            <Pressable key={item.id}
              style={({ pressed }) => [s.navCard, { borderLeftColor: item.accent }, pressed && s.navPressed]}
              onPress={() => router.push(item.route)}>
              <Text style={s.navEmoji}>{item.emoji}</Text>
              <Text style={s.navTitle}>{item.label}</Text>
              <Text style={s.navDesc}>{item.desc}</Text>
              <Text style={[s.navArrow, { color: item.accent }]}>→</Text>
            </Pressable>
          ))}
        </View>

        {/* Feedback */}
        {error   ? <AuthMessage error>{error}</AuthMessage>   : null}
        {message ? <AuthMessage>{message}</AuthMessage>        : null}

        {/* User accounts */}
        <Text style={s.sLabel}>USER ACCOUNTS</Text>

        {loading ? (
          <Text style={s.loadingTxt}>Loading from Supabase…</Text>
        ) : users.length === 0 ? (
          <View style={s.emptyCard}>
            <Text style={s.emptyTitle}>No accounts to review</Text>
            <Text style={s.emptyDesc}>Registered users appear here as pending accounts.</Text>
          </View>
        ) : (
          <View style={s.userList}>
            {users.map((p) => {
              const isSelf = p.uid === user?.id; // FIXED: .id not .uid
              const isBusy = busyUid === p.uid;
              const { bg, color } = statusStyle(p.status);
              return (
                <View key={p.uid} style={s.userCard}>
                  <View style={s.userHeader}>
                    <View style={s.userAvatar}>
                      <Text style={s.userAvatarTxt}>
                        {(p.fullName || p.email || 'U').slice(0, 1).toUpperCase()}
                      </Text>
                    </View>
                    <View style={s.userInfo}>
                      <Text style={s.userName}>{p.fullName}</Text>
                      <Text style={s.userEmail}>{p.email}</Text>
                      {p.phoneNumber ? <Text style={s.userPhone}>{p.phoneNumber}</Text> : null}
                    </View>
                    <View style={[s.badge, { backgroundColor: bg }]}>
                      <Text style={[s.badgeTxt, { color }]}>{p.status}</Text>
                    </View>
                  </View>
                  <Text style={s.roleTxt}>Role: {p.role.replace(/_/g, ' ')}</Text>
                  {isSelf ? (
                    <View style={s.selfNote}>
                      <Text style={s.selfNoteTxt}>← Your own account</Text>
                    </View>
                  ) : (
                    <View style={s.actions}>
                      {p.status === 'PENDING' || p.status === 'REJECTED' || p.status === 'SUSPENDED' ? (
                        <>
                          <AuthButton title="✓  Approve as User" variant="success"
                            loading={isBusy} disabled={busyUid !== null && !isBusy}
                            onPress={() => review(p, 'approve', 'AUTHORIZED_USER')} />
                          <AuthButton title="⬆  Approve as Admin" variant="secondary"
                            disabled={busyUid !== null}
                            onPress={() => review(p, 'approve', 'ADMIN')} />
                          {p.status === 'PENDING' ? (
                            <Pressable disabled={busyUid !== null}
                              onPress={() => review(p, 'reject')} style={s.rejectBtn}>
                              <Text style={s.rejectTxt}>
                                {isBusy ? 'Updating…' : '✕  Reject request'}
                              </Text>
                            </Pressable>
                          ) : null}
                        </>
                      ) : (
                        <>
                          {p.role === 'AUTHORIZED_USER' ? (
                            <AuthButton title="⬆  Promote to Admin" variant="secondary"
                              disabled={busyUid !== null}
                              onPress={() => review(p, 'approve', 'ADMIN')} />
                          ) : (
                            <AuthButton title="⬇  Remove Admin Role" variant="secondary"
                              disabled={busyUid !== null}
                              onPress={() => review(p, 'approve', 'AUTHORIZED_USER')} />
                          )}
                          <AuthButton title="⏸  Suspend" variant="primary"
                            disabled={busyUid !== null}
                            onPress={() => review(p, 'suspend')} />
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        <Pressable style={s.bottomOut} onPress={logOut}>
          <Text style={s.bottomOutTxt}>→  Sign out of admin</Text>
        </Pressable>

      </ScrollView>
    </SafeAreaView>
  );
}

function statusStyle(status) {
  switch (status) {
    case 'APPROVED':  return { bg: pacsPalette.greenSoft,  color: pacsPalette.green  };
    case 'PENDING':   return { bg: pacsPalette.orangeSoft, color: pacsPalette.orange };
    case 'REJECTED':  return { bg: pacsPalette.redSoft,    color: pacsPalette.red    };
    case 'SUSPENDED': return { bg: pacsPalette.redSoft,    color: pacsPalette.red    };
    default:          return { bg: authColors.lightBlue,   color: authColors.blue    };
  }
}

const s = StyleSheet.create({
  safe:         { flex: 1, backgroundColor: authColors.paleBlue },
  content:      { maxWidth: 760, alignSelf: 'center', width: '100%', padding: 20, paddingBottom: 48 },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 },
  hLeft:        { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  avatar:       { width: 52, height: 52, borderRadius: 26, backgroundColor: authColors.navy, alignItems: 'center', justifyContent: 'center' },
  avatarTxt:    { color: authColors.white, fontSize: 22, fontWeight: '800' },
  eyebrow:      { color: authColors.blue, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  title:        { color: authColors.navy, fontSize: 20, fontWeight: '800', marginTop: 2 },
  adminName:    { color: authColors.muted, fontSize: 11, marginTop: 1 },
  signOutChip:  { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: authColors.lightBlue },
  signOutTxt:   { color: authColors.navy, fontSize: 11, fontWeight: '700' },
  sLabel:       { color: authColors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 10 },
  statsRow:     { flexDirection: 'row', gap: 10, marginBottom: 20 },
  stat:         { flex: 1, backgroundColor: authColors.white, borderWidth: 1, borderColor: authColors.line, borderLeftWidth: 4, borderRadius: 12, padding: 12, alignItems: 'center' },
  statN:        { color: authColors.navy, fontSize: 26, fontWeight: '800' },
  statL:        { color: authColors.muted, fontSize: 10, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  statHint:     { color: authColors.blue, fontSize: 9, fontWeight: '700', marginTop: 4 },
  navGrid:      { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  navCard:      { width: '47.5%', backgroundColor: authColors.white, borderWidth: 1, borderColor: authColors.line, borderLeftWidth: 4, borderRadius: 12, padding: 14 },
  navPressed:   { opacity: 0.72 },
  navEmoji:     { fontSize: 24, marginBottom: 8 },
  navTitle:     { color: authColors.navy, fontSize: 13, fontWeight: '800' },
  navDesc:      { color: authColors.muted, fontSize: 11, marginTop: 3, lineHeight: 15 },
  navArrow:     { fontSize: 13, fontWeight: '800', marginTop: 8 },
  loadingTxt:   { color: authColors.muted, textAlign: 'center', marginVertical: 20, fontSize: 13 },
  emptyCard:    { backgroundColor: authColors.white, borderWidth: 1, borderColor: authColors.line, borderRadius: 14, padding: 18, marginBottom: 12 },
  emptyTitle:   { color: authColors.navy, fontSize: 14, fontWeight: '800', marginBottom: 4 },
  emptyDesc:    { color: authColors.muted, fontSize: 12, lineHeight: 18 },
  userList:     { gap: 12, marginBottom: 12 },
  userCard:     { backgroundColor: authColors.white, borderWidth: 1, borderColor: authColors.line, borderRadius: 14, padding: 16 },
  userHeader:   { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  userAvatar:   { width: 40, height: 40, borderRadius: 20, backgroundColor: authColors.lightBlue, alignItems: 'center', justifyContent: 'center' },
  userAvatarTxt:{ color: authColors.navy, fontSize: 16, fontWeight: '800' },
  userInfo:     { flex: 1 },
  userName:     { color: authColors.navy, fontSize: 14, fontWeight: '800' },
  userEmail:    { color: authColors.ink, fontSize: 12, marginTop: 2 },
  userPhone:    { color: authColors.muted, fontSize: 11, marginTop: 1 },
  badge:        { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, alignSelf: 'flex-start' },
  badgeTxt:     { fontSize: 9, fontWeight: '800' },
  roleTxt:      { color: authColors.muted, fontSize: 11, marginBottom: 10 },
  selfNote:     { backgroundColor: authColors.paleBlue, borderRadius: 8, padding: 8, alignItems: 'center' },
  selfNoteTxt:  { color: authColors.muted, fontSize: 11 },
  actions:      { gap: 8 },
  rejectBtn:    { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16 },
  rejectTxt:    { color: authColors.red, fontSize: 12, fontWeight: '700' },
  bottomOut:    { marginTop: 16, alignItems: 'center', paddingVertical: 14, backgroundColor: authColors.navy, borderRadius: 14 },
  bottomOutTxt: { color: authColors.white, fontSize: 14, fontWeight: '800' },
});
