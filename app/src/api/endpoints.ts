import { z } from 'zod';
import {
  AdminChangePasswordSchema,
  AdminChangeStaffPinSchema,
  AdminEntryAuditResponseSchema,
  AdminLedgerResponseSchema,
  AdminLoginSchema,
  AdminSummaryResponseSchema,
  BarberSchema,
  CreateBarberSchema,
  CreateEntrySchema,
  CreateServiceSchema,
  EntriesListResponseSchema,
  EntryResponseSchema,
  ReorderServicesSchema,
  SelectBarberSchema,
  ServiceSchema,
  ServicesListResponseSchema,
  StaffLoginSchema,
  UpdateBarberSchema,
  UpdateEntrySchema,
  UpdateServiceSchema,
  type AdminChangePasswordInput,
  type AdminChangeStaffPinInput,
  type AdminEntryAuditResponse,
  type AdminLedgerResponse,
  type AdminLoginInput,
  type AdminSummaryResponse,
  type Barber,
  type CreateBarberInput,
  type CreateEntryInput,
  type CreateServiceInput,
  type EntriesListResponse,
  type EntryResponse,
  type SelectBarberInput,
  type Service,
  type StaffLoginInput,
  type UpdateBarberInput,
  type UpdateEntryInput,
  type UpdateServiceInput,
} from '@philsalon/shared';
import { apiRequest } from './client';

export type ServiceApiScope = 'staff' | 'admin';

const StaffLoginResponseSchema = z.object({
  token: z.string().min(1),
  role: z.literal('staff'),
  expiresInSeconds: z.number().int().positive(),
});

const SelectBarberResponseSchema = z.object({
  token: z.string().min(1),
  role: z.literal('barber'),
  expiresInSeconds: z.number().int().positive(),
  barber: BarberSchema,
});

const AdminLoginResponseSchema = z.object({
  token: z.string().min(1),
  role: z.literal('admin'),
  expiresInSeconds: z.number().int().positive(),
  admin: z.object({
    id: z.number().int().positive(),
    email: z.string().email(),
  }),
});

const BarbersListResponseSchema = z.object({
  items: z.array(BarberSchema),
});

const OkResponseSchema = z.object({ ok: z.literal(true) });

export async function loginStaff(input: StaffLoginInput) {
  const body = StaffLoginSchema.parse(input);
  return apiRequest({
    path: '/auth/staff',
    method: 'POST',
    body,
    authScope: 'none',
    responseSchema: StaffLoginResponseSchema,
  });
}

export async function selectBarber(input: SelectBarberInput) {
  const body = SelectBarberSchema.parse(input);
  return apiRequest({
    path: '/auth/staff/barber',
    method: 'POST',
    body,
    authScope: 'staff',
    responseSchema: SelectBarberResponseSchema,
  });
}

export async function loginAdmin(input: AdminLoginInput) {
  const body = AdminLoginSchema.parse(input);
  return apiRequest({
    path: '/auth/admin',
    method: 'POST',
    body,
    authScope: 'none',
    responseSchema: AdminLoginResponseSchema,
  });
}

export async function fetchActiveBarbers(): Promise<Barber[]> {
  const res = await apiRequest({
    path: '/barbers',
    method: 'GET',
    authScope: 'staff',
    responseSchema: BarbersListResponseSchema,
  });
  return res.items;
}

function serviceBasePath(scope: ServiceApiScope): string {
  return scope === 'admin' ? '/admin/services' : '/services';
}

export async function fetchServices(
  includeArchived = false,
  scope: ServiceApiScope = 'staff',
): Promise<Service[]> {
  const query = includeArchived ? '?includeArchived=true' : '';
  const res = await apiRequest({
    path: `${serviceBasePath(scope)}${query}`,
    method: 'GET',
    authScope: scope,
    responseSchema: ServicesListResponseSchema,
  });
  return res.items;
}

export async function createService(
  input: CreateServiceInput,
  scope: ServiceApiScope = 'staff',
): Promise<Service> {
  const body = CreateServiceSchema.parse(input);
  return apiRequest({
    path: serviceBasePath(scope),
    method: 'POST',
    body,
    authScope: scope,
    responseSchema: ServiceSchema,
  });
}

export async function updateService(
  id: number,
  patch: UpdateServiceInput,
  scope: ServiceApiScope = 'staff',
): Promise<Service> {
  const body = UpdateServiceSchema.parse(patch);
  return apiRequest({
    path: `${serviceBasePath(scope)}/${id}`,
    method: 'PATCH',
    body,
    authScope: scope,
    responseSchema: ServiceSchema,
  });
}

