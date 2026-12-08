import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { applyTimeDigitKey, formatDigitsToHHmm } from '@/domain/ledger';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';
import { Button } from './Button';

type TimeDigit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'BACK';

const TIME_ROWS: readonly (readonly TimeDigit[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['0', 'BACK'],
];

export interface TimeKeypadModalProps {
  visible: boolean;
  title: string;
  initialTime: string;
  onApply: (hhmm: string) => void;
  onClose: () => void;
}

export function TimeKeypadModal({
  visible,
  title,
  initialTime,
  onApply,
  onClose,
}: TimeKeypadModalProps) {
  const { isTablet, touchTarget } = useLayout();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const [digits, setDigits] = useState('');

  useEffect(() => {
    if (visible) {
      setDigits(initialTime.replace(':', ''));
    }
  }, [visible, initialTime]);

  const paddedDisplay = `${digits.padEnd(4, '-')}`;
  const formattedPreview = `${paddedDisplay.slice(0, 2)}:${paddedDisplay.slice(2, 4)}`;
  const canApply = digits.length === 4 || digits.length === 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(spacing.md, insets.top),
            paddingBottom: Math.max(spacing.md, insets.bottom),
          },
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close time picker"
          onPress={onClose}
        />
        <View
          accessibilityViewIsModal
          style={[styles.dialog, isTablet && styles.dialogTablet]}
        >
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            <AppText variant="heading" tone="primary">
              {title}
            </AppText>
            <AppText variant="caption" tone="secondary">
              Dubai 24-hour time (HH:mm), or Clear for any time
            </AppText>

            <View style={styles.previewBox}>
              <AppText variant="numeralLarge" dense tone="accent" tabular>
                {formattedPreview}
              </AppText>
            </View>

            <View style={styles.pad}>
              {TIME_ROWS.map((row, idx) => (
                <View key={idx} style={styles.row}>
                  {row.map((key) => {
                    const isBack = key === 'BACK';
                    return (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        accessibilityLabel={isBack ? 'Backspace' : `Digit ${key}`}
                        onPress={() => {
                          hapticTap();
                          setDigits((prev) => applyTimeDigitKey(prev, key));
                        }}
                        style={({ pressed }) => [
                          styles.key,
                          { minHeight: Math.max(touchTarget, 48) },
                          isBack && styles.backKey,
                          pressed && styles.keyPressed,
                        ]}
                      >
                        {isBack ? (
                          <Ionicons
                            name="backspace-outline"
                            size={22}
                            color={colors.textPrimary}
                            accessibilityElementsHidden
                            importantForAccessibility="no-hide-descendants"
                          />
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

            <View style={styles.actions}>
              <Button
                title="Clear"
                variant="secondary"
                onPress={() => {
                  onApply('');
                  onClose();
                }}
                style={styles.actionBtn}
              />
              <Button
                title="Apply"
                variant="primary"
                disabled={!canApply}
                onPress={() => {
                  onApply(formatDigitsToHHmm(digits));
                  onClose();
                }}
                style={styles.actionBtn}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '92%',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.xl,
  },
  dialogTablet: {
    maxWidth: 400,
  },
  scroll: {
    gap: spacing.md,
  },
  previewBox: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pad: {
    gap: spacing.xs + 2,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
  },
  key: {
    flex: 1,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backKey: {
    backgroundColor: colors.background,
  },
  keyPressed: {
    borderColor: colors.accent,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  actionBtn: {
    flex: 1,
  },
});
