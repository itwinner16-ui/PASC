import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getPacsScreenColors } from '@/constants/pacs-palette';
import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { useSmartpacsTelemetry } from '@/hooks/use-smartpacs-telemetry';
import { useSystemPreferences } from '@/hooks/use-system-preferences';
import { formatTemperatureValue, getTemperatureUnitLabel } from '@/services/measurement-format';
import { acknowledgeDeviceAlert } from '@/services/supabase/alerts';
import { observeAccessibleAlerts } from '@/services/supabase/telemetry';
const filters = [
    { key: 'all', label: 'All' },
    { key: 'open', label: 'Open' },
    { key: 'critical', label: 'Critical' },
    { key: 'warning', label: 'Warning' },
    { key: 'acknowledged', label: 'Reviewed' },
];
export default function AlertsScreen() {
    const palette = usePacsPalette();
    const colors = useMemo(() => getPacsScreenColors(palette), [palette]);
    const styles = useMemo(() => createStyles(palette), [palette]);
    const { authReady, devices, error: telemetryError, isConfigured, loadingDevices, userId, } = useSmartpacsTelemetry();
    const { preferences } = useSystemPreferences();
    const deviceKey = JSON.stringify(devices.map((device) => device.id));
    const stateKey = `${userId ?? ''}:${deviceKey}`;
    const [alertState, setAlertState] = useState(null);
    const [resolvedFor, setResolvedFor] = useState(null);
    const [feedError, setFeedError] = useState(null);
    const [filterOverride, setFilterOverride] = useState(null);
    const [acknowledgingId, setAcknowledgingId] = useState(null);
    const [actionError, setActionError] = useState(null);
    const filter = filterOverride ?? preferences.defaultAlertFilter;
    useEffect(() => {
        if (!authReady || !isConfigured || !userId || loadingDevices || deviceKey === '[]')
            return;
        const deviceIds = JSON.parse(deviceKey);
        let disposed = false;
        let stop = null;
        void Promise.resolve().then(() => {
            if (disposed)
                return;
            try {
                stop = observeAccessibleAlerts(userId, deviceIds, (alerts, mayBeTruncated) => {
                    setAlertState({ key: stateKey, alerts, mayBeTruncated });
                    setResolvedFor(stateKey);
                    setFeedError((current) => current?.key === stateKey ? null : current);
                }, (error) => {
                    setFeedError({ key: stateKey, message: error.message });
                    setResolvedFor(stateKey);
                });
            }
            catch (error) {
                setFeedError({
                    key: stateKey,
                    message: error instanceof Error ? error.message : 'Unable to load alerts.',
                });
                setResolvedFor(stateKey);
            }
        });
        return () => {
            disposed = true;
            stop?.();
        };
    }, [authReady, deviceKey, isConfigured, loadingDevices, stateKey, userId]);
    const alerts = alertState?.key === stateKey ? alertState.alerts : [];
    const mayBeTruncated = alertState?.key === stateKey && alertState.mayBeTruncated;
    const currentFeedError = feedError?.key === stateKey ? feedError.message : null;
    const loadingAlerts = resolvedFor !== stateKey && !currentFeedError;
    const deviceNames = new Map(devices.map((device) => [device.id, device.name]));
    const openCount = alerts.filter((alert) => alert.status === 'open').length;
    const criticalCount = alerts.filter((alert) => alert.status === 'open' && alert.severity === 'critical').length;
    const reviewedCount = alerts.filter((alert) => alert.status === 'acknowledged').length;
    const visibleAlerts = alerts.filter((alert) => matchesFilter(alert, filter));
    const emptyTitle = !isConfigured
        ? 'Preview mode'
        : !authReady
            ? 'Checking access'
            : !userId
                ? 'Sign-in required'
                : loadingDevices
                    ? 'Loading devices'
                    : devices.length === 0
                        ? telemetryError ? 'Devices unavailable' : 'No device linked'
                        : currentFeedError
                            ? 'Alerts unavailable'
                            : loadingAlerts
                                ? 'Loading alerts'
                                : alerts.length === 0
                                    ? 'No alerts recorded'
                                    : `No ${filterLabel(filter).toLowerCase()} alerts`;
    const emptyMessage = !isConfigured
        ? 'Set up Supabase to load system alerts.'
        : !authReady
            ? 'Checking system access.'
            : !userId
                ? 'Log in to view alerts.'
                : loadingDevices
                    ? 'Loading authorized devices.'
                    : devices.length === 0
                        ? telemetryError ?? 'No authorized device is linked to this account.'
                        : currentFeedError
                            ? currentFeedError
                            : loadingAlerts
                                ? 'Checking recent device readings.'
                                : alerts.length === 0
                                    ? 'Recorded warning and critical risks will appear here.'
                                    : `There are no ${filterLabel(filter).toLowerCase()} alerts in the recent alert history.`;
    const acknowledge = async (alertId) => {
        setAcknowledgingId(alertId);
        setActionError(null);
        try {
            await acknowledgeDeviceAlert(alertId);
        }
        catch (error) {
            setActionError({
                alertId,
                message: error instanceof Error ? error.message : 'The alert could not be acknowledged.',
            });
        }
        finally {
            setAcknowledgingId(null);
        }
    };
    const shouldShowEmptyState = !isConfigured
        || !authReady
        || !userId
        || loadingDevices
        || devices.length === 0
        || alerts.length === 0
        || visibleAlerts.length === 0;
    return (<SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <SymbolView name={{ ios: 'bell.badge.fill', android: 'notifications_active', web: 'notifications_active' }} size={24} tintColor={colors.blue}/>
          </View>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.title}>System alerts</Text>
            <Text style={styles.intro}>Review electrical risks detected on your authorized devices.</Text>
          </View>
        </View>
        {alerts.length > 0 && (<>
            <View accessibilityLabel="Alert summary" style={styles.summary}>
              <SummaryCard label="Open" value={openCount} tone="blue" styles={styles}/>
              <SummaryCard label="Critical open" value={criticalCount} tone="red" styles={styles}/>
              <SummaryCard label="Reviewed" value={reviewedCount} tone="green" styles={styles}/>
            </View>

            <ScrollView horizontal contentContainerStyle={styles.filterList} showsHorizontalScrollIndicator={false} accessibilityLabel="Filter alerts">
              {filters.map((option) => (<Pressable key={option.key} accessibilityRole="tab" accessibilityLabel={`${option.label} alerts`} accessibilityState={{ selected: filter === option.key }} onPress={() => setFilterOverride(option.key)} style={({ pressed }) => [
                    styles.filterButton,
                    filter === option.key && styles.filterSelected,
                    pressed && styles.filterPressed,
                ]}>
                  <Text style={[styles.filterText, filter === option.key && styles.filterTextSelected]}>
                    {option.label} ({countForFilter(alerts, option.key)})
                  </Text>
                </Pressable>))}
            </ScrollView>
          </>)}

        {actionError && (<View accessibilityRole="alert" style={styles.actionError}>
            <Text style={styles.actionErrorTitle}>Could not acknowledge alert</Text>
            <Text style={styles.actionErrorMessage}>{actionError.message}</Text>
          </View>)}

        {currentFeedError && alerts.length > 0 && (<View accessibilityRole="alert" style={styles.actionError}>
            <Text style={styles.actionErrorTitle}>Alert updates unavailable</Text>
            <Text style={styles.actionErrorMessage}>{currentFeedError}</Text>
          </View>)}

        {shouldShowEmptyState ? (<View accessible accessibilityLabel={`Alerts. ${emptyTitle}. ${emptyMessage}`} accessibilityLiveRegion="polite" style={styles.emptyPanel}>
            <View accessibilityElementsHidden style={styles.iconWrap}>
              <SymbolView name={{ ios: 'bell', android: 'notifications', web: 'notifications' }} size={24} tintColor={colors.blue}/>
            </View>
            <Text style={styles.emptyTitle}>{emptyTitle}</Text>
            <Text style={styles.emptyMessage}>{emptyMessage}</Text>
          </View>) : (<>
            <View style={styles.listHeading}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                {filter === 'all' ? 'Recent alerts' : `${filterLabel(filter)} alerts`}
              </Text>
              <Text style={styles.listCount}>{visibleAlerts.length} shown</Text>
            </View>
            <View style={styles.alertList}>
              {visibleAlerts.map((alert) => (<AlertCard key={alert.id} alert={alert} deviceName={deviceNames.get(alert.deviceId) ?? `Device ${alert.deviceId}`} temperatureUnit={preferences.temperatureUnit} isAcknowledging={acknowledgingId === alert.id} actionError={actionError?.alertId === alert.id ? actionError.message : null} onAcknowledge={() => void acknowledge(alert.id)} styles={styles}/>))}
            </View>
            {mayBeTruncated && (<Text style={styles.limitNotice}>
                Showing the latest 100 alerts in this device group. Older events remain in Reports.
              </Text>)}
            <Text style={styles.acknowledgementNote}>
              Acknowledging confirms review; it does not clear the risk or replace required safety procedures.
            </Text>
          </>)}
      </ScrollView>
    </SafeAreaView>);
}
function SummaryCard({ label, value, tone, styles, }) {
    const valueStyle = tone === 'blue'
        ? styles.blueText
        : tone === 'red'
            ? styles.redText
            : styles.greenText;
    const toneStyle = tone === 'blue'
        ? styles.summaryBlue
        : tone === 'red'
            ? styles.summaryRed
            : styles.summaryGreen;
    return (<View accessible accessibilityLabel={`${label}: ${value}`} style={[styles.summaryCard, toneStyle]}>
      <Text style={[styles.summaryValue, valueStyle]}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>);
}
function AlertCard({ alert, deviceName, temperatureUnit, isAcknowledging, actionError, onAcknowledge, styles, }) {
    const palette = usePacsPalette();
    const severityStyle = alert.severity === 'critical' ? styles.criticalPill : styles.warningPill;
    const severityTextStyle = alert.severity === 'critical' ? styles.criticalText : styles.warningText;
    const severityCardStyle = alert.severity === 'critical' ? styles.criticalCard : styles.warningCard;
    const snapshot = alert.readingSnapshot;
    return (<View style={[styles.alertCard, severityCardStyle]}>
      <View style={styles.alertHeader}>
        <View style={styles.badgeRow}>
          <View style={[styles.alertPill, severityStyle]}>
            <Text style={[styles.alertLevel, severityTextStyle]}>{alert.severity}</Text>
          </View>
          <View style={[
            styles.statusPill,
            alert.status === 'open' ? styles.openPill : styles.reviewedPill,
        ]}>
            <Text style={[
            styles.statusText,
            alert.status === 'open' ? styles.openText : styles.reviewedText,
        ]}>
              {alert.status === 'open' ? 'Open' : 'Reviewed'}
            </Text>
          </View>
        </View>
        <Text style={styles.alertTime}>{formatAlertTime(alert.eventAt)}</Text>
      </View>

      <Text style={styles.alertTitle}>{alert.title}</Text>
      <Text style={styles.alertMessage}>{alert.message}</Text>

      <View style={styles.deviceRow}>
        <SymbolView name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={16} tintColor={palette.blue}/>
        <Text style={styles.deviceName}>{deviceName}</Text>
      </View>
      <Text style={styles.sourceLabel}>
        Source: {alert.source === 'esp32' ? 'ESP32' : alert.source === 'cloud' ? 'Cloud data' : 'Not recorded'}
      </Text>

      {snapshot && <ReadingSnapshot snapshot={snapshot} temperatureUnit={temperatureUnit} styles={styles}/>}

      {alert.status === 'acknowledged' && alert.acknowledgedAt && (<Text style={styles.acknowledgedAt}>
          Reviewed {formatAlertTime(alert.acknowledgedAt)}
        </Text>)}
      {actionError && <Text style={styles.inlineError}>{actionError}</Text>}
      {alert.status === 'open' && (<Pressable accessibilityRole="button" accessibilityLabel={`Acknowledge ${alert.severity} alert for ${deviceName}`} accessibilityHint="Marks this alert as reviewed. It will remain in the alert history." disabled={isAcknowledging} onPress={onAcknowledge} style={({ pressed }) => [
                styles.acknowledgeButton,
                pressed && !isAcknowledging && styles.buttonPressed,
                isAcknowledging && styles.buttonDisabled,
            ]}>
          <Text style={styles.acknowledgeButtonText}>
            {isAcknowledging ? 'Saving review...' : 'Acknowledge alert'}
          </Text>
        </Pressable>)}
    </View>);
}
function ReadingSnapshot({ snapshot, temperatureUnit, styles, }) {
    const values = [
        { label: 'Voltage', value: formatMeasurement(snapshot.voltageV, 'V') },
        { label: 'Current', value: formatMeasurement(snapshot.currentA, 'A') },
        { label: 'Power', value: formatMeasurement(snapshot.powerW, 'W') },
        { label: 'Energy', value: formatMeasurement(snapshot.energyKwh, 'kWh') },
        {
            label: 'Temperature',
            value: snapshot.temperatureC === null
                ? null
                : `${formatTemperatureValue(snapshot.temperatureC, temperatureUnit)} ${getTemperatureUnitLabel(temperatureUnit)}`,
        },
        { label: 'Humidity', value: formatMeasurement(snapshot.humidityPercent, '%') },
    ].filter((item) => item.value !== null);
    if (values.length === 0)
        return null;
    return (<View style={styles.readingPanel}>
      <Text style={styles.readingTitle}>Measurements when detected</Text>
      <View style={styles.readingGrid}>
        {values.map((item) => (<View key={item.label} style={styles.readingMetric}>
            <Text style={styles.readingLabel}>{item.label}</Text>
            <Text style={styles.readingValue}>{item.value}</Text>
          </View>))}
      </View>
      {snapshot.powerState !== 'unknown' && (<Text style={styles.readingTime}>Power state: {snapshot.powerState.toUpperCase()}</Text>)}
      {snapshot.recordedAt && (<Text style={styles.readingTime}>Reading: {formatAlertTime(snapshot.recordedAt)}</Text>)}
    </View>);
}
function matchesFilter(alert, filter) {
    if (filter === 'all')
        return true;
    if (filter === 'open' || filter === 'acknowledged')
        return alert.status === filter;
    return alert.severity === filter;
}
function countForFilter(alerts, filter) {
    return alerts.filter((alert) => matchesFilter(alert, filter)).length;
}
function filterLabel(filter) {
    if (filter === 'all')
        return 'All';
    if (filter === 'open')
        return 'Open';
    if (filter === 'acknowledged')
        return 'Reviewed';
    return filter[0].toUpperCase() + filter.slice(1);
}
function formatMeasurement(value, unit) {
    return value === null ? null : `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
}
function formatAlertTime(date) {
    if (!date)
        return 'Time unavailable';
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}
function createStyles(palette) {
    const colors = getPacsScreenColors(palette);
    return StyleSheet.create({
        safeArea: { flex: 1, backgroundColor: colors.page },
        content: {
            width: '100%',
            maxWidth: 760,
            alignSelf: 'center',
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 36,
        },
        hero: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 13,
            backgroundColor: colors.navy,
            borderRadius: 18,
            marginBottom: 18,
            padding: 17,
            shadowColor: colors.navy,
            shadowOffset: { width: 0, height: 5 },
            shadowOpacity: 0.13,
            shadowRadius: 10,
            elevation: 3,
        },
        heroIcon: {
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 15,
            backgroundColor: colors.white,
        },
        heroCopy: { flex: 1 },
        title: { color: colors.onBrand, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
        intro: { color: 'rgba(255, 255, 255, 0.88)', fontSize: 11, lineHeight: 16, marginTop: 4 },
        summary: { flexDirection: 'row', gap: 9, marginBottom: 16 },
        summaryCard: {
            flex: 1,
            minHeight: 70,
            justifyContent: 'center',
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.line,
            borderTopWidth: 3,
            borderRadius: 13,
            paddingHorizontal: 11,
            shadowColor: colors.ink,
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.04,
            shadowRadius: 5,
            elevation: 1,
        },
        summaryBlue: { borderTopColor: colors.blue },
        summaryRed: { borderTopColor: colors.red },
        summaryGreen: { borderTopColor: colors.green },
        summaryValue: { fontSize: 20, fontWeight: '800' },
        summaryLabel: { color: colors.muted, fontSize: 10, fontWeight: '600', marginTop: 3 },
        blueText: { color: colors.blue },
        redText: { color: colors.red },
        greenText: { color: colors.green },
        filterList: { gap: 7, paddingBottom: 12 },
        filterButton: {
            minHeight: 38,
            justifyContent: 'center',
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 20,
            paddingHorizontal: 12,
        },
        filterSelected: { backgroundColor: colors.navy, borderColor: colors.navy },
        filterPressed: { opacity: 0.75 },
        filterText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
        filterTextSelected: { color: colors.onBrand },
        listHeading: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 6,
            marginBottom: 10,
        },
        sectionTitle: { color: colors.heading, fontSize: 16, fontWeight: '800' },
        listCount: { color: colors.muted, fontSize: 11, fontWeight: '600' },
        emptyPanel: {
            minHeight: 220,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 16,
            padding: 22,
            shadowColor: colors.navy,
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.05,
            shadowRadius: 8,
            elevation: 1,
        },
        iconWrap: {
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 16,
            backgroundColor: colors.blueSoft,
            marginBottom: 14,
        },
        emptyTitle: { color: colors.blue, fontSize: 14, fontWeight: '800', textAlign: 'center' },
        emptyMessage: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5, textAlign: 'center' },
        alertList: { gap: 13 },
        alertCard: {
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 15,
            padding: 15,
            paddingLeft: 13,
            shadowColor: colors.navy,
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.06,
            shadowRadius: 8,
            elevation: 2,
        },
        criticalCard: { borderLeftWidth: 4, borderLeftColor: colors.red },
        warningCard: { borderLeftWidth: 4, borderLeftColor: colors.orange },
        alertHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
        badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
        alertPill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
        criticalPill: { backgroundColor: colors.redSoft },
        warningPill: { backgroundColor: colors.orangeSoft },
        alertLevel: { fontSize: 9, fontWeight: '800', textTransform: 'uppercase' },
        criticalText: { color: colors.red },
        warningText: { color: colors.orange },
        statusPill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 5 },
        openPill: { backgroundColor: colors.blueSoft },
        reviewedPill: { backgroundColor: colors.greenSoft },
        statusText: { fontSize: 9, fontWeight: '800' },
        openText: { color: colors.blue },
        reviewedText: { color: colors.green },
        alertTime: { color: colors.muted, fontSize: 10, textAlign: 'right' },
        alertTitle: { color: colors.ink, fontSize: 14, fontWeight: '800', marginTop: 12 },
        alertMessage: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
        deviceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
        deviceName: { color: colors.blue, fontSize: 11, fontWeight: '700' },
        sourceLabel: { color: colors.muted, fontSize: 10, marginTop: 6 },
        readingPanel: {
            backgroundColor: colors.surfaceAlt,
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 11,
            marginTop: 13,
            paddingHorizontal: 11,
            paddingVertical: 10,
        },
        readingTitle: { color: colors.muted, fontSize: 10, fontWeight: '700', marginBottom: 8 },
        readingGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 9 },
        readingMetric: { width: '33.33%' },
        readingLabel: { color: colors.muted, fontSize: 9 },
        readingValue: { color: colors.ink, fontSize: 11, fontWeight: '800', marginTop: 2 },
        readingTime: { color: colors.muted, fontSize: 9, marginTop: 10 },
        acknowledgedAt: { color: colors.green, fontSize: 10, fontWeight: '600', marginTop: 11 },
        acknowledgeButton: {
            minHeight: 42,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.navy,
            borderRadius: 10,
            marginTop: 13,
            paddingHorizontal: 14,
        },
        acknowledgeButtonText: { color: colors.onBrand, fontSize: 11, fontWeight: '800' },
        buttonPressed: { opacity: 0.78 },
        buttonDisabled: { opacity: 0.6 },
        inlineError: { color: colors.red, fontSize: 10, lineHeight: 15, marginTop: 10 },
        actionError: {
            backgroundColor: colors.redSoft,
            borderRadius: 11,
            marginBottom: 12,
            paddingHorizontal: 12,
            paddingVertical: 10,
        },
        actionErrorTitle: { color: colors.red, fontSize: 11, fontWeight: '800' },
        actionErrorMessage: { color: colors.ink, fontSize: 10, lineHeight: 15, marginTop: 3 },
        limitNotice: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 12 },
        acknowledgementNote: {
            color: colors.orange,
            fontSize: 10,
            fontWeight: '600',
            lineHeight: 15,
            backgroundColor: colors.orangeSoft,
            borderRadius: 10,
            marginTop: 12,
            paddingHorizontal: 12,
            paddingVertical: 10,
        },
    });
}
