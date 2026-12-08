import { StyleSheet, View, type ViewStyle } from 'react-native';
import type { Barber } from '@philsalon/shared';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { AppText } from './AppText';
import { Card } from './Card';

export interface BarberCardProps {
  barber: Barber;
  onPress: () => void;
  style?: ViewStyle;
}

export function BarberCard({ barber, onPress, style }: BarberCardProps) {
  const { isTablet, isShortHeight } = useLayout();

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`Select ${barber.name}, Counter ${barber.counterNo}`}
      style={{
        ...styles.card,
        minHeight: isTablet ? 148 : isShortHeight ? 96 : 124,
        ...style,
      }}
    >
      <View style={styles.counterBadge}>
        <AppText variant="caption" tone="accent" dense style={styles.counterLabel}>
          COUNTER
        </AppText>
        <AppText variant="numeralLarge" tone="accent" dense>
          {barber.counterNo}
        </AppText>
      </View>
      <AppText variant="heading" tone="primary" numberOfLines={2} style={styles.name}>
        {barber.name}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  counterBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentTint,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  counterLabel: {
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  name: {
    marginTop: spacing.xs,
  },
});

