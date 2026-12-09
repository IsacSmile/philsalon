import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radii, spacing } from '@/theme';
import { AppText } from './AppText';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastProps {
  message: string | null;
  tone?: ToastTone;
  durationMs?: number;
  onDismiss: () => void;
}

export function Toast({
  message,
  tone = 'info',
  durationMs = 3000,
  onDismiss,
}: ToastProps) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!message) return;
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [message, durationMs, onDismiss]);

  if (!message) return null;

  return (
    <View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.wrapper, { top: insets.top + spacing.md }]}
    >
      <View
        style={[
          styles.toast,
          tone === 'success' && styles.success,
          tone === 'error' && styles.error,
        ]}
      >
        <AppText variant="label" tone="primary" style={styles.text}>
          {message}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    alignItems: 'center',
    zIndex: 100,
  },
  toast: {
    backgroundColor: colors.background,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    maxWidth: 460,
    shadowColor: colors.textPrimary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  success: {
    borderColor: colors.success,
  },
  error: {
    borderColor: colors.danger,
  },
  text: {
    textAlign: 'center',
  },
});
