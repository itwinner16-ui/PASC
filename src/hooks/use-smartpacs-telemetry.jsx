import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/services/supabase/client';
import { isSupabaseConfigured } from '@/services/supabase/config';
import { observeAccessibleDevices, observeLatestReading, } from '@/services/supabase/telemetry';
const TelemetryContext = createContext(null);
export function SmartPacsTelemetryProvider({ children }) {
    const [userId, setUserId] = useState(null);
    const [authReady, setAuthReady] = useState(!supabase);
    const [deviceState, setDeviceState] = useState(null);
    const [selectedDeviceId, setSelectedDeviceId] = useState(null);
    const [readingState, setReadingState] = useState(null);
    const [readingsResolvedFor, setReadingsResolvedFor] = useState(null);
    const [deviceError, setDeviceError] = useState(null);
    const [readingError, setReadingError] = useState(null);
    useEffect(() => {
        if (!supabase)
            return;
        void supabase.auth.getSession().then(({ data: { session } }) => {
            setUserId(session?.user?.id ?? null);
            setAuthReady(true);
        });
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            setUserId(session?.user?.id ?? null);
            setAuthReady(true);
        });
        return () => subscription.unsubscribe();
    }, []);
    useEffect(() => {
        if (!userId || !isSupabaseConfigured)
            return;
        return observeAccessibleDevices(userId, (devices) => {
            setDeviceState({ userId, devices });
            setSelectedDeviceId((current) => devices.some((device) => device.id === current) ? current : (devices[0]?.id ?? null));
            setDeviceError(null);
        }, (error) => setDeviceError({ userId, message: error.message }));
    }, [userId]);
    const devices = deviceState?.userId === userId ? deviceState.devices : [];
    const activeDeviceId = devices.some((device) => device.id === selectedDeviceId)
        ? selectedDeviceId
        : (devices[0]?.id ?? null);
    const activeDevice = devices.find((device) => device.id === activeDeviceId) ?? null;
    useEffect(() => {
        if (!activeDeviceId || !userId || !isSupabaseConfigured)
            return;
        return observeLatestReading(activeDeviceId, (reading) => {
            setReadingState({ deviceId: activeDeviceId, reading });
            setReadingsResolvedFor(activeDeviceId);
            setReadingError(null);
        }, (error) => setReadingError({ userId, message: error.message }));
    }, [activeDeviceId, userId]);
    const latestReading = readingState?.deviceId === activeDeviceId ? readingState.reading : null;
    const currentDeviceError = deviceError?.userId === userId ? deviceError.message : null;
    const currentReadingError = readingError?.userId === userId ? readingError.message : null;
    const error = currentDeviceError ?? currentReadingError;
    const value = {
        authReady,
        userId,
        isConfigured: isSupabaseConfigured,
        devices,
        activeDevice,
        activeDeviceId,
        selectedDeviceId,
        setSelectedDeviceId,
        latestReading,
        loadingDevices: Boolean(userId && deviceState?.userId !== userId && !currentDeviceError),
        loadingReading: Boolean(activeDeviceId && readingsResolvedFor !== activeDeviceId && !currentReadingError),
        error,
    };
    return <TelemetryContext.Provider value={value}>{children}</TelemetryContext.Provider>;
}
export function useSmartpacsTelemetry() {
    const context = useContext(TelemetryContext);
    if (!context) {
        throw new Error('useSmartpacsTelemetry must be used within SmartPacsTelemetryProvider.');
    }
    return context;
}
