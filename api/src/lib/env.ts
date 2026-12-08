import { loadApiEnv } from '../db/loadEnv';
import { z } from 'zod';

loadApiEnv();

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ALLOWED_ORIGINS: z.string().optional().default(''),
  PORT: z.coerce.number().int().positive().optional().default(3001),
});

export interface AppEnv {
  DATABASE_URL: string;
  JWT_SECRET: string;
  ALLOWED_ORIGINS: string[];
  PORT: number;
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  const parsed = EnvSchema.safeParse({
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
    PORT: process.env.PORT,
  });

  if (!parsed.success) {
    const invalidKeys = parsed.error.issues
      .map((issue) => issue.path.join('.') || 'env')
      .filter((v, i, arr) => arr.indexOf(v) === i);
    throw new Error(`Invalid server environment configuration: ${invalidKeys.join(', ')}`);
  }

  const allowedOrigins = parsed.data.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  cachedEnv = {
    DATABASE_URL: parsed.data.DATABASE_URL,
    JWT_SECRET: parsed.data.JWT_SECRET,
    ALLOWED_ORIGINS: allowedOrigins,
    PORT: parsed.data.PORT,
  };

  return cachedEnv;
}

export function resetEnvCacheForTest(): void {
  cachedEnv = null;
}

