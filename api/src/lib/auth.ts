import { SignJWT, jwtVerify } from 'jose';
import { z } from 'zod';
import { getEnv } from './env';
import { AppError } from './errors';

export const STAFF_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
export const ADMIN_TOKEN_TTL_SECONDS = 12 * 60 * 60;

const TokenVersionClaim = z.number().int().nonnegative().optional().default(0);

const StaffClaimsSchema = z.object({
  role: z.literal('staff'),
  tv: TokenVersionClaim,
});

const BarberClaimsSchema = z.object({
  role: z.literal('barber'),
  barberId: z.number().int().positive(),
  tv: TokenVersionClaim,
});

const AdminClaimsSchema = z.object({
  role: z.literal('admin'),
  adminId: z.number().int().positive(),
  email: z.string().email(),
  tv: TokenVersionClaim,
});

export const AuthClaimsSchema = z.discriminatedUnion('role', [
  StaffClaimsSchema,
  BarberClaimsSchema,
  AdminClaimsSchema,
]);

export type AuthClaims = z.infer<typeof AuthClaimsSchema>;
export type BarberClaims = z.infer<typeof BarberClaimsSchema>;
export type AdminClaims = z.infer<typeof AdminClaimsSchema>;

function getJwtKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().JWT_SECRET);
}

export async function signStaffToken(tv = 0): Promise<string> {
  return new SignJWT({ role: 'staff', tv })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${STAFF_TOKEN_TTL_SECONDS}s`)
    .sign(getJwtKey());
}

export async function signBarberToken(barberId: number, tv = 0): Promise<string> {
  return new SignJWT({ role: 'barber', barberId, tv })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${STAFF_TOKEN_TTL_SECONDS}s`)
    .sign(getJwtKey());
}

export async function signAdminToken(
  adminId: number,
  email: string,
  tv = 0,
): Promise<string> {
  return new SignJWT({ role: 'admin', adminId, email, tv })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_TOKEN_TTL_SECONDS}s`)
    .sign(getJwtKey());
}

export async function verifyAuthToken(token: string): Promise<AuthClaims> {
  try {
    const { payload } = await jwtVerify(token, getJwtKey(), {
      algorithms: ['HS256'],
    });
    const parsed = AuthClaimsSchema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
    }
    return parsed.data;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired authentication token');
  }
}
