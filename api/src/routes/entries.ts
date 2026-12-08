import { Hono } from 'hono';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import {
  CreateEntrySchema,
  SHOP_TIMEZONE,
  UpdateEntrySchema,
  normalizeMoneyString,
  type EntryServiceSnapshot,
} from '@philsalon/shared';
import { getDb, withTransaction } from '../db/client';
import { barbers, entries, entryAudit, services } from '../db/schema';
import { dubaiDayRange, formatDubaiTime } from '../lib/dubai';
import { AppError, parseJsonBody, parseUuidParam } from '../lib/errors';
import { getBarberClaims, requireBarber, type AppVariables } from '../middleware/auth';

function serializeEntry(row: typeof entries.$inferSelect) {
  return {
    id: row.id,
    barberId: row.barberId,
    counterNo: row.counterNo,
    services: row.services,
    paymentMethod: row.paymentMethod,
    amount: normalizeMoneyString(row.amount),
    tip: normalizeMoneyString(row.tip),
    createdAt: row.createdAt.toISOString(),
    dubaiTime: formatDubaiTime(row.createdAt),
    editedAt: row.editedAt ? row.editedAt.toISOString() : null,
    editedDubaiTime: row.editedAt ? formatDubaiTime(row.editedAt) : null,
    editCount: row.editCount,
    editedByBarberId: row.editedByBarberId,
    isVoided: row.isVoided,
    voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
    voidedBy: row.voidedBy,
    idempotencyKey: row.idempotencyKey,
  };
}

export const entryRoutes = new Hono<{ Variables: AppVariables }>();

entryRoutes.use('*', requireBarber);

entryRoutes.post('/', async (c) => {
  const { barberId } = getBarberClaims(c.get('auth'));
  const body = await parseJsonBody(c, CreateEntrySchema);
  const db = getDb();

  const amount = normalizeMoneyString(body.amount);
  const tip = normalizeMoneyString(body.tip);

  const [existingByKey] = await db
    .select()
    .from(entries)
    .where(eq(entries.idempotencyKey, body.idempotencyKey))
    .limit(1);

  if (existingByKey) {
    if (existingByKey.barberId !== barberId) {
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key belongs to another barber');
    }
    return c.json(serializeEntry(existingByKey), 200);
  }

  const [barber] = await db
    .select()
    .from(barbers)
    .where(eq(barbers.id, barberId))
    .limit(1);

  if (!barber || !barber.isActive) {
    throw new AppError(403, 'BARBER_INACTIVE', 'Barber account is inactive or missing');
  }

  const activeServices = await db
    .select({ id: services.id, name: services.name })
    .from(services)
    .where(and(inArray(services.id, body.serviceIds), eq(services.isActive, true)));

  const serviceMap = new Map(activeServices.map((s) => [s.id, s]));
  if (serviceMap.size !== body.serviceIds.length) {
    throw new AppError(400, 'INVALID_SERVICE', 'One or more selected services are inactive or invalid');
  }

  const snapshots: EntryServiceSnapshot[] = body.serviceIds.map((sid) => {
    const svc = serviceMap.get(sid)!;
    return { id: svc.id, name: svc.name };
  });

  const [inserted] = await db
    .insert(entries)
    .values({
      barberId: barber.id,
      counterNo: barber.counterNo,
      services: snapshots,
      paymentMethod: body.paymentMethod,
      amount,
      tip,
      idempotencyKey: body.idempotencyKey,
    })
    .onConflictDoNothing({ target: entries.idempotencyKey })
    .returning();

  if (inserted) {
    return c.json(serializeEntry(inserted), 201);
  }

  const [racedExisting] = await db
    .select()
    .from(entries)
    .where(eq(entries.idempotencyKey, body.idempotencyKey))
    .limit(1);

  if (!racedExisting) {
    throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create entry');
  }
  if (racedExisting.barberId !== barberId) {
    throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key belongs to another barber');
  }
  return c.json(serializeEntry(racedExisting), 200);
});

entryRoutes.get('/', async (c) => {
  const { barberId } = getBarberClaims(c.get('auth'));
  const dateQuery = c.req.query('date');
  const db = getDb();

  const todayRes = await db.execute<{ today_dubai: string }>(sql`
    SELECT to_char(now() AT TIME ZONE 'Asia/Dubai', 'YYYY-MM-DD') AS today_dubai
  `);
  const todayDubai = todayRes.rows[0]?.today_dubai;
  const { date, startUtc, endUtc } = dubaiDayRange(dateQuery ?? todayDubai);

  const rows = await db
    .select()
    .from(entries)
    .where(
      and(
        eq(entries.barberId, barberId),
        gte(entries.createdAt, startUtc),
        lt(entries.createdAt, endUtc),
      ),
    )
    .orderBy(desc(entries.createdAt), desc(entries.id));

  return c.json({
    date,
    todayDubai: todayDubai ?? date,
    timezone: SHOP_TIMEZONE,
    items: rows.map(serializeEntry),
  });
});

