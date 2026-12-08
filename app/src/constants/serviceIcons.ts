import type { ComponentProps } from 'react';
import type { MaterialCommunityIcons } from '@expo/vector-icons';

export type ServiceIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const DEFAULT_SERVICE_ICON_KEY = 'default';
export const DEFAULT_SERVICE_ICON: ServiceIconName = 'scissors-cutting';

const ICON_KEY_MAP: Record<string, ServiceIconName> = {
  default: DEFAULT_SERVICE_ICON,
  scissors: 'content-cut',
  beard: 'mustache',
  razor: 'razor-double-edge',
  trim: 'face-man-shimmer',
  facial: 'spa',
  massage: 'hand-heart-outline',
  water: 'shower-head',
  palette: 'palette-outline',
  kids: 'baby-face-outline',
  head: 'head-snowflake-outline',
};

const SERVICE_NAME_FALLBACK_MAP: Record<string, ServiceIconName> = {
  haircut: 'content-cut',
  'beard trim': 'mustache',
  shave: 'razor-double-edge',
  'beard maintenance': 'face-man-shimmer',
  facial: 'spa',
  massage: 'hand-heart-outline',
  'hair wash': 'shower-head',
  'hair color': 'palette-outline',
  'kids haircut': 'baby-face-outline',
  'head massage': 'head-snowflake-outline',
};

export const SERVICE_ICON_OPTIONS: Array<{ key: string; icon: ServiceIconName; label: string }> = [
  { key: DEFAULT_SERVICE_ICON_KEY, icon: DEFAULT_SERVICE_ICON, label: 'General' },
  { key: 'scissors', icon: 'content-cut', label: 'Haircut' },
  { key: 'beard', icon: 'mustache', label: 'Beard' },
  { key: 'razor', icon: 'razor-double-edge', label: 'Shave' },
  { key: 'trim', icon: 'face-man-shimmer', label: 'Grooming' },
  { key: 'facial', icon: 'spa', label: 'Facial' },
  { key: 'massage', icon: 'hand-heart-outline', label: 'Massage' },
  { key: 'water', icon: 'shower-head', label: 'Wash' },
  { key: 'palette', icon: 'palette-outline', label: 'Color' },
  { key: 'kids', icon: 'baby-face-outline', label: 'Kids' },
  { key: 'head', icon: 'head-snowflake-outline', label: 'Head' },
];

export function resolveServiceIcon(iconKey?: string | null, serviceName?: string): ServiceIconName {
  if (iconKey) {
    const mapped = ICON_KEY_MAP[iconKey.trim().toLowerCase()];
    if (mapped) return mapped;
  }
  if (serviceName) {
    const byName = SERVICE_NAME_FALLBACK_MAP[serviceName.trim().toLowerCase()];
    if (byName) return byName;
  }
  return DEFAULT_SERVICE_ICON;
}
