import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';

export interface CardProps {
  children: ReactNode;
  raised?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: ViewStyle;
}

export function Card({
  children,
  raised = false,
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
}: CardProps) {
  const cardStyle = [
    styles.card,
    raised ? styles.raised : styles.surface,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          hapticTap();
          onPress();
        }}
        style={({ pressed }) => [
          ...cardStyle,
          pressed && !disabled && styles.pressed,
          disabled && styles.disabled,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  surface: {
    backgroundColor: colors.surface,
  },
  raised: {
    backgroundColor: colors.surfaceRaised,
  },
  pressed: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.accent,
  },
  disabled: {
    opacity: 0.5,
  },
});
