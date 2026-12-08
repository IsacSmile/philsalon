import { Hono } from 'hono';
import { asc, eq, or } from 'drizzle-orm';
import { CreateBarberSchema, UpdateBarberSchema } from '@philsalon/shared';
import { getDb, withTransaction } from '../db/client';
import { barbers } from '../db/schema';
import { AppError, parseIntParam, parseJsonBody } from '../lib/errors';
import { requireAdmin, requireStaff, type AppVariables } from '../middleware/auth';

function serializeBarber(row: typeof barbers.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    counterNo: row.counterNo,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export const barberRoutes = new Hono<{ Variables: AppVariables }>();

barberRoutes.get('/barbers', requireStaff, async (c) => {
  const db = getDb();
  const rows = await db
    .select()
    .from(barbers)
    .where(eq(barbers.isActive, true))
    .orderBy(asc(barbers.counterNo));

  return c.json({ items: rows.map(serializeBarber) });
});

barberRoutes.get('/admin/barbers', requireAdmin, async (c) => {
  const db = getDb();
  const rows = await db.select().from(barbers).orderBy(asc(barbers.counterNo));
  return c.json({ items: rows.map(serializeBarber) });
});

barberRoutes.post('/admin/barbers', requireAdmin, async (c) => {
  const body = await parseJsonBody(c, CreateBarberSchema);
  const db = getDb();

  const [existing] = await db
    .select({ id: barbers.id })
    .from(barbers)
    .where(eq(barbers.counterNo, body.counterNo))
    .limit(1);

  if (existing) {
    throw new AppError(409, 'COUNTER_CONFLICT', 'That counter number is already used');
  }

  try {
    const [created] = await db
      .insert(barbers)
      .values({ name: body.name, counterNo: body.counterNo })
      .returning();

    if (!created) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create barber');
    }
    return c.json(serializeBarber(created), 201);
  } catch (err) {
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
      throw new AppError(409, 'COUNTER_CONFLICT', 'That counter number is already used');
    }
    throw err;
  }
});

barberRoutes.patch('/admin/barbers/:id', requireAdmin, async (c) => {
  const id = parseIntParam(c.req.param('id'), 'id');
  const body = await parseJsonBody(c, UpdateBarberSchema);

  const updated = await withTransaction(async (tx) => {
    const lockedRows = await tx
      .select()
      .from(barbers)
      .where(or(eq(barbers.isActive, true), eq(barbers.id, id)))
      .for('update');

    const existing = lockedRows.find((r) => r.id === id);
    if (!existing) {
      throw new AppError(404, 'BARBER_NOT_FOUND', 'Barber not found');
    }

    if (body.isActive === false && existing.isActive) {
      const activeRows = lockedRows.filter((r) => r.isActive);
      if (activeRows.length <= 1) {
        throw new AppError(409, 'LAST_ACTIVE_BARBER', 'Keep at least one active barber');
      }
    }

    const updates: Partial<typeof barbers.$inferInsert> = {};
    if (body.name !== undefined) {
      updates.name = body.name;
    }
    if (body.isActive !== undefined) {
      updates.isActive = body.isActive;
    }

    if (Object.keys(updates).length === 0) {
      return existing;
    }

    const [saved] = await tx
      .update(barbers)
      .set(updates)
      .where(eq(barbers.id, id))
      .returning();

    if (!saved) {
      throw new AppError(404, 'BARBER_NOT_FOUND', 'Barber not found');
    }
    return saved;
  });

  return c.json(serializeBarber(updated));
});
