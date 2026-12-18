import { pacsPalette } from '@/constants/pacs-palette';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

export function PacsBrandBanner({ style }) {
  return (
    <View
      accessible
      accessibilityLabel="PACS. Power Access Control System."
      style={[styles.banner, style]}
    >
      <Image
        accessible={false}
        contentFit="contain"
        source={require('../../assets/images/smartpacs-app-icon.png')}
        style={styles.logo}
      />
      <Text accessibilityElementsHidden style={styles.name}>PACS</Text>
      <Text accessibilityElementsHidden style={styles.subtitle}>Power Access Control System</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    minHeight: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 14,
    marginTop: 8,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: pacsPalette.blue,
    borderRadius: 24,
  },
  logo: { width: 40, height: 40 },
  name: { color: pacsPalette.white, fontSize: 24, fontWeight: '800', marginTop: 2 },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.86)',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
    textAlign: 'center',
  },
});
