import { phoneCountries } from '@/services/phone-numbers';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { authColors } from '@/components/auth-ui';

export function RegistrationPhoneInput({
  countryCode,
  error,
  onChangeCountry,
  onChangeText,
  value,
}) {
  const [selectorVisible, setSelectorVisible] = useState(false);
  const [search, setSearch] = useState('');
  const selectedCountry = phoneCountries.find((country) => country.code === countryCode);
  const filteredCountries = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return phoneCountries;
    return phoneCountries.filter((country) =>
      country.name.toLowerCase().includes(query) ||
      country.code.toLowerCase().includes(query) ||
      country.callingCode.includes(query),
    );
  }, [search]);

  function closeSelector() {
    setSelectorVisible(false);
    setSearch('');
  }

  function selectCountry(code) {
    onChangeCountry(code);
    closeSelector();
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>Phone Number</Text>
      <View style={[styles.phoneShell, error && styles.inputError]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Country ${selectedCountry?.name ?? countryCode}, calling code ${selectedCountry?.callingCode ?? ''}`}
          accessibilityHint="Opens the searchable country list"
          onPress={() => setSelectorVisible(true)}
          style={styles.countryButton}
        >
          <Text style={styles.flag}>{selectedCountry?.flag}</Text>
          <Text style={styles.callingCode}>{selectedCountry?.callingCode}</Text>
          <SymbolView name={{ ios: 'chevron.down', android: 'arrow_drop_down', web: 'arrow_drop_down' }} size={14} tintColor={authColors.muted} />
        </Pressable>
        <View style={styles.divider} />
        <TextInput
          accessibilityLabel="Phone Number"
          autoComplete="tel-national"
          keyboardType="phone-pad"
          onChangeText={onChangeText}
          placeholder="Phone number"
          placeholderTextColor={authColors.muted}
          style={styles.input}
          textContentType="telephoneNumber"
          value={value}
        />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Modal
        animationType="slide"
        onRequestClose={closeSelector}
        transparent
        visible={selectorVisible}
      >
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="Close country selector" onPress={closeSelector} style={styles.backdrop} />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.keyboardAvoider}
          >
            <View style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Select a country</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close country selector" hitSlop={10} onPress={closeSelector}>
                  <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={20} tintColor={authColors.ink} />
                </Pressable>
              </View>
              <TextInput
                accessibilityLabel="Search countries"
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={setSearch}
                placeholder="Search country or calling code"
                placeholderTextColor={authColors.muted}
                returnKeyType="search"
                style={styles.searchInput}
                value={search}
              />
              <FlatList
                keyboardShouldPersistTaps="handled"
                data={filteredCountries}
                keyExtractor={(country) => country.code}
                ListEmptyComponent={<Text style={styles.empty}>No countries found.</Text>}
                renderItem={({ item }) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: item.code === countryCode }}
                    onPress={() => selectCountry(item.code)}
                    style={styles.countryRow}
                  >
                    <Text style={styles.rowFlag}>{item.flag}</Text>
                    <Text numberOfLines={1} style={styles.countryName}>{item.name}</Text>
                    <Text style={styles.rowCallingCode}>{item.callingCode}</Text>
                    {item.code === countryCode ? (
                      <SymbolView name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={16} tintColor={authColors.navy} />
                    ) : null}
                  </Pressable>
                )}
                showsVerticalScrollIndicator={false}
                style={styles.countryList}
              />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 12 },
  label: { color: authColors.ink, fontSize: 12, fontWeight: '600', marginBottom: 5 },
  phoneShell: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: authColors.white,
    borderWidth: 1,
    borderColor: authColors.line,
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  inputError: { borderColor: authColors.red },
  countryButton: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 9 },
  flag: { fontSize: 18 },
  callingCode: { color: authColors.ink, fontSize: 14, fontWeight: '600' },
  divider: { width: 1, height: 24, backgroundColor: authColors.line },
  input: { flex: 1, minWidth: 0, color: authColors.ink, fontSize: 14, paddingVertical: 11, paddingHorizontal: 10 },
  error: { color: authColors.red, fontSize: 11, marginTop: 4 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  keyboardAvoider: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    height: '82%',
    backgroundColor: authColors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sheetTitle: { color: authColors.ink, fontSize: 18, fontWeight: '700' },
  searchInput: {
    height: 46,
    color: authColors.ink,
    fontSize: 14,
    paddingHorizontal: 14,
    backgroundColor: authColors.paleBlue,
    borderWidth: 1,
    borderColor: authColors.line,
    borderRadius: 10,
    marginBottom: 10,
  },
  countryList: { flex: 1 },
  countryRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: authColors.line },
  rowFlag: { width: 28, fontSize: 19 },
  countryName: { flex: 1, color: authColors.ink, fontSize: 14 },
  rowCallingCode: { minWidth: 48, color: authColors.muted, fontSize: 13, textAlign: 'right' },
  empty: { color: authColors.muted, fontSize: 14, paddingVertical: 24, textAlign: 'center' },
});
