import { neon, neonConfig, Pool } from '@neondatabase/serverless';
import { drizzle as drizzleHttp } from 'drizzle-orm/neon-http';
import { drizzle as drizzleServerless } from 'drizzle-orm/neon-serverless';
import ws from 'ws';
import { loadApiEnv } from './loadEnv';
import * as schema from './schema';

loadApiEnv();

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not set');
  }
  return url;
}

export type HttpDb = ReturnType<typeof drizzleHttp<typeof schema>>;
export type PoolDb = ReturnType<typeof drizzleServerless<typeof schema>>;
export type DbTransaction = Parameters<Parameters<PoolDb['transaction']>[0]>[0];

let cachedHttpDb: HttpDb | null = null;

export function getDb(): HttpDb {
  if (!cachedHttpDb) {
    const sql = neon(getDatabaseUrl());
    cachedHttpDb = drizzleHttp(sql, { schema });
  }
  return cachedHttpDb;
}

export async function withTransaction<T>(
  fn: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
  neonConfig.webSocketConstructor = ws;
  const pool = new Pool({ connectionString: getDatabaseUrl() });
  const poolDb = drizzleServerless(pool, { schema });
  try {
    return await poolDb.transaction(fn);
  } finally {
    await pool.end();
  }
}

