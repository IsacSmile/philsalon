import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useLayout } from '@/hooks/useLayout';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { colors, radii, spacing } from '@/theme';

export interface SkeletonListProps {
  rows?: number;
  label?: string;
}

export function SkeletonList({
  rows = 5,
  label = 'Loading list',
}: SkeletonListProps) {
  const { isTablet } = useLayout();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 0.65 : 0.45)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(0.65);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.85,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, opacity]);

  return (
    <View
      style={[styles.container, isTablet && styles.tabletContainer]}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.card, { opacity }]}>
          <View style={styles.topRow}>
            <View style={styles.lineShort} />
            <View style={styles.lineAmount} />
          </View>
          <View style={styles.lineMedium} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  tabletContainer: {
    paddingHorizontal: spacing.xl,
  },
  card: {
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  lineShort: {
    width: '38%',
    height: 16,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceRaised,
  },
  lineAmount: {
    width: '24%',
    height: 20,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceRaised,
  },
  lineMedium: {
    width: '65%',
    height: 14,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceRaised,
  },
});

