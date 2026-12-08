import { Hono, type MiddlewareHandler } from 'hono';
import { and, asc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import {
  CreateServiceSchema,
  ReorderServicesSchema,
  UpdateServiceSchema,
} from '@philsalon/shared';
import { getDb, withTransaction, type DbTransaction } from '../db/client';
import { services } from '../db/schema';
import { AppError, parseIntParam, parseJsonBody } from '../lib/errors';
import type { AppVariables } from '../middleware/auth';

export function serializeService(row: typeof services.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Archives a service atomically while guaranteeing at least one active service remains.
 */
export async function archiveServiceInTx(tx: DbTransaction, serviceId: number) {
  const lockedRows = await tx
    .select()
    .from(services)
    .where(or(eq(services.isActive, true), eq(services.id, serviceId)))
    .for('update');

  const target = lockedRows.find((r) => r.id === serviceId);
  if (!target) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }

  if (!target.isActive) {
    return target;
  }

  const activeRows = lockedRows.filter((r) => r.isActive);
  if (activeRows.length <= 1) {
    throw new AppError(409, 'LAST_ACTIVE_SERVICE', 'Keep at least one active service');
  }

  const [updated] = await tx
    .update(services)
    .set({ isActive: false })
    .where(eq(services.id, serviceId))
    .returning();

  if (!updated) {
    throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
  }
  return updated;
}

export function createServiceRoutes(
  guard: MiddlewareHandler<{ Variables: AppVariables }>,
) {
  const routes = new Hono<{ Variables: AppVariables }>();

  routes.use('*', guard);

  routes.get('/', async (c) => {
    const includeArchived = c.req.query('includeArchived') === 'true';
    const db = getDb();

    const rows = includeArchived
      ? await db.select().from(services).orderBy(asc(services.sortOrder), asc(services.id))
      : await db
          .select()
          .from(services)
          .where(eq(services.isActive, true))
          .orderBy(asc(services.sortOrder), asc(services.id));

    return c.json({ items: rows.map(serializeService) });
  });

  routes.post('/', async (c) => {
    const body = await parseJsonBody(c, CreateServiceSchema);
    const db = getDb();

    const [duplicate] = await db
      .select({ id: services.id })
      .from(services)
      .where(
        and(
          eq(services.isActive, true),
          sql`lower(trim(${services.name})) = lower(${body.name})`,
        ),
      )
      .limit(1);

    if (duplicate) {
      throw new AppError(
        409,
        'DUPLICATE_SERVICE',
        'A service with this name already exists',
      );
    }

    const [maxRow] = await db
      .select({ maxOrder: sql<number>`COALESCE(MAX(${services.sortOrder}), 0)::int` })
      .from(services);

    const nextOrder = (maxRow?.maxOrder ?? 0) + 1;

    const [created] = await db
      .insert(services)
      .values({
        name: body.name,
        icon: body.icon,
        sortOrder: nextOrder,
      })
      .returning();

    if (!created) {
      throw new AppError(500, 'INTERNAL_ERROR', 'Failed to create service');
    }

    return c.json(serializeService(created), 201);
  });

  routes.post('/reorder', async (c) => {
    const body = await parseJsonBody(c, ReorderServicesSchema);

    const updated = await withTransaction(async (tx) => {
      const activeRows = await tx
        .select({ id: services.id, sortOrder: services.sortOrder })
        .from(services)
        .where(and(inArray(services.id, body.orderedIds), eq(services.isActive, true)))
        .for('update');

      if (activeRows.length !== body.orderedIds.length) {
        throw new AppError(
          400,
          'INVALID_SERVICE',
          'All reordered services must exist and be active',
        );
      }

      const currentOrderById = new Map(activeRows.map((r) => [r.id, r.sortOrder]));

      for (let i = 0; i < body.orderedIds.length; i += 1) {
        const serviceId = body.orderedIds[i]!;
        const nextSortOrder = i + 1;
        if (currentOrderById.get(serviceId) !== nextSortOrder) {
          await tx
            .update(services)
            .set({ sortOrder: nextSortOrder })
            .where(eq(services.id, serviceId));
        }
      }

      return tx
        .select()
        .from(services)
        .where(eq(services.isActive, true))
        .orderBy(asc(services.sortOrder), asc(services.id));
    });

    return c.json({ items: updated.map(serializeService) });
  });

  routes.patch('/:id', async (c) => {
    const id = parseIntParam(c.req.param('id'), 'id');
    const body = await parseJsonBody(c, UpdateServiceSchema);

    const updated = await withTransaction(async (tx) => {
      if (body.isActive === false) {
        await archiveServiceInTx(tx, id);
      }

      const [existing] = await tx
        .select()
        .from(services)
        .where(eq(services.id, id))
        .for('update');

      if (!existing) {
        throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
      }

      const nextName = body.name ?? existing.name;
      const nextIsActive = body.isActive ?? existing.isActive;

      if (nextIsActive) {
        const [duplicate] = await tx
          .select({ id: services.id })
          .from(services)
          .where(
            and(
              ne(services.id, id),
              eq(services.isActive, true),
              sql`lower(trim(${services.name})) = lower(${nextName})`,
            ),
          )
          .limit(1);

        if (duplicate) {
          throw new AppError(
            409,
            'DUPLICATE_SERVICE',
            'A service with this name already exists',
          );
        }
      }

      const updates: Partial<typeof services.$inferInsert> = {};
      if (body.name !== undefined) updates.name = body.name;
      if (body.icon !== undefined) updates.icon = body.icon;
      if (body.sortOrder !== undefined) updates.sortOrder = body.sortOrder;
      if (body.isActive !== undefined) updates.isActive = body.isActive;

      if (!existing.isActive && body.isActive === true && body.sortOrder === undefined) {
        const [maxRow] = await tx
          .select({ maxOrder: sql<number>`COALESCE(MAX(${services.sortOrder}), 0)::int` })
          .from(services);
        updates.sortOrder = (maxRow?.maxOrder ?? 0) + 1;
      }

      if (Object.keys(updates).length === 0) {
        return existing;
      }

      const [saved] = await tx
        .update(services)
        .set(updates)
        .where(eq(services.id, id))
        .returning();

      if (!saved) {
        throw new AppError(404, 'SERVICE_NOT_FOUND', 'Service not found');
      }
      return saved;
    });

    return c.json(serializeService(updated));
  });

  routes.delete('/:id', async (c) => {
    const id = parseIntParam(c.req.param('id'), 'id');
    const archived = await withTransaction((tx) => archiveServiceInTx(tx, id));
    return c.json(serializeService(archived));
  });

  return routes;
}