entryRoutes.patch('/:id', async (c) => {
  const { barberId } = getBarberClaims(c.get('auth'));
  const entryId = parseUuidParam(c.req.param('id'), 'id');
  const body = await parseJsonBody(c, UpdateEntrySchema);

  const updated = await withTransaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(entries)
      .where(eq(entries.id, entryId))
      .for('update');

    if (!existing) {
      throw new AppError(404, 'ENTRY_NOT_FOUND', 'Entry not found');
    }
    if (existing.barberId !== barberId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only edit your own entries');
    }
    if (existing.isVoided) {
      throw new AppError(409, 'ENTRY_VOIDED', 'Voided entries cannot be edited');
    }

    let nextServices: EntryServiceSnapshot[] = existing.services;
    if (body.serviceIds !== undefined) {
      const existingSvcMap = new Map(existing.services.map((s) => [s.id, s]));
      const addedIds = body.serviceIds.filter((sid) => !existingSvcMap.has(sid));

      const addedMap = new Map<number, EntryServiceSnapshot>();
      if (addedIds.length > 0) {
        const fetched = await tx
          .select({ id: services.id, name: services.name })
          .from(services)
          .where(and(inArray(services.id, addedIds), eq(services.isActive, true)));

        for (const s of fetched) {
          addedMap.set(s.id, { id: s.id, name: s.name });
        }
        if (addedMap.size !== addedIds.length) {
          throw new AppError(
            400,
            'INVALID_SERVICE',
            'One or more added services are inactive or invalid',
          );
        }
      }

      nextServices = body.serviceIds.map(
        (sid) => existingSvcMap.get(sid) ?? addedMap.get(sid)!,
      );
    }

    const nextPaymentMethod = body.paymentMethod ?? existing.paymentMethod;
    const currentAmount = normalizeMoneyString(existing.amount);
    const currentTip = normalizeMoneyString(existing.tip);
    const nextAmount = body.amount !== undefined ? normalizeMoneyString(body.amount) : currentAmount;
    const nextTip = body.tip !== undefined ? normalizeMoneyString(body.tip) : currentTip;

    const servicesUnchanged =
      nextServices.length === existing.services.length &&
      nextServices.every(
        (s, idx) =>
          s.id === existing.services[idx]?.id && s.name === existing.services[idx]?.name,
      );

    if (
      servicesUnchanged &&
      nextPaymentMethod === existing.paymentMethod &&
      nextAmount === currentAmount &&
      nextTip === currentTip
    ) {
      throw new AppError(400, 'NO_OP_EDIT', 'No changes detected');
    }

    await tx.insert(entryAudit).values({
      entryId: existing.id,
      changedBy: barberId,
      previous: {
        services: existing.services,
        payment_method: existing.paymentMethod,
        amount: currentAmount,
        tip: currentTip,
        edited_at: existing.editedAt ? existing.editedAt.toISOString() : null,
        edit_count: existing.editCount,
      },
    });

    const [saved] = await tx
      .update(entries)
      .set({
        services: nextServices,
        paymentMethod: nextPaymentMethod,
        amount: nextAmount,
        tip: nextTip,
        editedAt: sql`now()`,
        editCount: existing.editCount + 1,
        editedByBarberId: barberId,
      })
      .where(eq(entries.id, existing.id))
      .returning();

    if (!saved) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to update entry');
    }
    return saved;
  });

  return c.json(serializeEntry(updated));
});

entryRoutes.post('/:id/void', async (c) => {
  const { barberId } = getBarberClaims(c.get('auth'));
  const entryId = parseUuidParam(c.req.param('id'), 'id');

  const voided = await withTransaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(entries)
      .where(eq(entries.id, entryId))
      .for('update');

    if (!existing) {
      throw new AppError(404, 'ENTRY_NOT_FOUND', 'Entry not found');
    }
    if (existing.barberId !== barberId) {
      throw new AppError(403, 'FORBIDDEN', 'You can only void your own entries');
    }
    if (existing.isVoided) {
      return existing;
    }

    await tx.insert(entryAudit).values({
      entryId: existing.id,
      changedBy: barberId,
      previous: {
        services: existing.services,
        payment_method: existing.paymentMethod,
        amount: normalizeMoneyString(existing.amount),
        tip: normalizeMoneyString(existing.tip),
        edited_at: existing.editedAt ? existing.editedAt.toISOString() : null,
        edit_count: existing.editCount,
        is_voided: false,
      },
    });

    const [saved] = await tx
      .update(entries)
      .set({
        isVoided: true,
        voidedAt: sql`now()`,
        voidedBy: barberId,
      })
      .where(eq(entries.id, existing.id))
      .returning();

    if (!saved) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to void entry');
    }
    return saved;
  });

  return c.json(serializeEntry(voided));
});

