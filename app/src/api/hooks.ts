import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  AdminChangePasswordInput,
  AdminChangeStaffPinInput,
  CreateBarberInput,
  CreateEntryInput,
  CreateServiceInput,
  Service,
  UpdateBarberInput,
  UpdateEntryInput,
  UpdateServiceInput,
} from '@philsalon/shared';
import { buildLedgerQueryParams, type LedgerFilters } from '@/domain/ledger';
import { useSessionStore } from '@/session/store';
import {
  archiveService,
  changeAdminPassword,
  changeStaffPin,
  createAdminBarber,
  createEntry,
  createService,
  fetchAdminBarbers,
  fetchAdminEntryAudit,
  fetchAdminLedger,
  fetchAdminSummary,
  fetchBarberEntries,
  fetchServices,
  reorderServices,
  restoreService,
  updateAdminBarber,
  updateEntry,
  updateService,
  voidEntry,
  type ServiceApiScope,
} from './endpoints';

function servicesKey(scope: ServiceApiScope, includeArchived: boolean) {
  return [scope, 'services', { includeArchived }] as const;
}

export function useServices(
  includeArchived = false,
  scope: ServiceApiScope = 'staff',
) {
  const staffToken = useSessionStore((s) => s.staffToken);
  const barberToken = useSessionStore((s) => s.barberToken);
  const adminToken = useSessionStore((s) => s.adminToken);

  const enabled =
    scope === 'admin' ? Boolean(adminToken) : Boolean(barberToken ?? staffToken);

  return useQuery({
    queryKey: servicesKey(scope, includeArchived),
    queryFn: () => fetchServices(includeArchived, scope),
    enabled,
    staleTime: 60_000,
  });
}

export function useAllServices(scope: ServiceApiScope = 'staff') {
  return useServices(true, scope);
}

export function useCreateService(scope: ServiceApiScope = 'staff') {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateServiceInput) => createService(input, scope),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [scope, 'services'] });
    },
  });
}

export function useUpdateService(scope: ServiceApiScope = 'staff') {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: UpdateServiceInput }) =>
      updateService(id, patch, scope),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [scope, 'services'] });
    },
  });
}

export function useReorderServices(scope: ServiceApiScope = 'staff') {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderedIds: number[]) => reorderServices(orderedIds, scope),
    retry: false,
    onMutate: async (orderedIds) => {
      await queryClient.cancelQueries({ queryKey: [scope, 'services'] });

      const prevActive = queryClient.getQueryData<Service[]>(servicesKey(scope, false));
      const prevAll = queryClient.getQueryData<Service[]>(servicesKey(scope, true));

      const applyOrder = (list: Service[] | undefined): Service[] | undefined => {
        if (!list) return list;
        const byId = new Map(list.map((s) => [s.id, s]));
        const reorderedActive: Service[] = [];
        const seen = new Set<number>();

        orderedIds.forEach((id, idx) => {
          const item = byId.get(id);
          if (item && item.isActive) {
            reorderedActive.push({ ...item, sortOrder: idx + 1 });
            seen.add(id);
          }
        });

        const rest = list.filter((s) => !seen.has(s.id));
        return [...reorderedActive, ...rest];
      };

      if (prevActive) {
        queryClient.setQueryData(
          servicesKey(scope, false),
          applyOrder(prevActive)?.filter((s) => s.isActive),
        );
      }
      if (prevAll) {
        queryClient.setQueryData(servicesKey(scope, true), applyOrder(prevAll));
      }

      return { prevActive, prevAll };
    },
    onError: (_err, _vars, context) => {
      if (context?.prevActive) {
        queryClient.setQueryData(servicesKey(scope, false), context.prevActive);
      }
      if (context?.prevAll) {
        queryClient.setQueryData(servicesKey(scope, true), context.prevAll);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: [scope, 'services'] });
    },
  });
}

export function useArchiveService(scope: ServiceApiScope = 'staff') {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => archiveService(id, scope),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [scope, 'services'] });
    },
  });
}

export function useRestoreService(scope: ServiceApiScope = 'staff') {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => restoreService(id, scope),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [scope, 'services'] });
    },
  });
}

export function useEntries(date?: string) {
  const barberToken = useSessionStore((s) => s.barberToken);
  const barberId = useSessionStore((s) => s.barber?.id ?? null);

  return useQuery({
    queryKey: ['staff', 'entries', barberId, date ?? 'today'],
    queryFn: () => fetchBarberEntries(date),
    enabled: Boolean(barberToken && barberId),
  });
}

export function useCreateEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateEntryInput) => createEntry(input),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'entries'] });
    },
  });
}

export function useUpdateEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateEntryInput }) =>
      updateEntry(id, patch),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'entries'] });
    },
  });
}

export function useVoidEntry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => voidEntry(id),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'entries'] });
    },
  });
}

// --- Admin hooks (strictly isolated under ['admin', ...]) ---

export function useAdminSummary(date?: string) {
  const adminToken = useSessionStore((s) => s.adminToken);

  return useQuery({
    queryKey: ['admin', 'summary', date ?? 'today'],
    queryFn: () => fetchAdminSummary(date),
    enabled: Boolean(adminToken),
  });
}

export function useAdminLedger(filters: LedgerFilters) {
  const adminToken = useSessionStore((s) => s.adminToken);

  return useInfiniteQuery({
    queryKey: ['admin', 'ledger', filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      fetchAdminLedger(buildLedgerQueryParams(filters, pageParam, 50)),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(adminToken),
  });
}

export function useEntryAudit(entryId: string) {
  const adminToken = useSessionStore((s) => s.adminToken);

  return useQuery({
    queryKey: ['admin', 'entry-audit', entryId],
    queryFn: () => fetchAdminEntryAudit(entryId),
    enabled: Boolean(adminToken && entryId),
  });
}

export function useAdminBarbers() {
  const adminToken = useSessionStore((s) => s.adminToken);

  return useQuery({
    queryKey: ['admin', 'barbers'],
    queryFn: fetchAdminBarbers,
    enabled: Boolean(adminToken),
  });
}

export function useCreateBarber() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateBarberInput) => createAdminBarber(input),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'barbers'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'summary'] });
    },
  });
}

export function useUpdateBarber() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: UpdateBarberInput }) =>
      updateAdminBarber(id, patch),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'barbers'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'summary'] });
    },
  });
}

export function useChangeStaffPin() {
  return useMutation({
    mutationFn: (input: AdminChangeStaffPinInput) => changeStaffPin(input),
    retry: false,
  });
}

export function useChangeAdminPassword() {
  return useMutation({
    mutationFn: (input: AdminChangePasswordInput) => changeAdminPassword(input),
    retry: false,
  });
}
