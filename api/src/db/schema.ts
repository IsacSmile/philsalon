import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { EntryServiceSnapshot } from '@philsalon/shared';

export const paymentMethodEnum = pgEnum('payment_method', ['CASH', 'CARD']);

export const barbers = pgTable('barbers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  counterNo: integer('counter_no').notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const services = pgTable('services', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  sortOrder: integer('sort_order').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    barberId: integer('barber_id')
      .notNull()
      .references(() => barbers.id),
    counterNo: integer('counter_no').notNull(),
    services: jsonb('services').$type<EntryServiceSnapshot[]>().notNull(),
    paymentMethod: paymentMethodEnum('payment_method').notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    tip: numeric('tip', { precision: 10, scale: 2 }).notNull().default('0.00'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    editCount: integer('edit_count').notNull().default(0),
    editedByBarberId: integer('edited_by_barber_id').references(() => barbers.id),
    isVoided: boolean('is_voided').notNull().default(false),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidedBy: integer('voided_by'),
    idempotencyKey: text('idempotency_key').notNull().unique(),
  },
  (table) => [
    index('entries_created_at_idx').on(table.createdAt),
    index('entries_barber_id_created_at_idx').on(table.barberId, table.createdAt),
    check('entries_amount_positive', sql`${table.amount} > 0`),
    check('entries_tip_non_negative', sql`${table.tip} >= 0`),
  ],
);

export const entryAudit = pgTable('entry_audit', {
  id: serial('id').primaryKey(),
  entryId: uuid('entry_id')
    .notNull()
    .references(() => entries.id),
  changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
  changedBy: integer('changed_by'),
  previous: jsonb('previous').$type<Record<string, unknown>>().notNull(),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const authAttempts = pgTable(
  'auth_attempts',
  {
    key: text('key').notNull(),
    windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
    count: integer('count').notNull().default(1),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);

