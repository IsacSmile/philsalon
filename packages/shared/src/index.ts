import { z } from 'zod';

export const SHOP_NAME = 'Philsalon';
export const SHOP_TIMEZONE = 'Asia/Dubai';
export const SHOP_CURRENCY = 'AED';

export const PAYMENT_METHODS = ['CASH', 'CARD'] as const;
export const PaymentMethodSchema = z.enum(PAYMENT_METHODS);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

/**
 * Decimal money string matching NUMERIC(10, 2): up to 8 integer digits and 2 decimals.
 * Never represented as floating point numbers.
 */
export const MONEY_REGEX = /^\d{1,8}(\.\d{1,2})?$/;

export const MoneyStringSchema = z
  .string()
  .trim()
  .regex(MONEY_REGEX, 'Amount must be a valid decimal with up to 2 decimal places');

export const PositiveMoneyStringSchema = MoneyStringSchema.refine(
  (val) => /[1-9]/.test(val),
  'Amount must be greater than 0',
);

/**
 * Normalizes a valid MONEY_REGEX string to exact 2-decimal form (e.g. "050.5" -> "50.50")
 * without floating-point arithmetic.
 */
export function normalizeMoneyString(value: string): string {
  const trimmed = value.trim();
  const [rawWhole = '0', rawFrac = ''] = trimmed.split('.');
  const whole = rawWhole.replace(/^0+(?=\d)/, '') || '0';
  const frac = rawFrac.padEnd(2, '0').slice(0, 2);
  return `${whole}.${frac}`;
}

export const DATE_STRING_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const DUBAI_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_STRING_REGEX.test(dateStr)) {
    return false;
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function isValidDubaiDateOrDateTime(value: string): boolean {
  if (DATE_STRING_REGEX.test(value)) {
    return isValidCalendarDate(value);
  }
  if (!DUBAI_DATETIME_REGEX.test(value)) {
    return false;
  }
  const [datePart, timePart] = value.split('T');
  if (!datePart || !timePart || !isValidCalendarDate(datePart)) {
    return false;
  }
  const [hhStr, mmStr] = timePart.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

export const DateStringSchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, 'Date must be a valid calendar date in YYYY-MM-DD format');

export const DubaiDateOrDateTimeSchema = z
  .string()
  .trim()
  .refine(
    isValidDubaiDateOrDateTime,
    'Must be a valid YYYY-MM-DD or YYYY-MM-DDTHH:mm Dubai date/time',
  );

export const IsoTimestampSchema = z.string().datetime({ offset: true });

export const BarberSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(40),
  counterNo: z.number().int().min(1).max(9999),
  isActive: z.boolean(),
  createdAt: IsoTimestampSchema,
});
export type Barber = z.infer<typeof BarberSchema>;

export const ServiceSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(40),
  icon: z.string().trim().min(1).max(40),
  sortOrder: z.number().int().nonnegative(),
  isActive: z.boolean(),
  createdAt: IsoTimestampSchema,
});
export type Service = z.infer<typeof ServiceSchema>;

export const EntryServiceSnapshotSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().trim().min(1).max(40),
});
export type EntryServiceSnapshot = z.infer<typeof EntryServiceSnapshotSchema>;

export const EntrySchema = z.object({
  id: z.string().uuid(),
  barberId: z.number().int().positive(),
  counterNo: z.number().int().positive(),
  services: z.array(EntryServiceSnapshotSchema).min(1),
  paymentMethod: PaymentMethodSchema,
  amount: PositiveMoneyStringSchema,
  tip: MoneyStringSchema,
  createdAt: IsoTimestampSchema,
  editedAt: IsoTimestampSchema.nullable(),
  editCount: z.number().int().nonnegative(),
  editedByBarberId: z.number().int().positive().nullable(),
  isVoided: z.boolean(),
  voidedAt: IsoTimestampSchema.nullable(),
  voidedBy: z.number().int().positive().nullable(),
  idempotencyKey: z.string().min(1).max(128),
});
export type Entry = z.infer<typeof EntrySchema>;

