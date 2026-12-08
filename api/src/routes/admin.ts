import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import { and, desc, eq, gte, lt, or, sql, type SQL } from 'drizzle-orm';
import {
  AdminChangePasswordSchema,
  AdminChangeStaffPinSchema,
  PaymentMethodSchema,
  SHOP_TIMEZONE,
  normalizeMoneyString,
  type EntryServiceSnapshot,
} from '@philsalon/shared';
import { getDb, withTransaction } from '../db/client';
import { admins, barbers, entries, entryAudit, settings } from '../db/schema';
import { ADMIN_TOKEN_TTL_SECONDS, signAdminToken } from '../lib/auth';
import { decodeCursor, encodeCursor } from '../lib/cursor';
import { dubaiDayRange, formatDubaiTime, parseDubaiLedgerRange } from '../lib/dubai';
import { AppError, parseIntParam, parseJsonBody, parseUuidParam } from '../lib/errors';
import {
  assertNotRateLimited,
  buildRateLimitKey,
  recordFailedAttempt,
  resetRateLimit,
} from '../lib/rateLimit';
import {
  ADMIN_TOKEN_VERSION_KEY,
  STAFF_TOKEN_VERSION_KEY,
  bumpTokenVersionInTx,
} from '../lib/tokenVersion';
import { getAdminClaims, requireAdmin, type AppVariables } from '../middleware/auth';

export const adminRoutes = new Hono<{ Variables: AppVariables }>();

adminRoutes.use('*', requireAdmin);

adminRoutes.get('/summary', async (c) => {
  const dateQuery = c.req.query('date');
  const db = getDb();

  const serverTimeRes = await db.execute<{ today_dubai: string; server_now: Date }>(sql`
    SELECT
      to_char(now() AT TIME ZONE 'Asia/Dubai', 'YYYY-MM-DD') AS today_dubai,
      now() AS server_now
  `);
  const todayDubai = serverTimeRes.rows[0]?.today_dubai;
  const serverNow = serverTimeRes.rows[0]?.server_now
    ? new Date(serverTimeRes.rows[0].server_now)
    : new Date();

  const { date, startUtc, endUtc } = dubaiDayRange(dateQuery ?? todayDubai);

  const totalsRes = await db.execute<{
    cash: string;
    card: string;
    cash_tips: string;
    card_tips: string;
    total_tips: string;
    cash_collected: string;
    card_collected: string;
    grand_total: string;
    customer_count: number;
    voided_count: number;
  }>(sql`
    SELECT
      COALESCE(SUM(CASE WHEN is_voided = false AND payment_method = 'CASH' THEN amount ELSE 0 END), 0)::numeric(12,2)::text AS cash,
      COALESCE(SUM(CASE WHEN is_voided = false AND payment_method = 'CARD' THEN amount ELSE 0 END), 0)::numeric(12,2)::text AS card,
      COALESCE(SUM(CASE WHEN is_voided = false AND payment_method = 'CASH' THEN tip ELSE 0 END), 0)::numeric(12,2)::text AS cash_tips,
      COALESCE(SUM(CASE WHEN is_voided = false AND payment_method = 'CARD' THEN tip ELSE 0 END), 0)::numeric(12,2)::text AS card_tips,
      COALESCE(SUM(CASE WHEN is_voided = false THEN tip ELSE 0 END), 0)::numeric(12,2)::text AS total_tips,
      COALESCE(SUM(CASE WHEN is_voided = false AND payment_method = 'CASH' THEN amount + tip ELSE 0 END), 0)::numeric(12,2)::text AS cash_collected,
      COALESCE(SUM(CASE WHEN is_voided = false AND payment_method = 'CARD' THEN amount + tip ELSE 0 END), 0)::numeric(12,2)::text AS card_collected,
      COALESCE(SUM(CASE WHEN is_voided = false THEN amount + tip ELSE 0 END), 0)::numeric(12,2)::text AS grand_total,
      COUNT(*) FILTER (WHERE is_voided = false)::int AS customer_count,
      COUNT(*) FILTER (WHERE is_voided = true)::int AS voided_count
    FROM entries
    WHERE created_at >= ${startUtc} AND created_at < ${endUtc}
  `);

  const perBarberRes = await db.execute<{
    barber_id: number;
    name: string;
    counter_no: number;
    customers: number;
    cash: string;
    card: string;
    cash_tips: string;
    card_tips: string;
  }>(sql`
    SELECT
      b.id AS barber_id,
      b.name,
      b.counter_no,
      COUNT(e.id) FILTER (WHERE e.id IS NOT NULL AND e.is_voided = false)::int AS customers,
      COALESCE(SUM(CASE WHEN e.is_voided = false AND e.payment_method = 'CASH' THEN e.amount ELSE 0 END), 0)::numeric(12,2)::text AS cash,
      COALESCE(SUM(CASE WHEN e.is_voided = false AND e.payment_method = 'CARD' THEN e.amount ELSE 0 END), 0)::numeric(12,2)::text AS card,
      COALESCE(SUM(CASE WHEN e.is_voided = false AND e.payment_method = 'CASH' THEN e.tip ELSE 0 END), 0)::numeric(12,2)::text AS cash_tips,
      COALESCE(SUM(CASE WHEN e.is_voided = false AND e.payment_method = 'CARD' THEN e.tip ELSE 0 END), 0)::numeric(12,2)::text AS card_tips
    FROM barbers b
    LEFT JOIN entries e
      ON e.barber_id = b.id
     AND e.created_at >= ${startUtc}
     AND e.created_at < ${endUtc}
    GROUP BY b.id, b.name, b.counter_no, b.is_active
    HAVING b.is_active = true OR COUNT(e.id) > 0
    ORDER BY b.counter_no ASC
  `);

  const t = totalsRes.rows[0];
  return c.json({
    date,
    todayDubai: todayDubai ?? date,
    timezone: SHOP_TIMEZONE,
    updatedDubaiTime: formatDubaiTime(serverNow),
    totals: {
      cash: normalizeMoneyString(t?.cash ?? '0.00'),
      card: normalizeMoneyString(t?.card ?? '0.00'),
      cashCollected: normalizeMoneyString(t?.cash_collected ?? '0.00'),
      cardCollected: normalizeMoneyString(t?.card_collected ?? '0.00'),
      grandTotal: normalizeMoneyString(t?.grand_total ?? '0.00'),
      cashTips: normalizeMoneyString(t?.cash_tips ?? '0.00'),
      cardTips: normalizeMoneyString(t?.card_tips ?? '0.00'),
      totalTips: normalizeMoneyString(t?.total_tips ?? '0.00'),
      customerCount: t?.customer_count ?? 0,
    },
    voidedCount: t?.voided_count ?? 0,
    perBarber: perBarberRes.rows.map((r) => ({
      barberId: r.barber_id,
      name: r.name,
      counterNo: r.counter_no,
      customers: r.customers,
      cash: normalizeMoneyString(r.cash),
      card: normalizeMoneyString(r.card),
      cashTips: normalizeMoneyString(r.cash_tips),
      cardTips: normalizeMoneyString(r.card_tips),
    })),
  });
});

