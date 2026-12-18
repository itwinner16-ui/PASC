import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartPacsAuth } from '@/hooks/use-smartpacs-auth';
import { fetchAdminAccessRequests } from '@/services/supabase/device-access';

const FILTERS = ['pending', 'approved', 'rejected', 'all'];

const STATUS_COLORS = {
  pending: 'orange',
  approved: 'green',
  rejected: 'red',
  cancelled: 'muted',
  expired: 'muted',
};

function StatusBadge({ status, palette, styles: s }) {
  const color = palette[STATUS_COLORS[status] ?? 'muted'];
  const label = status
    ? status.charAt(0).toUpperCase() + status.slice(1)
    : 'Unknown';

  return (
    <View style={[s.badge, { borderColor: color }]}>
      <Text style={[s.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export default function AccessManagementScreen() {
  const palette = usePacsPalette();
  const s = useMemo(() => makeStyles(palette), [palette]);
  const { profile } = useSmartPacsAuth();

  const [filter, setFilter] = useState('pending');
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadRequests = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError('');

    try {
      const rows = await fetchAdminAccessRequests(
        filter === 'all' ? null : filter,
      );
      setRequests(rows);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Could not load access requests.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    if (profile?.role === 'ADMIN' && profile?.status === 'APPROVED') {
      void loadRequests();
    }
  }, [loadRequests, profile?.role, profile?.status]);

  if (profile?.role !== 'ADMIN' || profile?.status !== 'APPROVED') {
    return (
      <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
        <View style={s.centered}>
          <Text style={s.error}>Administrator access required.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pendingCount = requests.filter(
    (request) => request.status === 'pending',
  ).length;

  return (
    <SafeAreaView style={s.safe} edges={['left', 'right', 'bottom']}>
      <View style={s.header}>
        <Text accessibilityRole="header" style={s.title}>
          Access Requests
        </Text>

        {pendingCount > 0 ? (
          <Text style={s.pendingNote}>
            {pendingCount} pending review
          </Text>
        ) : null}
      </View>

      <View style={s.filters}>
        {FILTERS.map((item) => {
          const selected = filter === item;

          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setFilter(item)}
              style={[
                s.filterButton,
                selected && s.filterButtonSelected,
              ]}
            >
              <Text
                style={[
                  s.filterText,
                  selected && s.filterTextSelected,
                ]}
              >
                {item.charAt(0).toUpperCase() + item.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      ) : null}

      {loading ? (
        <View style={s.centered}>
          <ActivityIndicator size="large" color={palette.accent} />
          <Text style={s.muted}>Loading requests…</Text>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(request) => request.id}
          contentContainerStyle={s.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadRequests(true)}
              tintColor={palette.accent}
            />
          }
          ListEmptyComponent={
            <Text style={s.empty}>
              No {filter === 'all' ? '' : `${filter} `}requests found.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/approval-details',
                  params: { requestId: item.id },
                })
              }
              style={s.card}
            >
              <View style={s.cardHeader}>
                <View style={s.applicant}>
                  <Text style={s.name}>
                    {item.user?.full_name || 'Unknown user'}
                  </Text>
                  <Text style={s.email}>
                    {item.user?.email || 'No email'}
                  </Text>
                  <Text selectable style={s.userId}>
                    ID: {item.user?.uid || 'Unavailable'}
                  </Text>
                </View>

                <StatusBadge
                  status={item.status}
                  palette={palette}
                  styles={s}
                />
              </View>

              <View style={s.deviceBlock}>
                <Text style={s.deviceName}>
                  {item.device?.name || 'Unknown device'}
                </Text>
                <Text style={s.deviceMeta}>
                  {item.device?.device_type || 'Device'}
                  {item.device?.location
                    ? ` · ${item.device.location}`
                    : ''}
                </Text>
              </View>

              <Text style={s.reason}>
                {item.reason || 'No reason provided.'}
              </Text>

              <View style={s.footer}>
                <Text style={s.meta}>
                  Submitted {item.createdAt?.toLocaleDateString?.() || '—'}
                </Text>
                <Text style={s.reviewLink}>Review →</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function makeStyles(p) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: p.page },
    header: {
      paddingHorizontal: 18,
      paddingTop: 16,
      paddingBottom: 12,
    },
    title: {
      color: p.heading,
      fontSize: 23,
      fontWeight: '800',
    },
    pendingNote: {
      color: p.orange,
      fontSize: 12,
      fontWeight: '700',
      marginTop: 4,
    },
    filters: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      paddingHorizontal: 18,
      paddingBottom: 12,
    },
    filterButton: {
      borderWidth: 1,
      borderColor: p.border,
      borderRadius: 999,
      paddingHorizontal: 13,
      paddingVertical: 8,
      backgroundColor: p.surface,
    },
    filterButtonSelected: {
      borderColor: p.accent,
      backgroundColor: p.accent,
    },
    filterText: {
      color: p.muted,
      fontSize: 12,
      fontWeight: '700',
    },
    filterTextSelected: { color: p.white },
    list: {
      paddingHorizontal: 18,
      paddingBottom: 32,
      flexGrow: 1,
    },
    card: {
      backgroundColor: p.surface,
      borderWidth: 1,
      borderColor: p.border,
      borderRadius: 14,
      padding: 15,
      marginBottom: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    applicant: { flex: 1, gap: 3 },
    name: {
      color: p.heading,
      fontSize: 15,
      fontWeight: '800',
    },
    email: { color: p.muted, fontSize: 12 },
    userId: { color: p.muted, fontSize: 10 },
    badge: {
      borderWidth: 1,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    badgeText: { fontSize: 10, fontWeight: '800' },
    deviceBlock: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.border,
      marginTop: 12,
      paddingTop: 10,
    },
    deviceName: {
      color: p.text,
      fontSize: 13,
      fontWeight: '700',
    },
    deviceMeta: {
      color: p.muted,
      fontSize: 11,
      marginTop: 3,
    },
    reason: {
      color: p.text,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 10,
    },
    footer: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: p.border,
      marginTop: 12,
      paddingTop: 10,
    },
    meta: { color: p.muted, fontSize: 11 },
    reviewLink: {
      color: p.accent,
      fontSize: 12,
      fontWeight: '800',
    },
    centered: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      padding: 20,
    },
    muted: { color: p.muted, fontSize: 13 },
    error: { color: p.red, fontSize: 13, padding: 18 },
    empty: {
      color: p.muted,
      textAlign: 'center',
      marginTop: 42,
      fontSize: 13,
    },
  });
}