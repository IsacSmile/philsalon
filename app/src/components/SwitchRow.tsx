import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect } from '@/utils/haptics';
import { AppText } from './AppText';

export interface SwitchRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}

export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
}: SwitchRowProps) {
  const { touchTarget } = useLayout();

  const toggle = () => {
    if (disabled) return;
    hapticSelect();
    onValueChange(!value);
  };

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={toggle}
      style={[styles.row, { minHeight: touchTarget }]}
    >
      <View style={styles.textCol}>
        <AppText variant="body" tone="primary">
          {label}
        </AppText>
        {description ? (
          <AppText variant="caption" tone="secondary" style={styles.desc}>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={(next) => {
          hapticSelect();
          onValueChange(next);
        }}
        disabled={disabled}
        trackColor={{ false: colors.surfaceRaised, true: colors.accent }}
        thumbColor={colors.textPrimary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  textCol: {
    flex: 1,
  },
  desc: {
    marginTop: 2,
  },
});

