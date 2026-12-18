import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useState, } from 'react';
const COLOR_MODE_KEY = 'pacs.preferences.color-mode';
const TEMPERATURE_UNIT_KEY = 'pacs.preferences.temperature-unit';
const DEFAULT_ALERT_FILTER_KEY = 'pacs.preferences.default-alert-filter';
const DEFAULT_PREFERENCES = {
    colorMode: 'light',
    temperatureUnit: 'celsius',
    defaultAlertFilter: 'open',
};
const SystemPreferencesContext = createContext(null);
export function SystemPreferencesProvider({ children }) {
    const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        let active = true;
        void AsyncStorage.multiGet([COLOR_MODE_KEY, TEMPERATURE_UNIT_KEY, DEFAULT_ALERT_FILTER_KEY])
            .then((entries) => {
            if (!active)
                return;
            const values = new Map(entries);
            setPreferences({
                colorMode: values.get(COLOR_MODE_KEY) === 'dark' ? 'dark' : 'light',
                temperatureUnit: values.get(TEMPERATURE_UNIT_KEY) === 'fahrenheit'
                    ? 'fahrenheit'
                    : 'celsius',
                defaultAlertFilter: values.get(DEFAULT_ALERT_FILTER_KEY) === 'all' ? 'all' : 'open',
            });
            setReady(true);
        })
            .catch((reason) => {
            if (!active)
                return;
            console.error('System preferences could not be loaded.', reason);
            setError(reason instanceof Error ? reason.message : 'System preferences could not be loaded.');
            setReady(true);
        });
        return () => {
            active = false;
        };
    }, []);
    const setColorMode = useCallback(async (mode) => {
        await AsyncStorage.setItem(COLOR_MODE_KEY, mode);
        setPreferences((current) => ({ ...current, colorMode: mode }));
        setError(null);
    }, []);
    const setTemperatureUnit = useCallback(async (unit) => {
        await AsyncStorage.setItem(TEMPERATURE_UNIT_KEY, unit);
        setPreferences((current) => ({ ...current, temperatureUnit: unit }));
        setError(null);
    }, []);
    const setDefaultAlertFilter = useCallback(async (filter) => {
        await AsyncStorage.setItem(DEFAULT_ALERT_FILTER_KEY, filter);
        setPreferences((current) => ({ ...current, defaultAlertFilter: filter }));
        setError(null);
    }, []);
    return (<SystemPreferencesContext.Provider value={{ preferences, ready, error, setColorMode, setTemperatureUnit, setDefaultAlertFilter }}>
      {children}
    </SystemPreferencesContext.Provider>);
}
export function useSystemPreferences() {
    const context = useContext(SystemPreferencesContext);
    if (!context) {
        throw new Error('useSystemPreferences must be used within SystemPreferencesProvider.');
    }
    return context;
}
