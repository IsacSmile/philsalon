import { Text, type TextProps } from 'react-native';
import {
  colors,
  getMaxFontSizeMultiplier,
  typography,
  type TextVariant,
} from '@/theme';

type TextTone = 'primary' | 'secondary' | 'disabled' | 'accent' | 'danger' | 'success' | 'inverse';

const TONE_COLOR: Record<TextTone, string> = {
  primary: colors.textPrimary,
  secondary: colors.textSecondary,
  disabled: colors.textDisabled,
  accent: colors.accent,
  danger: colors.danger,
  success: colors.success,
  inverse: colors.textInverse,
};

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  tabular?: boolean;
  dense?: boolean;
}

export function AppText({
  variant = 'body',
  tone = 'primary',
  tabular = false,
  dense = false,
  allowFontScaling = true,
  maxFontSizeMultiplier,
  style,
  ...props
}: AppTextProps) {
  return (
    <Text
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={
        maxFontSizeMultiplier ?? getMaxFontSizeMultiplier(variant, dense)
      }
      style={[
        typography[variant],
        { color: TONE_COLOR[tone] },
        tabular ? { fontVariant: ['tabular-nums'] } : undefined,
        style,
      ]}
      {...props}
    />
  );
}
