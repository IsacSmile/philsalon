import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { z } from 'zod';
import { create } from 'zustand';
import { PaymentMethodSchema, type PaymentMethod } from '@philsalon/shared';
import { pruneDraftServices } from '@/domain/entryForm';
import { applyMoneyKey, type KeypadKey } from '@/domain/keypad';

export const DRAFT_STORAGE_KEY = 'philsalon_new_entry_draft_v1';

const PersistedDraftSchema = z.object({
  barberId: z.number().int().positive().nullable(),
  serviceIds: z.array(z.number().int().positive()),
  paymentMethod: PaymentMethodSchema.nullable(),
  amount: z.string(),
  tip: z.string(),
  idempotencyKey: z.string().uuid(),
});

export function generateIdempotencyUuid(): string {
  return Crypto.randomUUID();
}

export interface DraftStoreState {
  hydrated: boolean;
  barberId: number | null;
  serviceIds: number[];
  paymentMethod: PaymentMethod | null;
  amount: string;
  tip: string;
  idempotencyKey: string;
  prunedNotice: string | null;

  hydrateForBarber: (barberId: number) => Promise<void>;
  toggleServiceId: (serviceId: number) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  pressKey: (field: 'amount' | 'tip', key: KeypadKey) => void;
  pruneAgainstActiveServices: (activeIds: ReadonlySet<number>) => void;
  resetAfterSave: (barberId: number | null) => Promise<void>;
  clearDraft: () => Promise<void>;
  clearPrunedNotice: () => void;
}

async function persistDraft(state: {
  barberId: number | null;
  serviceIds: number[];
  paymentMethod: PaymentMethod | null;
  amount: string;
  tip: string;
  idempotencyKey: string;
}): Promise<void> {
  try {
    await AsyncStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Non-fatal: draft stays in memory
  }
}

export async function clearPersistedEntryDraft(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage clear errors
  }
}

export const useDraftStore = create<DraftStoreState>((set, get) => ({
  hydrated: false,
  barberId: null,
  serviceIds: [],
  paymentMethod: null,
  amount: '',
  tip: '',
  idempotencyKey: generateIdempotencyUuid(),
  prunedNotice: null,

  hydrateForBarber: async (barberId) => {
    try {
      const raw = await AsyncStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = PersistedDraftSchema.safeParse(JSON.parse(raw));
        if (parsed.success && parsed.data.barberId === barberId) {
          set({
            hydrated: true,
            barberId,
            serviceIds: parsed.data.serviceIds,
            paymentMethod: parsed.data.paymentMethod,
            amount: parsed.data.amount,
            tip: parsed.data.tip,
            idempotencyKey: parsed.data.idempotencyKey,
            prunedNotice: null,
          });
          return;
        }
      }
    } catch {
      // Ignore corrupt draft
    }

    const fresh = {
      barberId,
      serviceIds: [] as number[],
      paymentMethod: null as PaymentMethod | null,
      amount: '',
      tip: '',
      idempotencyKey: generateIdempotencyUuid(),
    };
    set({ hydrated: true, ...fresh, prunedNotice: null });
    await persistDraft(fresh);
  },

  toggleServiceId: (serviceId) => {
    const state = get();
    const exists = state.serviceIds.includes(serviceId);
    const serviceIds = exists
      ? state.serviceIds.filter((id) => id !== serviceId)
      : [...state.serviceIds, serviceId];

    set({ serviceIds });
    void persistDraft({
      barberId: state.barberId,
      serviceIds,
      paymentMethod: state.paymentMethod,
      amount: state.amount,
      tip: state.tip,
      idempotencyKey: state.idempotencyKey,
    });
  },

  setPaymentMethod: (paymentMethod) => {
    const state = get();
    set({ paymentMethod });
    void persistDraft({
      barberId: state.barberId,
      serviceIds: state.serviceIds,
      paymentMethod,
      amount: state.amount,
      tip: state.tip,
      idempotencyKey: state.idempotencyKey,
    });
  },

  pressKey: (field, key) => {
    const state = get();
    const nextValue = applyMoneyKey(state[field], key);
    if (nextValue === state[field]) return;

    const amount = field === 'amount' ? nextValue : state.amount;
    const tip = field === 'tip' ? nextValue : state.tip;

    set({ amount, tip });
    void persistDraft({
      barberId: state.barberId,
      serviceIds: state.serviceIds,
      paymentMethod: state.paymentMethod,
      amount,
      tip,
      idempotencyKey: state.idempotencyKey,
    });
  },

  pruneAgainstActiveServices: (activeIds) => {
    const state = get();
    if (state.serviceIds.length === 0) return;

    const { draft, removedCount } = pruneDraftServices(
      {
        serviceIds: state.serviceIds,
        paymentMethod: state.paymentMethod,
        amount: state.amount,
        tip: state.tip,
        idempotencyKey: state.idempotencyKey,
      },
      activeIds,
    );

    if (removedCount === 0) return;

    const notice =
      removedCount === 1
        ? '1 unavailable service was removed from your saved draft.'
        : `${removedCount} unavailable services were removed from your saved draft.`;

    set({ serviceIds: draft.serviceIds, prunedNotice: notice });
    void persistDraft({
      barberId: state.barberId,
      serviceIds: draft.serviceIds,
      paymentMethod: state.paymentMethod,
      amount: state.amount,
      tip: state.tip,
      idempotencyKey: state.idempotencyKey,
    });
  },

  resetAfterSave: async (barberId) => {
    const fresh = {
      barberId,
      serviceIds: [] as number[],
      paymentMethod: null as PaymentMethod | null,
      amount: '',
      tip: '',
      idempotencyKey: generateIdempotencyUuid(),
    };
    set({ hydrated: true, ...fresh, prunedNotice: null });
    await clearPersistedEntryDraft();
  },

  clearDraft: async () => {
    set({
      hydrated: false,
      barberId: null,
      serviceIds: [],
      paymentMethod: null,
      amount: '',
      tip: '',
      idempotencyKey: generateIdempotencyUuid(),
      prunedNotice: null,
    });
    await clearPersistedEntryDraft();
  },

  clearPrunedNotice: () => set({ prunedNotice: null }),
}));

