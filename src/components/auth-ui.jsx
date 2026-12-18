import { pacsPalette } from '@/constants/pacs-palette';
import { PacsBrandBanner } from '@/components/pacs-brand-banner';
import { SymbolView } from 'expo-symbols';
import React from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableWithoutFeedback, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const authColors = {
    navy: pacsPalette.blue,
    blue: pacsPalette.blue,
    lightBlue: pacsPalette.blueSoft,
    paleBlue: pacsPalette.white,
    ink: pacsPalette.black,
    muted: pacsPalette.blackSecondary,
    line: pacsPalette.blueBorder,
    white: pacsPalette.white,
    green: pacsPalette.green,
    orange: pacsPalette.orange,
    red: pacsPalette.red,
};

export function AuthShell({ children, compact = true, footer }) {
    return (
      // SafeAreaView only guards the top edge here.
      // Giving it the 'bottom' edge fights KeyboardAvoidingView on iOS because
      // the safe-area inset gets applied twice, leaving a gap above the keyboard.
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <KeyboardAvoidingView
          style={styles.flex}
          // 'padding' works on iOS: it shrinks the view by the keyboard height.
          // 'height' works on Android: it adjusts the layout height instead of
          // relying on windowSoftInputMode which may not be set in app.json.
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          // keyboardVerticalOffset accounts for any persistent header above this
          // view. On auth screens there is none, so 0 is correct.
          keyboardVerticalOffset={0}
        >
          {/* TouchableWithoutFeedback wraps the scroll area so tapping any
              blank space outside the inputs dismisses the keyboard. */}
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              // 'handled' lets Pressable / TouchableOpacity children handle their
              // own taps without the ScrollView swallowing them.
              keyboardShouldPersistTaps="handled"
              // Keeps the focused input above the keyboard when it animates up.
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <View style={[styles.hero, !compact && styles.heroLarge]}>
                <AuthBrand />
              </View>
              <View style={[styles.content, !compact && styles.contentLarge]}>
                {children}
                {footer}
              </View>
            </ScrollView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
}

export function AuthBrand() {
    return <PacsBrandBanner />;
}

export const AuthInput = React.forwardRef(function AuthInput({ label, icon, secureTextEntry, secureVisible, onToggleSecure, error, style, ...inputProps }, ref) {
    return (<View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={[styles.inputShell, error && styles.inputError]}>
        {icon ? (<SymbolView name={icon} size={17} tintColor={authColors.navy}/>) : null}
        <TextInput {...inputProps} ref={ref} secureTextEntry={secureTextEntry && !secureVisible} placeholderTextColor={authColors.muted} style={[styles.input, style]}/>
        {onToggleSecure ? (<Pressable accessibilityRole="button" accessibilityLabel={secureVisible ? 'Hide password' : 'Show password'} hitSlop={8} onPress={onToggleSecure} style={styles.inputAction}>
            <SymbolView name={{
                ios: secureVisible ? 'eye.slash.fill' : 'eye.fill',
                android: secureVisible ? 'visibility_off' : 'visibility',
                web: secureVisible ? 'visibility_off' : 'visibility',
            }} size={17} tintColor={authColors.muted}/>
          </Pressable>) : null}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>);
});

export function AuthButton({ title, onPress, loading = false, disabled = false, variant = 'primary', icon, }) {
    return (<Pressable accessibilityRole="button" disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [
            styles.button,
            variant === 'success' && styles.buttonSuccess,
            variant === 'secondary' && styles.buttonSecondary,
            (disabled || loading) && styles.buttonDisabled,
            pressed && !disabled && styles.buttonPressed,
        ]}>
      {loading ? (<ActivityIndicator color={variant === 'secondary' ? authColors.navy : authColors.white}/>) : (<>
          {icon ? (<SymbolView name={icon} size={18} tintColor={variant === 'secondary' ? authColors.navy : authColors.white}/>) : null}
          <Text style={[styles.buttonText, variant === 'secondary' && styles.buttonTextSecondary]}>
            {title}
          </Text>
        </>)}
    </Pressable>);
}

