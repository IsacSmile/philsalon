import { inArray, sql } from 'drizzle-orm';
import { getDb, type DbTransaction } from '../db/client';
import { settings } from '../db/schema';

export const STAFF_TOKEN_VERSION_KEY = 'staff_token_version';
export const ADMIN_TOKEN_VERSION_KEY = 'admin_token_version';

export interface TokenVersions {
  staffTokenVersion: number;
  adminTokenVersion: number;
}

function parseVersion(raw: string | undefined): number {
  if (!raw) return 0;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
}

export async function getTokenVersions(): Promise<TokenVersions> {
  const db = getDb();
  const rows = await db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, [STAFF_TOKEN_VERSION_KEY, ADMIN_TOKEN_VERSION_KEY]));

  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    staffTokenVersion: parseVersion(map.get(STAFF_TOKEN_VERSION_KEY)),
    adminTokenVersion: parseVersion(map.get(ADMIN_TOKEN_VERSION_KEY)),
  };
}

export async function bumpTokenVersionInTx(
  tx: DbTransaction,
  key: typeof STAFF_TOKEN_VERSION_KEY | typeof ADMIN_TOKEN_VERSION_KEY,
): Promise<number> {
  const [row] = await tx
    .insert(settings)
    .values({ key, value: '1' })
    .onConflictDoUpdate({
      target: settings.key,
      set: {
        value: sql`((CASE WHEN ${settings.value} ~ '^\d+$' THEN ${settings.value}::int ELSE 0 END) + 1)::text`,
      },
    })
    .returning({ value: settings.value });

  return parseVersion(row?.value);
}

