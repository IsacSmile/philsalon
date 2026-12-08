import type { TextStyle } from 'react-native';

export const colors = {
  background: '#121212',
  surface: '#1C1C1E',
  surfaceRaised: '#262629',
  border: 'rgba(255, 255, 255, 0.12)',
  borderStrong: 'rgba(255, 255, 255, 0.22)',
  accent: '#C9A24D',
  accentPressed: '#A98436',
  accentTint: 'rgba(201, 162, 77, 0.14)',
  textPrimary: '#F5F2EB',
  textSecondary: '#A1A1AA',
  textDisabled: '#71717A',
  textInverse: '#121212',
  success: '#4ADE80',
  successTint: 'rgba(74, 222, 128, 0.14)',
  danger: '#F87171',
  dangerFill: '#B91C1C',
  dangerPressed: '#991B1B',
  dangerTint: 'rgba(248, 113, 113, 0.14)',
  warning: '#FBBF24',
  scrim: 'rgba(0, 0, 0, 0.68)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  card: 18,
  lg: 20,
  pill: 999,
} as const;

export const touchTargets = {
  phone: 48,
  tablet: 56,
} as const;

export const typography: Record<
  'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'numeralLarge' | 'numeralMedium',
  TextStyle
> = {
  display: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
  },
  label: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  numeralLarge: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  numeralMedium: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
};

export type TextVariant = keyof typeof typography;

/**
 * Caps font scaling on dense UI (keypads, badges, numerals, table rows) at 1.3x
 * while allowing body/heading text to scale up to 1.6x for OS accessibility.
 */
export function getMaxFontSizeMultiplier(variant: TextVariant, dense = false): number {
  if (dense) return 1.3;
  switch (variant) {
    case 'numeralLarge':
    case 'numeralMedium':
    case 'label':
    case 'caption':
      return 1.3;
    case 'display':
    case 'title':
      return 1.4;
    case 'heading':
    case 'body':
      return 1.6;
  }
}

export const theme = {
  colors,
  spacing,
  radii,
  touchTargets,
  typography,
} as const;
