import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing } from '@/theme';
import { hapticError, hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';

export interface PinPadProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  minLength?: number;
  maxLength?: number;
  loading?: boolean;
  errorMessage?: string | null;
  shakeKey?: number;
}

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['BACK', '0', 'ENTER'],
] as const;

export function PinPad({
  value,
  onChange,
  onSubmit,
  minLength = 4,
  maxLength = 8,
  loading = false,
  errorMessage = null,
  shakeKey = 0,
}: PinPadProps) {
  const { isTablet, isShortHeight, touchTarget } = useLayout();
  const reduceMotion = useReduceMotion();
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const keyHeight = isShortHeight ? touchTarget : Math.max(touchTarget, isTablet ? 68 : 58);

  useEffect(() => {
    if (shakeKey <= 0) return;
    hapticError();
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 55, useNativeDriver: true }),
    ]).start();
  }, [shakeKey, shakeAnim, reduceMotion]);

  const canSubmit = value.length >= minLength && !loading;

  const handleKeyPress = (key: string) => {
    if (loading) return;
    if (key === 'BACK') {
      if (value.length > 0) {
        hapticTap();
        onChange(value.slice(0, -1));
      }
      return;
    }
    if (key === 'ENTER') {
      if (canSubmit) {
        hapticTap();
        onSubmit();
      }
      return;
    }
    if (value.length < maxLength) {
      hapticTap();
      onChange(value + key);
    }
  };

  const dotCount = Math.max(minLength, value.length);

  return (
    <View style={styles.container}>
      <Animated.View
        style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}
        accessibilityLabel={`PIN entered: ${value.length} digits`}
      >
        {Array.from({ length: dotCount }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <View
              key={idx}
              style={[
                styles.dot,
                filled ? styles.dotFilled : styles.dotEmpty,
                errorMessage ? styles.dotError : undefined,
              ]}
            />
          );
        })}
      </Animated.View>

      <View style={styles.errorSlot}>
        {errorMessage ? (
          <AppText variant="caption" tone="danger" style={styles.errorText}>
            {errorMessage}
          </AppText>
        ) : (
          <AppText variant="caption" tone="secondary" style={styles.errorText}>
            Enter shop PIN ({minLength}–{maxLength} digits)
          </AppText>
        )}
      </View>

      <View style={styles.grid}>
        {KEYS.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.row}>
            {row.map((key) => {
              const isBack = key === 'BACK';
              const isEnter = key === 'ENTER';
              const disabled =
                loading || (isBack && value.length === 0) || (isEnter && !canSubmit);

              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBack ? 'Backspace' : isEnter ? 'Enter PIN' : `Digit ${key}`
                  }
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => handleKeyPress(key)}
                  style={({ pressed }) => [
                    styles.key,
                    { minHeight: keyHeight },
                    isEnter && (disabled ? styles.enterKeyDisabled : styles.enterKey),
                    isBack && styles.utilKey,
                    pressed && !disabled && (isEnter ? styles.enterPressed : styles.keyPressed),
                    disabled && !isEnter && styles.keyDisabled,
                  ]}
                >
                  {isBack ? (
                    <Ionicons
                      name="backspace-outline"
                      size={24}
                      color={disabled ? colors.textDisabled : colors.textPrimary}
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                    />
                  ) : isEnter ? (
                    <AppText variant="label" dense tone={disabled ? 'disabled' : 'inverse'}>
                      Enter
                    </AppText>
                  ) : (
                    <AppText variant="numeralMedium" dense tone="primary">
                      {key}
                    </AppText>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 32,
    marginBottom: spacing.sm,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: radii.pill,
    borderWidth: 1.5,
  },
  dotEmpty: {
    borderColor: colors.borderStrong,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  dotError: {
    borderColor: colors.danger,
  },
  errorSlot: {
    minHeight: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  errorText: {
    textAlign: 'center',
  },
  grid: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  key: {
    flex: 1,
    borderRadius: radii.card,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.textPrimary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  utilKey: {
    backgroundColor: colors.surfaceRaised,
  },
  enterKey: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  enterKeyDisabled: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    elevation: 0,
    shadowOpacity: 0,
  },
  keyPressed: {
    backgroundColor: colors.accentTint,
    borderColor: colors.accent,
  },
  enterPressed: {
    backgroundColor: colors.accentPressed,
  },
  keyDisabled: {
    opacity: 0.45,
    elevation: 0,
    shadowOpacity: 0,
  },
});
