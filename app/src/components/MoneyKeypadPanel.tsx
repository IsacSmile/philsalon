import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SHOP_CURRENCY } from '@philsalon/shared';
import { formatKeypadDisplay, type KeypadKey } from '@/domain/keypad';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticTap } from '@/utils/haptics';
import { AppText } from './AppText';

export type ActiveMoneyField = 'amount' | 'tip';

export interface MoneyKeypadPanelProps {
  amount: string;
  tip: string;
  activeField: ActiveMoneyField;
  onSelectField: (field: ActiveMoneyField) => void;
  onKeyPress: (key: KeypadKey) => void;
  disabled?: boolean;
}

const KEYPAD_ROWS: readonly (readonly KeypadKey[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'BACK'],
];

export const MoneyKeypadPanel = memo(function MoneyKeypadPanel({
  amount,
  tip,
  activeField,
  onSelectField,
  onKeyPress,
  disabled = false,
}: MoneyKeypadPanelProps) {
  const { isTablet, isShortHeight, touchTarget } = useLayout();
  const keyHeight = isShortHeight ? touchTarget : Math.max(touchTarget, isTablet ? 56 : 48);

  return (
    <View style={styles.container}>
      <View style={styles.fieldsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Amount in ${SHOP_CURRENCY}, currently ${formatKeypadDisplay(amount)}`}
          accessibilityState={{ selected: activeField === 'amount', disabled }}
          disabled={disabled}
          onPress={() => {
            hapticTap();
            onSelectField('amount');
          }}
          style={[
            styles.fieldBox,
            { minHeight: isTablet ? 78 : isShortHeight ? 62 : 70 },
            activeField === 'amount' && styles.fieldActive,
          ]}
        >
          <AppText
            variant="caption"
            dense
            tone={activeField === 'amount' ? 'accent' : 'secondary'}
            style={styles.fieldLabel}
          >
            AMOUNT ({SHOP_CURRENCY})
          </AppText>
          <AppText
            variant="numeralMedium"
            dense
            tone={amount === '' ? 'disabled' : 'primary'}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {amount === '' ? '0.00' : amount}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tip in ${SHOP_CURRENCY} optional, currently ${formatKeypadDisplay(tip)}`}
          accessibilityState={{ selected: activeField === 'tip', disabled }}
          disabled={disabled}
          onPress={() => {
            hapticTap();
            onSelectField('tip');
          }}
          style={[
            styles.fieldBox,
            { minHeight: isTablet ? 78 : isShortHeight ? 62 : 70 },
            activeField === 'tip' && styles.fieldActive,
          ]}
        >
          <AppText
            variant="caption"
            dense
            tone={activeField === 'tip' ? 'accent' : 'secondary'}
            style={styles.fieldLabel}
          >
            TIP OPTIONAL ({SHOP_CURRENCY})
          </AppText>
          <AppText
            variant="numeralMedium"
            dense
            tone={tip === '' ? 'disabled' : 'primary'}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {tip === '' ? '0.00' : tip}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.keypad}>
        {KEYPAD_ROWS.map((row, rowIdx) => (
          <View key={rowIdx} style={styles.keyRow}>
            {row.map((key) => {
              const isBack = key === 'BACK';
              const isDot = key === '.';
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBack ? 'Backspace' : isDot ? 'Decimal point' : `Digit ${key}`
                  }
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={() => {
                    hapticTap();
                    onKeyPress(key);
                  }}
                  style={({ pressed }) => [
                    styles.key,
                    { minHeight: keyHeight },
                    isBack && styles.utilKey,
                    pressed && !disabled && styles.keyPressed,
                    disabled && styles.keyDisabled,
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
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  fieldsRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  fieldBox: {
    flex: 1,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    justifyContent: 'center',
  },
  fieldActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentTint,
  },
  fieldLabel: {
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  keypad: {
    gap: spacing.xs + 2,
  },
  keyRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
  },
  key: {
    flex: 1,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilKey: {
    backgroundColor: colors.surfaceRaised,
  },
  keyPressed: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.accent,
  },
  keyDisabled: {
    opacity: 0.45,
  },
});
