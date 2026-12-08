import type { Context, MiddlewareHandler } from 'hono';
import { eq } from 'drizzle-orm';
import { getDb } from '../db/client';
import { barbers } from '../db/schema';
import {
  verifyAuthToken,
  type AdminClaims,
  type AuthClaims,
  type BarberClaims,
} from '../lib/auth';
import { AppError } from '../lib/errors';
import { getTokenVersions, type TokenVersions } from '../lib/tokenVersion';

export type AppVariables = {
  auth: AuthClaims;
  tokenVersions?: TokenVersions;
};

async function getRequestTokenVersions(
  c: Context<{ Variables: AppVariables }>,
): Promise<TokenVersions> {
  const cached = c.get('tokenVersions');
  if (cached) return cached;
  const fresh = await getTokenVersions();
  c.set('tokenVersions', fresh);
  return fresh;
}

function extractBearerToken(authHeader: string | undefined): string {
  if (!authHeader) {
    throw new AppError(401, 'UNAUTHORIZED', 'Missing Authorization header');
  }
  const [scheme, token] = authHeader.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid Authorization header format');
  }
  return token;
}

export const requireStaff: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const token = extractBearerToken(c.req.header('authorization'));
  const claims = await verifyAuthToken(token);
  if (claims.role !== 'staff' && claims.role !== 'barber') {
    throw new AppError(403, 'FORBIDDEN', 'Staff token required');
  }

  const versions = await getRequestTokenVersions(c);
  if ((claims.tv ?? 0) !== versions.staffTokenVersion) {
    throw new AppError(401, 'TOKEN_REVOKED', 'Session expired. Please sign in again.');
  }

  if (claims.role === 'barber') {
    const db = getDb();
    const [barber] = await db
      .select({ isActive: barbers.isActive })
      .from(barbers)
      .where(eq(barbers.id, claims.barberId))
      .limit(1);
    if (!barber || !barber.isActive) {
      throw new AppError(401, 'BARBER_INACTIVE', 'Barber account is inactive');
    }
  }

  c.set('auth', claims);
  await next();
};

export const requireBarber: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const token = extractBearerToken(c.req.header('authorization'));
  const claims = await verifyAuthToken(token);
  if (claims.role !== 'barber') {
    throw new AppError(403, 'FORBIDDEN', 'Barber token required');
  }

  const versions = await getRequestTokenVersions(c);
  if ((claims.tv ?? 0) !== versions.staffTokenVersion) {
    throw new AppError(401, 'TOKEN_REVOKED', 'Session expired. Please sign in again.');
  }

  const db = getDb();
  const [barber] = await db
    .select({ isActive: barbers.isActive })
    .from(barbers)
    .where(eq(barbers.id, claims.barberId))
    .limit(1);

  if (!barber || !barber.isActive) {
    throw new AppError(401, 'BARBER_INACTIVE', 'Barber account is inactive');
  }

  c.set('auth', claims);
  await next();
};

export const requireAdmin: MiddlewareHandler<{ Variables: AppVariables }> = async (c, next) => {
  const token = extractBearerToken(c.req.header('authorization'));
  const claims = await verifyAuthToken(token);
  if (claims.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Admin token required');
  }

  const versions = await getRequestTokenVersions(c);
  if ((claims.tv ?? 0) !== versions.adminTokenVersion) {
    throw new AppError(401, 'TOKEN_REVOKED', 'Session expired. Please sign in again.');
  }

  c.set('auth', claims);
  await next();
};

export function getBarberClaims(auth: AuthClaims): BarberClaims {
  if (auth.role !== 'barber') {
    throw new AppError(403, 'FORBIDDEN', 'Barber token required');
  }
  return auth;
}

export function getAdminClaims(auth: AuthClaims): AdminClaims {
  if (auth.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Admin token required');
  }
  return auth;
}
