import { getPacsPalette } from '@/constants/pacs-palette';
import { useSystemPreferences } from '@/hooks/use-system-preferences';
export function usePacsPalette() {
    const { preferences } = useSystemPreferences();
    return getPacsPalette(preferences.colorMode);
}