export const EntryResponseSchema = EntrySchema.extend({
  dubaiTime: z.string().min(1),
  editedDubaiTime: z.string().min(1).nullable(),
});
export type EntryResponse = z.infer<typeof EntryResponseSchema>;

export const EntriesListResponseSchema = z.object({
  date: DateStringSchema,
  todayDubai: DateStringSchema,
  timezone: z.string(),
  items: z.array(EntryResponseSchema),
});
export type EntriesListResponse = z.infer<typeof EntriesListResponseSchema>;

export const ServicesListResponseSchema = z.object({
  items: z.array(ServiceSchema),
});
export type ServicesListResponse = z.infer<typeof ServicesListResponseSchema>;

// Auth request schemas
export const StaffLoginSchema = z.object({
  pin: z.string().trim().min(4).max(20),
});
export type StaffLoginInput = z.infer<typeof StaffLoginSchema>;

export const SelectBarberSchema = z.object({
  barberId: z.number().int().positive(),
});
export type SelectBarberInput = z.infer<typeof SelectBarberSchema>;

export const AdminLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().trim().min(1).max(200),
});
export type AdminLoginInput = z.infer<typeof AdminLoginSchema>;

// Barber request schemas
export const CreateBarberSchema = z.object({
  name: z.string().trim().min(1).max(40),
  counterNo: z.number().int().min(1).max(99),
});
export type CreateBarberInput = z.infer<typeof CreateBarberSchema>;

export const UpdateBarberSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((val) => val.name !== undefined || val.isActive !== undefined, {
    message: 'At least one field (name or isActive) must be provided',
  });
export type UpdateBarberInput = z.infer<typeof UpdateBarberSchema>;

// Admin settings schemas
export const STAFF_PIN_REGEX = /^\d{4,8}$/;

export const AdminChangeStaffPinSchema = z.object({
  currentPassword: z.string().trim().min(1).max(200),
  newPin: z.string().trim().regex(STAFF_PIN_REGEX, 'PIN must be 4 to 8 digits'),
});
export type AdminChangeStaffPinInput = z.infer<typeof AdminChangeStaffPinSchema>;

export const AdminChangePasswordSchema = z.object({
  currentPassword: z.string().trim().min(1).max(200),
  newPassword: z
    .string()
    .trim()
    .min(10, 'Password must be at least 10 characters')
    .max(200),
});
export type AdminChangePasswordInput = z.infer<typeof AdminChangePasswordSchema>;

// Admin response schemas
export const AdminSummaryBarberRowSchema = z.object({
  barberId: z.number().int().positive(),
  name: z.string(),
  counterNo: z.number().int().positive(),
  customers: z.number().int().nonnegative(),
  cash: MoneyStringSchema,
  card: MoneyStringSchema,
  cashTips: MoneyStringSchema,
  cardTips: MoneyStringSchema,
});
export type AdminSummaryBarberRow = z.infer<typeof AdminSummaryBarberRowSchema>;

export const AdminSummaryResponseSchema = z.object({
  date: DateStringSchema,
  todayDubai: DateStringSchema,
  timezone: z.string(),
  updatedDubaiTime: z.string(),
  totals: z.object({
    cash: MoneyStringSchema,
    card: MoneyStringSchema,
    cashCollected: MoneyStringSchema,
    cardCollected: MoneyStringSchema,
    grandTotal: MoneyStringSchema,
    cashTips: MoneyStringSchema,
    cardTips: MoneyStringSchema,
    totalTips: MoneyStringSchema,
    customerCount: z.number().int().nonnegative(),
  }),
  voidedCount: z.number().int().nonnegative(),
  perBarber: z.array(AdminSummaryBarberRowSchema),
});
export type AdminSummaryResponse = z.infer<typeof AdminSummaryResponseSchema>;

export const AdminLedgerItemSchema = z.object({
  id: z.string().uuid(),
  createdAt: IsoTimestampSchema,
  dubaiTime: z.string(),
  counterNo: z.number().int().positive(),
  barberId: z.number().int().positive(),
  barberName: z.string(),
  services: z.array(EntryServiceSnapshotSchema),
  paymentMethod: PaymentMethodSchema,
  amount: MoneyStringSchema,
  tip: MoneyStringSchema,
  editedAt: IsoTimestampSchema.nullable(),
  editedDubaiTime: z.string().nullable(),
  editCount: z.number().int().nonnegative(),
  isVoided: z.boolean(),
  voidedAt: IsoTimestampSchema.nullable(),
});
export type AdminLedgerItem = z.infer<typeof AdminLedgerItemSchema>;

