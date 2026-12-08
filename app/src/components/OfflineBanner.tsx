import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNetworkStore } from '@/session/networkStore';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';

export function OfflineBanner() {
  const isOffline = useNetworkStore((s) => s.isOffline);
  if (!isOffline) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={styles.banner}
    >
      <Ionicons
        name="cloud-offline-outline"
        size={16}
        color={colors.danger}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <AppText variant="caption" tone="danger" style={styles.text} dense>
        No connection · Check Wi-Fi and retry
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.dangerTint,
    borderBottomWidth: 1,
    borderBottomColor: colors.danger,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  text: {
    fontWeight: '600',
  },
});

