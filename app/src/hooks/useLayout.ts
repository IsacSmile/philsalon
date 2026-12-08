import { useWindowDimensions } from 'react-native';
import { computeLayoutInfo, type LayoutInfo } from '@/domain/layout';

export { computeLayoutInfo, type LayoutInfo };

export function useLayout(): LayoutInfo {
  const { width, height } = useWindowDimensions();
  return computeLayoutInfo(width, height);
}
