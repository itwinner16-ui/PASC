/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */
import '@/global.css';
import { Platform } from 'react-native';
import { pacsPalettes } from '@/constants/pacs-palette';
export const Colors = {
    light: {
        text: pacsPalettes.light.text,
        background: pacsPalettes.light.page,
        backgroundElement: pacsPalettes.light.surface,
        backgroundSelected: pacsPalettes.light.surfaceAlt,
        textSecondary: pacsPalettes.light.muted,
        accent: pacsPalettes.light.accent,
    },
    dark: {
        text: pacsPalettes.dark.text,
        background: pacsPalettes.dark.page,
        backgroundElement: pacsPalettes.dark.surface,
        backgroundSelected: pacsPalettes.dark.surfaceAlt,
        textSecondary: pacsPalettes.dark.muted,
        accent: pacsPalettes.dark.accent,
    },
};
export const Fonts = Platform.select({
    ios: {
        /** iOS `UIFontDescriptorSystemDesignDefault` */
        sans: 'system-ui',
        /** iOS `UIFontDescriptorSystemDesignSerif` */
        serif: 'ui-serif',
        /** iOS `UIFontDescriptorSystemDesignRounded` */
        rounded: 'ui-rounded',
        /** iOS `UIFontDescriptorSystemDesignMonospaced` */
        mono: 'ui-monospace',
    },
    default: {
        sans: 'normal',
        serif: 'serif',
        rounded: 'normal',
        mono: 'monospace',
    },
    web: {
        sans: 'var(--font-display)',
        serif: 'var(--font-serif)',
        rounded: 'var(--font-rounded)',
        mono: 'var(--font-mono)',
    },
});
export const Spacing = {
    half: 2,
    one: 4,
    two: 8,
    three: 16,
    four: 24,
    five: 32,
    six: 64,
};
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
