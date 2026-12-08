import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '@/theme';
import { AppText } from './AppText';
import { Button, type ButtonVariant } from './Button';

export interface EmptyStateProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  hint?: string;
  actionLabel?: string;
  actionVariant?: ButtonVariant;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  hint,
  actionLabel,
  actionVariant = 'secondary',
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.container}>
      <Ionicons
        name={icon}
        size={40}
        color={colors.textDisabled}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <AppText variant="heading" tone="primary" style={styles.center}>
        {title}
      </AppText>
      {hint ? (
        <AppText variant="body" tone="secondary" style={styles.center}>
          {hint}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          variant={actionVariant}
          onPress={onAction}
          style={styles.actionBtn}
        />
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
    gap: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
  actionBtn: {
    minWidth: 160,
    marginTop: spacing.sm,
  },
});