export function AuthLink({ children, onPress, accessibilityLabel, }) {
    return (<Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} hitSlop={8}>
      <Text style={styles.link}>{children}</Text>
    </Pressable>);
}

export function AuthMessage({ children, error = false, color, }) {
    return (<Text accessibilityLiveRegion="polite" style={[styles.message, { color: color ?? (error ? authColors.red : authColors.green) }]}>
      {children}
    </Text>);
}

export function AuthCheckbox({ checked, onPress, children, }) {
    return (<Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress} style={styles.checkboxRow}>
      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
        {checked ? <Text style={styles.checkboxCheck}>✓</Text> : null}
      </View>
      <Text style={styles.checkboxText}>{children}</Text>
    </Pressable>);
}

export function AuthSectionTitle({ title, subtitle }) {
    return (<View style={styles.sectionTitle}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>);
}

export function AuthLoadingScreen({ message = 'Checking secure access...' }) {
    return (<View style={styles.loading}>
      <PacsBrandBanner />
      <View style={styles.loadingContent}>
        <ActivityIndicator color={authColors.navy} size="large"/>
        <Text style={styles.loadingText}>{message}</Text>
      </View>
    </View>);
}

const styles = StyleSheet.create({
    flex: { flex: 1 },
    safeArea: { flex: 1, backgroundColor: authColors.white },
    scrollContent: { flexGrow: 1, backgroundColor: authColors.white, paddingBottom: 24 },
    hero: {
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 6,
        paddingTop: 4,
        paddingBottom: 4,
    },
    heroLarge: { paddingTop: 8, paddingBottom: 8 },
    content: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
        paddingHorizontal: 22,
        paddingTop: 15,
        paddingBottom: 28,
    },
    contentLarge: { paddingTop: 22, paddingBottom: 32 },
    field: { marginBottom: 12 },
    fieldLabel: { color: authColors.ink, fontSize: 12, fontWeight: '600', marginBottom: 5 },
    inputShell: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        backgroundColor: authColors.white,
        borderWidth: 1,
        borderColor: authColors.line,
        borderRadius: 10,
    },
    inputError: { borderColor: authColors.red },
    input: { flex: 1, minWidth: 0, color: authColors.ink, fontSize: 14, paddingVertical: 11 },
    inputAction: { padding: 3 },
    fieldError: { color: authColors.red, fontSize: 11, marginTop: 4 },
    button: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 9,
        borderRadius: 999,
        backgroundColor: authColors.navy,
        paddingHorizontal: 18,
        paddingVertical: 11,
    },
    buttonSuccess: { backgroundColor: authColors.green },
    buttonSecondary: {
        backgroundColor: authColors.lightBlue,
        borderColor: authColors.line,
        borderWidth: 1,
    },
    buttonDisabled: { opacity: 0.55 },
    buttonPressed: { opacity: 0.82 },
    buttonText: { color: authColors.white, fontSize: 14, fontWeight: '700' },
    buttonTextSecondary: { color: authColors.navy },
    link: { color: authColors.blue, fontSize: 12, fontWeight: '700' },
    message: { color: authColors.green, fontSize: 12, lineHeight: 18, marginVertical: 9 },
    checkboxRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 8 },
    checkbox: {
        width: 19,
        height: 19,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: authColors.navy,
        borderRadius: 4,
    },
    checkboxChecked: { backgroundColor: authColors.navy },
    checkboxCheck: { color: authColors.white, fontSize: 12, fontWeight: '800', lineHeight: 15 },
    checkboxText: { flex: 1, color: authColors.ink, fontSize: 12 },
    sectionTitle: { alignItems: 'center', marginBottom: 16 },
    title: { color: authColors.navy, fontSize: 23, fontWeight: '800', textAlign: 'center' },
    subtitle: {
        color: authColors.muted,
        fontSize: 12,
        lineHeight: 18,
        marginTop: 4,
        textAlign: 'center',
    },
    loading: {
        flex: 1,
        backgroundColor: authColors.white,
        paddingTop: 8,
    },
    loadingContent: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: 24,
    },
    loadingText: { color: authColors.navy, fontSize: 13, fontWeight: '600' },
});