adminRoutes.get('/ledger', async (c) => {
  const fromQuery = c.req.query('from');
  const toQuery = c.req.query('to');
  const barberIdQuery = c.req.query('barberId');
  const counterNoQuery = c.req.query('counterNo');
  const paymentMethodQuery = c.req.query('paymentMethod');
  const includeVoidedQuery = c.req.query('includeVoided');
  const cursorQuery = c.req.query('cursor');
  const limitQuery = c.req.query('limit');

  const { startUtc, endUtc } = parseDubaiLedgerRange(fromQuery, toQuery);

  let limit = 50;
  if (limitQuery !== undefined && limitQuery !== '') {
    limit = parseIntParam(limitQuery, 'limit');
    if (limit > 200) {
      throw new AppError(400, 'INVALID_PARAM', 'limit must be at most 200');
    }
  }

  const conditions: SQL[] = [];
  if (startUtc) conditions.push(gte(entries.createdAt, startUtc));
  if (endUtc) conditions.push(lt(entries.createdAt, endUtc));

  if (barberIdQuery !== undefined && barberIdQuery !== '') {
    conditions.push(eq(entries.barberId, parseIntParam(barberIdQuery, 'barberId')));
  }
  if (counterNoQuery !== undefined && counterNoQuery !== '') {
    conditions.push(eq(entries.counterNo, parseIntParam(counterNoQuery, 'counterNo')));
  }
  if (paymentMethodQuery !== undefined && paymentMethodQuery !== '') {
    const parsedMethod = PaymentMethodSchema.safeParse(paymentMethodQuery);
    if (!parsedMethod.success) {
      throw new AppError(400, 'INVALID_PARAM', 'paymentMethod must be CASH or CARD');
    }
    conditions.push(eq(entries.paymentMethod, parsedMethod.data));
  }

  if (includeVoidedQuery === 'false') {
    conditions.push(eq(entries.isVoided, false));
  } else if (
    includeVoidedQuery !== undefined &&
    includeVoidedQuery !== '' &&
    includeVoidedQuery !== 'true'
  ) {
    throw new AppError(400, 'INVALID_PARAM', 'includeVoided must be true or false');
  }

  if (cursorQuery !== undefined && cursorQuery !== '') {
    const cursor = decodeCursor(cursorQuery);
    const cursorDate = new Date(cursor.createdAt);
    const keyset = or(
      lt(entries.createdAt, cursorDate),
      and(eq(entries.createdAt, cursorDate), lt(entries.id, cursor.id)),
    );
    if (keyset) {
      conditions.push(keyset);
    }
  }

  const db = getDb();
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select({
      id: entries.id,
      createdAt: entries.createdAt,
      counterNo: entries.counterNo,
      barberId: entries.barberId,
      barberName: barbers.name,
      services: entries.services,
      paymentMethod: entries.paymentMethod,
      amount: entries.amount,
      tip: entries.tip,
      editedAt: entries.editedAt,
      editCount: entries.editCount,
      isVoided: entries.isVoided,
      voidedAt: entries.voidedAt,
    })
    .from(entries)
    .innerJoin(barbers, eq(entries.barberId, barbers.id))
    .where(whereClause)
    .orderBy(desc(entries.createdAt), desc(entries.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;
  const lastRow = pageRows[pageRows.length - 1];
  const nextCursor =
    hasMore && lastRow
      ? encodeCursor({ createdAt: lastRow.createdAt.toISOString(), id: lastRow.id })
      : null;

  return c.json({
    items: pageRows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      dubaiTime: formatDubaiTime(row.createdAt),
      counterNo: row.counterNo,
      barberId: row.barberId,
      barberName: row.barberName,
      services: row.services as EntryServiceSnapshot[],
      paymentMethod: row.paymentMethod,
      amount: normalizeMoneyString(row.amount),
      tip: normalizeMoneyString(row.tip),
      editedAt: row.editedAt ? row.editedAt.toISOString() : null,
      editedDubaiTime: row.editedAt ? formatDubaiTime(row.editedAt) : null,
      editCount: row.editCount,
      isVoided: row.isVoided,
      voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
    })),
    nextCursor,
  });
});

