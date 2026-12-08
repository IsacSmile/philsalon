import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { sql } from 'drizzle-orm';
import { SHOP_NAME, SHOP_TIMEZONE } from '@philsalon/shared';
import { getDb } from './db/client';
import { getEnv } from './lib/env';
import { AppError, sendError } from './lib/errors';
import { requireAdmin, requireStaff, type AppVariables } from './middleware/auth';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { barberRoutes } from './routes/barbers';
import { entryRoutes } from './routes/entries';
import { createServiceRoutes } from './routes/services';

export const MAX_REQUEST_BODY_BYTES = 16 * 1024;

export function buildHealthPayload(nodeEnv: string | undefined = process.env.NODE_ENV) {
  if (nodeEnv === 'production') {
    return {
      ok: true as const,
      serverTime: new Date().toISOString(),
    };
  }
  return {
    ok: true as const,
    shop: SHOP_NAME,
    timezone: SHOP_TIMEZONE,
    serverTime: new Date().toISOString(),
  };
}

export function createApp() {
  const env = getEnv();
  const app = new Hono<{ Variables: AppVariables }>();

  app.use('*', async (c, next) => {
    try {
      await next();
    } finally {
      c.header('X-Content-Type-Options', 'nosniff');
      c.header('Referrer-Policy', 'no-referrer');
    }
  });

  app.use('/auth/*', async (c, next) => {
    try {
      await next();
    } finally {
      c.header('Cache-Control', 'no-store');
    }
  });

  app.use('/admin/*', async (c, next) => {
    try {
      await next();
    } finally {
      c.header('Cache-Control', 'no-store');
    }
  });

  app.use(
    '*',
    bodyLimit({
      maxSize: MAX_REQUEST_BODY_BYTES,
      onError: (c) => sendError(c, 413, 'PAYLOAD_TOO_LARGE', 'Request body exceeds 16KB limit'),
    }),
  );

  app.use(
    '*',
    cors({
      origin: (origin) => {
        if (!origin) {
          return undefined;
        }
        return env.ALLOWED_ORIGINS.includes(origin) ? origin : undefined;
      },
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    }),
  );

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return sendError(c, err.status, err.code, err.message, err.details, err.headers);
    }
    if (process.env.NODE_ENV === 'production') {
      console.error('Unhandled API error:', err instanceof Error ? err.name : 'Error');
    } else {
      console.error('Unhandled API error:', err instanceof Error ? err.message : 'Unknown error');
    }
    return sendError(c, 500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  });

  app.notFound((c) => {
    return sendError(c, 404, 'NOT_FOUND', 'Endpoint not found');
  });

  app.get('/', (c) => {
    return c.json(buildHealthPayload(process.env.NODE_ENV));
  });

  app.get('/health', (c) => {
    return c.json(buildHealthPayload(process.env.NODE_ENV));
  });

  app.get('/health/db', async (c) => {
    try {
      const db = getDb();
      await db.execute(sql`SELECT 1`);
      return c.json({ ok: true });
    } catch {
      return c.json({ ok: false }, 503);
    }
  });

  app.route('/auth', authRoutes);
  app.route('/', barberRoutes);
  app.route('/services', createServiceRoutes(requireStaff));
  app.route('/admin/services', createServiceRoutes(requireAdmin));
  app.route('/entries', entryRoutes);
  app.route('/admin', adminRoutes);

  return app;
}

export const app = createApp();
