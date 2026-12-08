import type { Service, UpdateServiceInput } from '@philsalon/shared';

export const SERVICE_NAME_MAX_LENGTH = 40;

export interface ServiceNameValidationResult {
  valid: boolean;
  trimmed: string;
  error: string | null;
}

export function isDuplicateActiveServiceName(
  name: string,
  activeServices: ReadonlyArray<Pick<Service, 'id' | 'name'>>,
  editingId?: number,
): boolean {
  const target = name.trim().toLowerCase();
  if (!target) return false;
  return activeServices.some(
    (s) => s.id !== editingId && s.name.trim().toLowerCase() === target,
  );
}

export function validateServiceName(
  name: string,
  activeServices: ReadonlyArray<Pick<Service, 'id' | 'name'>>,
  editingId?: number,
): ServiceNameValidationResult {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { valid: false, trimmed, error: 'Service name is required' };
  }
  if (trimmed.length > SERVICE_NAME_MAX_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Service name must be ${SERVICE_NAME_MAX_LENGTH} characters or fewer`,
    };
  }
  if (isDuplicateActiveServiceName(trimmed, activeServices, editingId)) {
    return {
      valid: false,
      trimmed,
      error: 'A service with this name already exists',
    };
  }
  return { valid: true, trimmed, error: null };
}

export function moveServiceId(
  orderedIds: ReadonlyArray<number>,
  id: number,
  direction: 'up' | 'down',
): number[] {
  const idx = orderedIds.indexOf(id);
  if (idx === -1) {
    return [...orderedIds];
  }
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= orderedIds.length) {
    return [...orderedIds];
  }
  const next = [...orderedIds];
  const currentId = next[idx]!;
  next[idx] = next[targetIdx]!;
  next[targetIdx] = currentId;
  return next;
}

export function computeServicePatchDiff(
  original: Pick<Service, 'name' | 'icon'>,
  next: { name: string; icon: string },
): { hasChanges: boolean; patch: Pick<UpdateServiceInput, 'name' | 'icon'> } {
  const patch: Pick<UpdateServiceInput, 'name' | 'icon'> = {};
  const trimmedName = next.name.trim();
  const trimmedIcon = next.icon.trim();

  if (trimmedName !== original.name.trim()) {
    patch.name = trimmedName;
  }
  if (trimmedIcon !== original.icon.trim()) {
    patch.icon = trimmedIcon;
  }

  return {
    hasChanges: Object.keys(patch).length > 0,
    patch,
  };
}