adminRoutes.get('/entries/:id/audit', async (c) => {
  const entryId = parseUuidParam(c.req.param('id'), 'id');
  const db = getDb();

  const [entryRow] = await db
    .select({
      id: entries.id,
      barberId: entries.barberId,
      barberName: barbers.name,
      counterNo: entries.counterNo,
      services: entries.services,
      paymentMethod: entries.paymentMethod,
      amount: entries.amount,
      tip: entries.tip,
      createdAt: entries.createdAt,
      editedAt: entries.editedAt,
      editCount: entries.editCount,
      editedByBarberId: entries.editedByBarberId,
      isVoided: entries.isVoided,
      voidedAt: entries.voidedAt,
      voidedBy: entries.voidedBy,
      idempotencyKey: entries.idempotencyKey,
    })
    .from(entries)
    .innerJoin(barbers, eq(entries.barberId, barbers.id))
    .where(eq(entries.id, entryId))
    .limit(1);

  if (!entryRow) {
    throw new AppError(404, 'ENTRY_NOT_FOUND', 'Entry not found');
  }

  let voidedByName: string | null = null;
  if (entryRow.voidedBy !== null) {
    const [voidBarber] = await db
      .select({ name: barbers.name })
      .from(barbers)
      .where(eq(barbers.id, entryRow.voidedBy))
      .limit(1);
    voidedByName = voidBarber?.name ?? null;
  }

  const auditRows = await db
    .select({
      id: entryAudit.id,
      entryId: entryAudit.entryId,
      changedAt: entryAudit.changedAt,
      changedBy: entryAudit.changedBy,
      changedByName: barbers.name,
      previous: entryAudit.previous,
    })
    .from(entryAudit)
    .leftJoin(barbers, eq(entryAudit.changedBy, barbers.id))
    .where(eq(entryAudit.entryId, entryId))
    .orderBy(desc(entryAudit.changedAt), desc(entryAudit.id));

  return c.json({
    entry: {
      id: entryRow.id,
      barberId: entryRow.barberId,
      barberName: entryRow.barberName,
      counterNo: entryRow.counterNo,
      services: entryRow.services,
      paymentMethod: entryRow.paymentMethod,
      amount: normalizeMoneyString(entryRow.amount),
      tip: normalizeMoneyString(entryRow.tip),
      createdAt: entryRow.createdAt.toISOString(),
      dubaiTime: formatDubaiTime(entryRow.createdAt),
      editedAt: entryRow.editedAt ? entryRow.editedAt.toISOString() : null,
      editedDubaiTime: entryRow.editedAt ? formatDubaiTime(entryRow.editedAt) : null,
      editCount: entryRow.editCount,
      editedByBarberId: entryRow.editedByBarberId,
      isVoided: entryRow.isVoided,
      voidedAt: entryRow.voidedAt ? entryRow.voidedAt.toISOString() : null,
      voidedDubaiTime: entryRow.voidedAt ? formatDubaiTime(entryRow.voidedAt) : null,
      voidedBy: entryRow.voidedBy,
      voidedByName,
      idempotencyKey: entryRow.idempotencyKey,
    },
    audits: auditRows.map((a) => ({
      id: a.id,
      entryId: a.entryId,
      changedAt: a.changedAt.toISOString(),
      changedDubaiTime: formatDubaiTime(a.changedAt),
      changedBy: a.changedBy,
      changedByName: a.changedByName ?? null,
      previous: a.previous,
    })),
  });
});

