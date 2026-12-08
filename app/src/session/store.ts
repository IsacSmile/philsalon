import { create } from 'zustand';
import { z } from 'zod';
import { configureApiClient } from '@/api/client';
import { useDraftStore } from './draftStore';
import { appQueryClient } from './queryClient';
import {
  ADMIN_SESSION_KEY,
  STAFF_SESSION_KEY,
  deleteSecureItem,
  readSecureItem,
  writeSecureItem,
} from './storage';

export interface ActiveBarberInfo {
  id: number;
  name: string;
  counterNo: number;
}

const PersistedStaffSessionSchema = z.object({
  staffToken: z.string().nullable(),
  barberToken: z.string().nullable(),
  lockedBarberId: z.number().int().positive().nullable(),
  barber: z
    .object({
      id: z.number().int().positive(),
      name: z.string().min(1),
      counterNo: z.number().int().positive(),
    })
    .nullable(),
});

const PersistedAdminSessionSchema = z.object({
  adminToken: z.string().nullable(),
  adminEmail: z.string().nullable(),
});

export interface SessionState {
  hydrated: boolean;
  staffToken: string | null;
  barberToken: string | null;
  lockedBarberId: number | null;
  barber: ActiveBarberInfo | null;
  adminToken: string | null;
  adminEmail: string | null;
  noticeMessage: string | null;
  adminNoticeMessage: string | null;

  hydrate: () => Promise<void>;
  setStaffToken: (token: string) => Promise<void>;
  setBarberSession: (params: {
    barberToken: string;
    barber: ActiveBarberInfo;
    lockDevice: boolean;
  }) => Promise<void>;
  clearBarberLockAndToken: (notice?: string) => Promise<void>;
  logoutStaffKeepLock: (notice?: string) => Promise<void>;
  setAdminSession: (params: { adminToken: string; email: string }) => Promise<void>;
  logoutAdmin: (notice?: string) => Promise<void>;
  clearNotice: () => void;
  clearAdminNotice: () => void;
}

async function persistStaffState(state: {
  staffToken: string | null;
  barberToken: string | null;
  lockedBarberId: number | null;
  barber: ActiveBarberInfo | null;
}): Promise<void> {
  if (
    state.staffToken === null &&
    state.barberToken === null &&
    state.lockedBarberId === null &&
    state.barber === null
  ) {
    await deleteSecureItem(STAFF_SESSION_KEY);
    return;
  }
  await writeSecureItem(STAFF_SESSION_KEY, JSON.stringify(state));
}

async function persistAdminState(state: {
  adminToken: string | null;
  adminEmail: string | null;
}): Promise<void> {
  if (state.adminToken === null && state.adminEmail === null) {
    await deleteSecureItem(ADMIN_SESSION_KEY);
    return;
  }
  await writeSecureItem(ADMIN_SESSION_KEY, JSON.stringify(state));
}

export const useSessionStore = create<SessionState>((set, get) => ({
  hydrated: false,
  staffToken: null,
  barberToken: null,
  lockedBarberId: null,
  barber: null,
  adminToken: null,
  adminEmail: null,
  noticeMessage: null,
  adminNoticeMessage: null,

  hydrate: async () => {
    if (get().hydrated) return;

    let nextStaff = {
      staffToken: null as string | null,
      barberToken: null as string | null,
      lockedBarberId: null as number | null,
      barber: null as ActiveBarberInfo | null,
    };
    let nextAdmin = {
      adminToken: null as string | null,
      adminEmail: null as string | null,
    };

    try {
      const rawStaff = await readSecureItem(STAFF_SESSION_KEY);
      if (rawStaff) {
        const parsed = PersistedStaffSessionSchema.safeParse(JSON.parse(rawStaff));
        if (parsed.success) {
          nextStaff = parsed.data;
        }
      }
    } catch {
      // Ignore corrupt secure store data and start clean
    }

    try {
      const rawAdmin = await readSecureItem(ADMIN_SESSION_KEY);
      if (rawAdmin) {
        const parsed = PersistedAdminSessionSchema.safeParse(JSON.parse(rawAdmin));
        if (parsed.success) {
          nextAdmin = parsed.data;
        }
      }
    } catch {
      // Ignore corrupt secure store data and start clean
    }

    set({
      hydrated: true,
      ...nextStaff,
      ...nextAdmin,
    });
  },

  setStaffToken: async (token) => {
    const next = {
      staffToken: token,
      barberToken: null,
      lockedBarberId: get().lockedBarberId,
      barber: null,
    };
    set({ ...next, noticeMessage: null });
    await persistStaffState(next);
  },

  setBarberSession: async ({ barberToken, barber, lockDevice }) => {
    const next = {
      staffToken: get().staffToken,
      barberToken,
      lockedBarberId: lockDevice ? barber.id : null,
      barber,
    };
    set({ ...next, noticeMessage: null });
    await persistStaffState(next);
  },

  clearBarberLockAndToken: async (notice) => {
    const next = {
      staffToken: get().staffToken,
      barberToken: null,
      lockedBarberId: null,
      barber: null,
    };
    set({ ...next, noticeMessage: notice ?? null });
    appQueryClient.clear();
    await Promise.all([persistStaffState(next), useDraftStore.getState().clearDraft()]);
  },

  logoutStaffKeepLock: async (notice) => {
    const next = {
      staffToken: null,
      barberToken: null,
      lockedBarberId: get().lockedBarberId,
      barber: null,
    };
    set({ ...next, noticeMessage: notice ?? null });
    appQueryClient.clear();
    await Promise.all([persistStaffState(next), useDraftStore.getState().clearDraft()]);
  },

  setAdminSession: async ({ adminToken, email }) => {
    const next = { adminToken, adminEmail: email };
    set({ ...next, adminNoticeMessage: null });
    await persistAdminState(next);
  },

  logoutAdmin: async (notice) => {
    const next = { adminToken: null, adminEmail: null };
    set({ ...next, adminNoticeMessage: notice ?? null });
    appQueryClient.clear();
    await persistAdminState(next);
  },

  clearNotice: () => set({ noticeMessage: null }),
  clearAdminNotice: () => set({ adminNoticeMessage: null }),
}));

configureApiClient({
  getStaffToken: () => useSessionStore.getState().staffToken,
  getBarberToken: () => useSessionStore.getState().barberToken,
  getAdminToken: () => useSessionStore.getState().adminToken,
  onUnauthorized: (scope) => {
    const store = useSessionStore.getState();
    if (scope === 'admin') {
      void store.logoutAdmin('Session expired. Please sign in again.');
      return;
    }
    void store.logoutStaffKeepLock('Session expired. Enter shop PIN to continue.');
  },
});
