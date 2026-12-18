/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */
import { Colors } from '@/constants/theme';
import { useSystemPreferences } from '@/hooks/use-system-preferences';
export function useTheme() {
    const { preferences } = useSystemPreferences();
    return Colors[preferences.colorMode];
}
