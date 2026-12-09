import { ActivityIndicator, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: ViewStyle;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const { touchTarget } = useLayout();
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    hapticTap();
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={handlePress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        { minHeight: touchTarget },
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'danger' && styles.danger,
        variant === 'ghost' && styles.ghost,
        pressed && !isDisabled && variant === 'primary' && styles.primaryPressed,
        pressed && !isDisabled && variant === 'danger' && styles.dangerPressed,
        pressed &&
          !isDisabled &&
          variant !== 'primary' &&
          variant !== 'danger' &&
          styles.otherPressed,
        isDisabled &&
          (variant === 'primary' || variant === 'danger'
            ? styles.disabledSolid
            : styles.disabled),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === 'primary' || variant === 'danger' ? colors.textInverse : colors.accent}
          size="small"
        />
      ) : (
        <AppText
          variant="label"
          dense
          tone={
            isDisabled
              ? 'disabled'
              : variant === 'primary' || variant === 'danger'
                ? 'inverse'
                : 'primary'
          }
          style={styles.text}
        >
          {title}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  primary: {
    backgroundColor: colors.accent,
  },
  primaryPressed: {
    backgroundColor: colors.accentPressed,
  },
  secondary: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  danger: {
    backgroundColor: colors.dangerFill,
  },
  dangerPressed: {
    backgroundColor: colors.dangerPressed,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  otherPressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.48,
  },
  disabledSolid: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: {
    fontSize: 16,
    fontWeight: '600',
  },
});
