import type { TextStyle } from 'react-native';

export const colors = {
  background: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceRaised: '#F1F5F9',
  border: 'rgba(15, 23, 42, 0.10)',
  borderStrong: 'rgba(15, 23, 42, 0.22)',
  accent: '#926B18',
  accentPressed: '#755410',
  accentTint: 'rgba(146, 107, 24, 0.10)',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textDisabled: '#64748B',
  textInverse: '#FFFFFF',
  success: '#15803D',
  successTint: 'rgba(21, 128, 61, 0.10)',
  danger: '#B91C1C',
  dangerFill: '#B91C1C',
  dangerPressed: '#991B1B',
  dangerTint: 'rgba(185, 28, 28, 0.08)',
  warning: '#B45309',
  scrim: 'rgba(15, 23, 42, 0.45)',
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
