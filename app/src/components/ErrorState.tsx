import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Retry',
}: ErrorStateProps) {
  return (
    <View style={styles.container}>
      <Ionicons
        name="alert-circle-outline"
        size={40}
        color={colors.danger}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <AppText variant="heading" tone="primary" style={styles.center}>
        {title}
      </AppText>
      <AppText variant="body" tone="secondary" style={styles.center}>
        {message}
      </AppText>
      {onRetry ? (
        <Button title={retryLabel} onPress={onRetry} variant="secondary" style={styles.retryBtn} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  center: {
    textAlign: 'center',
  },
  retryBtn: {
    minWidth: 160,
    marginTop: spacing.sm,
  },
});