adminRoutes.patch('/settings/staff-pin', async (c) => {
  const rateKey = buildRateLimitKey(c, 'admin:settings:staff-pin');
  await assertNotRateLimited(rateKey);

  const { adminId } = getAdminClaims(c.get('auth'));
  const body = await parseJsonBody(c, AdminChangeStaffPinSchema);
  const db = getDb();

  const [admin] = await db
    .select()
    .from(admins)
    .where(eq(admins.id, adminId))
    .limit(1);

  if (!admin) {
    throw new AppError(401, 'UNAUTHORIZED', 'Admin account not found');
  }

  const passwordOk = await bcrypt.compare(body.currentPassword, admin.passwordHash);
  if (!passwordOk) {
    await recordFailedAttempt(rateKey);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect current password');
  }

  await resetRateLimit(rateKey);
  const pinHash = await bcrypt.hash(body.newPin, 10);

  await withTransaction(async (tx) => {
    await tx
      .insert(settings)
      .values({ key: 'staff_pin_hash', value: pinHash })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: pinHash },
      });

    await bumpTokenVersionInTx(tx, STAFF_TOKEN_VERSION_KEY);
  });

  return c.json({ ok: true });
});

adminRoutes.patch('/settings/password', async (c) => {
  const rateKey = buildRateLimitKey(c, 'admin:settings:password');
  await assertNotRateLimited(rateKey);

  const { adminId } = getAdminClaims(c.get('auth'));
  const body = await parseJsonBody(c, AdminChangePasswordSchema);
  const db = getDb();

  const [admin] = await db
    .select()
    .from(admins)
    .where(eq(admins.id, adminId))
    .limit(1);

  if (!admin) {
    throw new AppError(401, 'UNAUTHORIZED', 'Admin account not found');
  }

  const passwordOk = await bcrypt.compare(body.currentPassword, admin.passwordHash);
  if (!passwordOk) {
    await recordFailedAttempt(rateKey);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect current password');
  }

  if (body.newPassword === body.currentPassword) {
    throw new AppError(
      400,
      'SAME_PASSWORD',
      'New password must be different from the current password',
    );
  }

  await resetRateLimit(rateKey);
  const nextPasswordHash = await bcrypt.hash(body.newPassword, 12);

  const nextAdminVersion = await withTransaction(async (tx) => {
    await tx
      .update(admins)
      .set({ passwordHash: nextPasswordHash })
      .where(eq(admins.id, adminId));

    return bumpTokenVersionInTx(tx, ADMIN_TOKEN_VERSION_KEY);
  });

  const token = await signAdminToken(admin.id, admin.email, nextAdminVersion);
  return c.json({
    token,
    role: 'admin' as const,
    expiresInSeconds: ADMIN_TOKEN_TTL_SECONDS,
    admin: {
      id: admin.id,
      email: admin.email,
    },
  });
});
