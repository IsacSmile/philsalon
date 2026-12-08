import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { resolveServiceIcon } from '@/constants/serviceIcons';
import { useLayout } from '@/hooks/useLayout';
import { colors, radii, spacing } from '@/theme';
import { hapticSelect } from '@/utils/haptics';
import { AppText } from './AppText';

export interface ServiceTileItem {
  id: number;
  name: string;
  icon: string;
  isActive: boolean;
}

export interface ServiceGridProps {
  services: ServiceTileItem[];
  selectedIds: number[];
  onToggle: (serviceId: number) => void;
  disabled?: boolean;
  twoPaneMode?: boolean;
}

export const ServiceGrid = memo(function ServiceGrid({
  services,
  selectedIds,
  onToggle,
  disabled = false,
  twoPaneMode = false,
}: ServiceGridProps) {
  const { width, isTablet, isLandscape } = useLayout();

  const cols = twoPaneMode
    ? isTablet && isLandscape
      ? 3
      : 2
    : width >= 360
      ? 3
      : 2;

  const tileWidth = `${Math.floor(1000 / cols) / 10}%` as `${number}%`;
  const selectedSet = new Set(selectedIds);

  return (
    <View style={styles.grid}>
      {services.map((service) => {
        const selected = selectedSet.has(service.id);
        const iconName = resolveServiceIcon(service.icon, service.name);

        return (
          <View key={service.id} style={[styles.cell, { width: tileWidth }]}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={`${service.name}${service.isActive ? '' : ', archived'}`}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => {
                hapticSelect();
                onToggle(service.id);
              }}
              style={({ pressed }) => [
                styles.tile,
                { minHeight: isTablet ? 98 : 88 },
                selected && styles.tileSelected,
                pressed && !disabled && styles.tilePressed,
                disabled && styles.tileDisabled,
              ]}
            >
              {selected ? (
                <View
                  style={styles.checkWrap}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                </View>
              ) : null}

              <MaterialCommunityIcons
                name={iconName}
                size={isTablet ? 28 : 24}
                color={selected ? colors.accent : colors.textPrimary}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />

              <AppText
                variant="label"
                dense
                tone={selected ? 'primary' : 'secondary'}
                numberOfLines={2}
                style={styles.tileName}
              >
                {service.name}
              </AppText>

              {!service.isActive ? (
                <AppText variant="caption" dense tone="disabled" style={styles.archivedTag}>
                  Archived
                </AppText>
              ) : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  cell: {
    padding: spacing.xs,
  },
  tile: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  tileSelected: {
    backgroundColor: colors.accentTint,
    borderColor: colors.accent,
  },
  tilePressed: {
    opacity: 0.85,
  },
  tileDisabled: {
    opacity: 0.5,
  },
  checkWrap: {
    position: 'absolute',
    top: spacing.xs + 2,
    right: spacing.xs + 2,
  },
  tileName: {
    fontSize: 13,
    lineHeight: 17,
    textAlign: 'center',
  },
  archivedTag: {
    fontSize: 11,
    lineHeight: 14,
  },
});
