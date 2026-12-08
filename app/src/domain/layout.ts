import { touchTargets } from '@/theme/tokens';

export interface LayoutInfo {
  width: number;
  height: number;
  isTablet: boolean;
  isLandscape: boolean;
  isShortHeight: boolean;
  columns: number;
  touchTarget: number;
  contentMaxWidth: number;
}

export function computeLayoutInfo(width: number, height: number): LayoutInfo {
  const isTablet = width >= 600;
  const isLandscape = width > height;
  const isShortHeight = height < 500;
  const columns = isTablet ? (isLandscape ? 4 : 3) : isLandscape ? 3 : 2;
  const touchTarget = isTablet ? touchTargets.tablet : touchTargets.phone;
  const contentMaxWidth = isTablet ? (isLandscape ? 920 : 720) : 520;

  return {
    width,
    height,
    isTablet,
    isLandscape,
    isShortHeight,
    columns,
    touchTarget,
    contentMaxWidth,
  };
}

