import {
  normalizeMoneyString,
  type EntryResponse,
  type PaymentMethod,
  type UpdateEntryInput,
} from '@philsalon/shared';
import { isPositiveMoneyInput, toApiMoneyString } from './keypad';

export interface EntryFormValues {
  serviceIds: number[];
  paymentMethod: PaymentMethod | null;
  amount: string;
  tip: string;
}

export interface EntryDraft extends EntryFormValues {
  idempotencyKey: string;
}

export function isEntryFormValid(
  values: Pick<EntryFormValues, 'serviceIds' | 'paymentMethod' | 'amount'>,
): boolean {
  return (
    values.serviceIds.length >= 1 &&
    values.paymentMethod !== null &&
    isPositiveMoneyInput(values.amount)
  );
}

export function computeEntryPatchDiff(
  original: Pick<EntryResponse, 'services' | 'paymentMethod' | 'amount' | 'tip'>,
  edited: EntryFormValues,
): { hasChanges: boolean; patch: UpdateEntryInput } {
  const patch: UpdateEntryInput = {};

  const originalIds = original.services.map((s) => s.id);
  const servicesChanged =
    edited.serviceIds.length !== originalIds.length ||
    edited.serviceIds.some((id, idx) => id !== originalIds[idx]);

  if (servicesChanged) {
    patch.serviceIds = [...edited.serviceIds];
  }

  if (edited.paymentMethod !== null && edited.paymentMethod !== original.paymentMethod) {
    patch.paymentMethod = edited.paymentMethod;
  }

  const nextAmount = toApiMoneyString(edited.amount, '0.00');
  if (nextAmount !== normalizeMoneyString(original.amount)) {
    patch.amount = nextAmount;
  }

  const nextTip = toApiMoneyString(edited.tip, '0.00');
  if (nextTip !== normalizeMoneyString(original.tip)) {
    patch.tip = nextTip;
  }

  return {
    hasChanges: Object.keys(patch).length > 0,
    patch,
  };
}

export function pruneDraftServices(
  draft: EntryDraft,
  activeServiceIds: ReadonlySet<number>,
): { draft: EntryDraft; removedCount: number } {
  const validIds = draft.serviceIds.filter((id) => activeServiceIds.has(id));
  const removedCount = draft.serviceIds.length - validIds.length;
  if (removedCount === 0) {
    return { draft, removedCount: 0 };
  }
  return {
    draft: {
      ...draft,
      serviceIds: validIds,
    },
    removedCount,
  };
}

export function nextIdempotencyKeyAfterOutcome(
  currentKey: string,
  outcome: 'error' | 'success' | 'reset',
  generateUuid: () => string,
): string {
  if (outcome === 'error') {
    return currentKey;
  }
  return generateUuid();
}

