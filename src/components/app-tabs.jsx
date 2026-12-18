import { usePacsPalette } from '@/hooks/use-pacs-palette';
import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
const icons = {
    index: { ios: 'house.fill', android: 'home', web: 'home' },
    monitoring: { ios: 'waveform.path.ecg', android: 'monitor_heart', web: 'monitor_heart' },
    reports: { ios: 'chart.bar.fill', android: 'analytics', web: 'analytics' },
    alerts: { ios: 'bell.fill', android: 'notifications', web: 'notifications' },
    'access-control': { ios: 'lock.shield.fill', android: 'security', web: 'security' },
    settings: { ios: 'gearshape.fill', android: 'settings', web: 'settings' },
};
export default function AppTabs() {
    const palette = usePacsPalette();
    return (<Tabs screenOptions={({ route }) => ({
            headerShown: false,
            tabBarPosition: 'bottom',
            tabBarActiveTintColor: palette.tabActive,
            tabBarInactiveTintColor: palette.tabInactive,
            tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
            tabBarItemStyle: { minHeight: 64, paddingVertical: 6 },
            tabBarStyle: {
                height: 76,
                backgroundColor: palette.tabBar,
                borderTopColor: palette.brandSurface,
                borderTopWidth: 2,
                shadowColor: palette.brandSurface,
                shadowOpacity: 0.08,
                shadowRadius: 8,
                elevation: 8,
            },
            tabBarAccessibilityLabel: `${route.name} section`,
            tabBarIcon: ({ focused, color, size }) => {
                const icon = icons[route.name];
                return icon
                    ? <AnimatedTabIcon name={icon} color={color} size={size} focused={focused} activeIndicatorColor={palette.brandSurface}/>
                    : null;
            },
        })}>
      <Tabs.Screen name="index" options={{ title: 'Home' }}/>
      <Tabs.Screen name="monitoring" options={{ title: 'Monitoring' }}/>
      <Tabs.Screen name="reports" options={{ title: 'Reports' }}/>
      <Tabs.Screen name="alerts" options={{ title: 'Alerts' }}/>
      <Tabs.Screen name="access-control" options={{ title: 'Access' }}/>
      <Tabs.Screen name="settings" options={{ title: 'Settings' }}/>
      {/* Hidden routes — navigated to programmatically */}
      <Tabs.Screen name="electrical-devices" options={{ href: null }}/>
      <Tabs.Screen name="device-details" options={{ href: null }}/>
      <Tabs.Screen name="request-device-access" options={{ href: null }}/>
      <Tabs.Screen name="my-access-requests" options={{ href: null }}/>
      <Tabs.Screen name="my-approved-devices" options={{ href: null }}/>
      <Tabs.Screen name="power-authentication" options={{ href: null }}/>
      <Tabs.Screen name="device-usage-history" options={{ href: null }}/>
      <Tabs.Screen name="access-management" options={{ href: null }}/>
      <Tabs.Screen name="approval-details" options={{ href: null }}/>
      <Tabs.Screen name="device-management" options={{ href: null }}/>
      <Tabs.Screen name="explore" options={{ href: null }}/>
      <Tabs.Screen name="account" options={{ href: null }}/>
    </Tabs>);
}
function AnimatedTabIcon({ name, color, size, focused, activeIndicatorColor, }) {
    const [scale] = useState(() => new Animated.Value(1));
    const [indicatorOpacity] = useState(() => new Animated.Value(focused ? 1 : 0));
    useEffect(() => {
        Animated.parallel([
            Animated.spring(scale, {
                toValue: focused ? 1.08 : 1,
                useNativeDriver: Platform.OS !== 'web',
                speed: 20,
                bounciness: 4,
            }),
            Animated.timing(indicatorOpacity, {
                toValue: focused ? 1 : 0,
                duration: 160,
                useNativeDriver: Platform.OS !== 'web',
            }),
        ]).start();
    }, [focused, indicatorOpacity, scale]);
    return (<View style={styles.tabIcon}>
      <Animated.View style={[styles.activeIndicator, { backgroundColor: activeIndicatorColor, opacity: indicatorOpacity }]}/>
      <Animated.View style={{ transform: [{ scale }] }}>
        <SymbolView name={name} tintColor={color} size={size}/>
      </Animated.View>
    </View>);
}
const styles = StyleSheet.create({
    tabIcon: { width: 42, height: 34, alignItems: 'center', justifyContent: 'center' },
    activeIndicator: {
        position: 'absolute',
        width: 40,
        height: 32,
        borderRadius: 16,
    },
});
