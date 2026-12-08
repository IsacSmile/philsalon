import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import { AdminLoginSchema, SelectBarberSchema, StaffLoginSchema } from '@philsalon/shared';
import { getDb } from '../db/client';
import { admins, barbers, settings } from '../db/schema';
import {
  ADMIN_TOKEN_TTL_SECONDS,
  STAFF_TOKEN_TTL_SECONDS,
  signAdminToken,
  signBarberToken,
  signStaffToken,
} from '../lib/auth';
import { AppError, parseJsonBody } from '../lib/errors';
import {
  assertNotRateLimited,
  buildRateLimitKey,
  recordFailedAttempt,
  resetRateLimit,
} from '../lib/rateLimit';
import { getTokenVersions } from '../lib/tokenVersion';
import { requireStaff, type AppVariables } from '../middleware/auth';

// Valid 60-character bcrypt hash used when an admin email does not exist so timing stays constant.
const DUMMY_BCRYPT_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKxGhu6Y4dJ9Q7wF2wG3tK9u8vR2eL5p6m1qS';

export const authRoutes = new Hono<{ Variables: AppVariables }>();

authRoutes.post('/staff', async (c) => {
  const rateKey = buildRateLimitKey(c, 'auth:staff');
  await assertNotRateLimited(rateKey);

  const body = await parseJsonBody(c, StaffLoginSchema);
  const db = getDb();

  const [pinRow] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, 'staff_pin_hash'))
    .limit(1);

  const valid = pinRow ? await bcrypt.compare(body.pin, pinRow.value) : false;
  if (!valid) {
    await recordFailedAttempt(rateKey);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid shop PIN');
  }

  await resetRateLimit(rateKey);
  const { staffTokenVersion } = await getTokenVersions();
  const token = await signStaffToken(staffTokenVersion);
  return c.json({
    token,
    role: 'staff' as const,
    expiresInSeconds: STAFF_TOKEN_TTL_SECONDS,
  });
});

authRoutes.post('/staff/barber', requireStaff, async (c) => {
  const rateKey = buildRateLimitKey(c, 'auth:staff:barber');
  await assertNotRateLimited(rateKey);

  const body = await parseJsonBody(c, SelectBarberSchema);
  const db = getDb();

  const [barber] = await db
    .select()
    .from(barbers)
    .where(and(eq(barbers.id, body.barberId), eq(barbers.isActive, true)))
    .limit(1);

  if (!barber) {
    await recordFailedAttempt(rateKey);
    throw new AppError(404, 'BARBER_NOT_FOUND', 'Active barber not found');
  }

  await resetRateLimit(rateKey);
  const { staffTokenVersion } = await getTokenVersions();
  const token = await signBarberToken(barber.id, staffTokenVersion);
  return c.json({
    token,
    role: 'barber' as const,
    expiresInSeconds: STAFF_TOKEN_TTL_SECONDS,
    barber: {
      id: barber.id,
      name: barber.name,
      counterNo: barber.counterNo,
      isActive: barber.isActive,
      createdAt: barber.createdAt.toISOString(),
    },
  });
});

authRoutes.post('/admin', async (c) => {
  const rateKey = buildRateLimitKey(c, 'auth:admin');
  await assertNotRateLimited(rateKey);

  const body = await parseJsonBody(c, AdminLoginSchema);
  const email = body.email.toLowerCase();
  const db = getDb();

  const [admin] = await db
    .select()
    .from(admins)
    .where(eq(admins.email, email))
    .limit(1);

  const hashToCompare = admin?.passwordHash ?? DUMMY_BCRYPT_HASH;
  const passwordOk = await bcrypt.compare(body.password, hashToCompare);

  if (!admin || !passwordOk) {
    await recordFailedAttempt(rateKey);
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  await resetRateLimit(rateKey);
  const { adminTokenVersion } = await getTokenVersions();
  const token = await signAdminToken(admin.id, admin.email, adminTokenVersion);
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