export const AdminLedgerResponseSchema = z.object({
  items: z.array(AdminLedgerItemSchema),
  nextCursor: z.string().nullable(),
});
export type AdminLedgerResponse = z.infer<typeof AdminLedgerResponseSchema>;

export const AuditPreviousStateSchema = z.object({
  services: z.array(EntryServiceSnapshotSchema).optional(),
  payment_method: PaymentMethodSchema.optional(),
  amount: MoneyStringSchema.optional(),
  tip: MoneyStringSchema.optional(),
  edited_at: IsoTimestampSchema.nullable().optional(),
  edit_count: z.number().int().nonnegative().optional(),
  is_voided: z.boolean().optional(),
});
export type AuditPreviousState = z.infer<typeof AuditPreviousStateSchema>;

export const AdminAuditRowSchema = z.object({
  id: z.number().int().positive(),
  entryId: z.string().uuid(),
  changedAt: IsoTimestampSchema,
  changedDubaiTime: z.string(),
  changedBy: z.number().int().positive().nullable(),
  changedByName: z.string().nullable(),
  previous: AuditPreviousStateSchema,
});
export type AdminAuditRow = z.infer<typeof AdminAuditRowSchema>;

export const AdminEntryAuditResponseSchema = z.object({
  entry: EntryResponseSchema.extend({
    barberName: z.string(),
    voidedDubaiTime: z.string().nullable().optional(),
    voidedByName: z.string().nullable().optional(),
  }),
  audits: z.array(AdminAuditRowSchema),
});
export type AdminEntryAuditResponse = z.infer<typeof AdminEntryAuditResponseSchema>;

// Service request schemas
export const CreateServiceSchema = z.object({
  name: z.string().trim().min(1).max(40),
  icon: z.string().trim().min(1).max(40),
});
export type CreateServiceInput = z.infer<typeof CreateServiceSchema>;

export const UpdateServiceSchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    icon: z.string().trim().min(1).max(40).optional(),
    sortOrder: z.number().int().nonnegative().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (val) =>
      val.name !== undefined ||
      val.icon !== undefined ||
      val.sortOrder !== undefined ||
      val.isActive !== undefined,
    { message: 'At least one field must be provided' },
  );
export type UpdateServiceInput = z.infer<typeof UpdateServiceSchema>;

export const ReorderServicesSchema = z.object({
  orderedIds: z
    .array(z.number().int().positive())
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, 'orderedIds must be unique'),
});
export type ReorderServicesInput = z.infer<typeof ReorderServicesSchema>;

// Entry request schemas
const uniqueServiceIdsSchema = z
  .array(z.number().int().positive())
  .min(1)
  .max(10)
  .refine((ids) => new Set(ids).size === ids.length, 'serviceIds must be unique');

export const CreateEntrySchema = z.object({
  serviceIds: uniqueServiceIdsSchema,
  paymentMethod: PaymentMethodSchema,
  amount: PositiveMoneyStringSchema,
  tip: MoneyStringSchema.optional().default('0.00'),
  idempotencyKey: z.string().uuid(),
});
export type CreateEntryInput = z.infer<typeof CreateEntrySchema>;

export const UpdateEntrySchema = z
  .object({
    serviceIds: uniqueServiceIdsSchema.optional(),
    paymentMethod: PaymentMethodSchema.optional(),
    amount: PositiveMoneyStringSchema.optional(),
    tip: MoneyStringSchema.optional(),
  })
  .refine(
    (val) =>
      val.serviceIds !== undefined ||
      val.paymentMethod !== undefined ||
      val.amount !== undefined ||
      val.tip !== undefined,
    { message: 'At least one field must be provided' },
  );
export type UpdateEntryInput = z.infer<typeof UpdateEntrySchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorSchema>;
