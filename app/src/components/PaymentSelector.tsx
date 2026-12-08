import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PaymentMethod } from '@philsalon/shared';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect } from '@/utils/haptics';
import { AppText } from './AppText';

export interface PaymentSelectorProps {
  value: PaymentMethod | null;
  onChange: (method: PaymentMethod) => void;
  disabled?: boolean;
}

const OPTIONS: Array<{ method: PaymentMethod; label: string; icon: 'cash-outline' | 'card-outline' }> = [
  { method: 'CASH', label: 'Cash', icon: 'cash-outline' },
  { method: 'CARD', label: 'Card', icon: 'card-outline' },
];

export const PaymentSelector = memo(function PaymentSelector({
  value,
  onChange,
  disabled = false,
}: PaymentSelectorProps) {
  const { touchTarget } = useLayout();

  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Payment method">
      {OPTIONS.map((opt) => {
        const selected = value === opt.method;
        return (
          <Pressable
            key={opt.method}
            accessibilityRole="radio"
            accessibilityLabel={`Pay by ${opt.label}`}
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => {
              hapticSelect();
              onChange(opt.method);
            }}
            style={({ pressed }) => [
              styles.btn,
              { minHeight: Math.max(touchTarget, 56) },
              selected && styles.btnSelected,
              pressed && !disabled && styles.btnPressed,
              disabled && styles.btnDisabled,
            ]}
          >
            <Ionicons
              name={opt.icon}
              size={22}
              color={selected ? colors.accent : colors.textSecondary}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
            <AppText
              variant="heading"
              dense
              tone={selected ? 'accent' : 'primary'}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  btnSelected: {
    backgroundColor: colors.accentTint,
    borderColor: colors.accent,
  },
  btnPressed: {
    opacity: 0.85,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