export async function reorderServices(
  orderedIds: number[],
  scope: ServiceApiScope = 'staff',
): Promise<Service[]> {
  const body = ReorderServicesSchema.parse({ orderedIds });
  const res = await apiRequest({
    path: `${serviceBasePath(scope)}/reorder`,
    method: 'POST',
    body,
    authScope: scope,
    responseSchema: ServicesListResponseSchema,
  });
  return res.items;
}

export async function archiveService(
  id: number,
  scope: ServiceApiScope = 'staff',
): Promise<Service> {
  return apiRequest({
    path: `${serviceBasePath(scope)}/${id}`,
    method: 'DELETE',
    authScope: scope,
    responseSchema: ServiceSchema,
  });
}

export async function restoreService(
  id: number,
  scope: ServiceApiScope = 'staff',
): Promise<Service> {
  return updateService(id, { isActive: true }, scope);
}

export async function fetchBarberEntries(date?: string): Promise<EntriesListResponse> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest({
    path: `/entries${query}`,
    method: 'GET',
    authScope: 'barber',
    responseSchema: EntriesListResponseSchema,
  });
}

export async function createEntry(input: CreateEntryInput): Promise<EntryResponse> {
  const body = CreateEntrySchema.parse(input);
  return apiRequest({
    path: '/entries',
    method: 'POST',
    body,
    authScope: 'barber',
    responseSchema: EntryResponseSchema,
  });
}

export async function updateEntry(
  id: string,
  patch: UpdateEntryInput,
): Promise<EntryResponse> {
  const body = UpdateEntrySchema.parse(patch);
  return apiRequest({
    path: `/entries/${encodeURIComponent(id)}`,
    method: 'PATCH',
    body,
    authScope: 'barber',
    responseSchema: EntryResponseSchema,
  });
}

export async function voidEntry(id: string): Promise<EntryResponse> {
  return apiRequest({
    path: `/entries/${encodeURIComponent(id)}/void`,
    method: 'POST',
    authScope: 'barber',
    responseSchema: EntryResponseSchema,
  });
}

// --- Admin endpoints (strictly authScope: 'admin') ---

export async function fetchAdminSummary(date?: string): Promise<AdminSummaryResponse> {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest({
    path: `/admin/summary${query}`,
    method: 'GET',
    authScope: 'admin',
    responseSchema: AdminSummaryResponseSchema,
  });
}

export async function fetchAdminLedger(params: URLSearchParams): Promise<AdminLedgerResponse> {
  const qs = params.toString();
  return apiRequest({
    path: `/admin/ledger${qs ? `?${qs}` : ''}`,
    method: 'GET',
    authScope: 'admin',
    responseSchema: AdminLedgerResponseSchema,
  });
}

export async function fetchAdminEntryAudit(entryId: string): Promise<AdminEntryAuditResponse> {
  return apiRequest({
    path: `/admin/entries/${encodeURIComponent(entryId)}/audit`,
    method: 'GET',
    authScope: 'admin',
    responseSchema: AdminEntryAuditResponseSchema,
  });
}

export async function fetchAdminBarbers(): Promise<Barber[]> {
  const res = await apiRequest({
    path: '/admin/barbers',
    method: 'GET',
    authScope: 'admin',
    responseSchema: BarbersListResponseSchema,
  });
  return res.items;
}

export async function createAdminBarber(input: CreateBarberInput): Promise<Barber> {
  const body = CreateBarberSchema.parse(input);
  return apiRequest({
    path: '/admin/barbers',
    method: 'POST',
    body,
    authScope: 'admin',
    responseSchema: BarberSchema,
  });
}

export async function updateAdminBarber(
  id: number,
  patch: UpdateBarberInput,
): Promise<Barber> {
  const body = UpdateBarberSchema.parse(patch);
  return apiRequest({
    path: `/admin/barbers/${id}`,
    method: 'PATCH',
    body,
    authScope: 'admin',
    responseSchema: BarberSchema,
  });
}

export async function changeStaffPin(input: AdminChangeStaffPinInput) {
  const body = AdminChangeStaffPinSchema.parse(input);
  return apiRequest({
    path: '/admin/settings/staff-pin',
    method: 'PATCH',
    body,
    authScope: 'admin',
    responseSchema: OkResponseSchema,
  });
}

export async function changeAdminPassword(input: AdminChangePasswordInput) {
  const body = AdminChangePasswordSchema.parse(input);
  return apiRequest({
    path: '/admin/settings/password',
    method: 'PATCH',
    body,
    authScope: 'admin',
    responseSchema: AdminLoginResponseSchema,
  });
}
