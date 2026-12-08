import { eq, sql } from 'drizzle-orm';
import { getDb } from './client';
import { loadApiEnv } from './loadEnv';
import { admins, barbers, services, settings } from './schema';

loadApiEnv();

async function verify() {
  const db = getDb();

  const tablesRes = await db.execute<{ table_name: string }>(sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `);

  const [barbersRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(barbers);
  const [servicesRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(services);
  const [adminsRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(admins);
  const [pinSetting] = await db
    .select({ key: settings.key })
    .from(settings)
    .where(eq(settings.key, 'staff_pin_hash'))
    .limit(1);

  const dubaiTimeRes = await db.execute<{ dubai_now: string }>(sql`
    SELECT (now() AT TIME ZONE 'Asia/Dubai')::text AS dubai_now
  `);

  const tableNames = tablesRes.rows.map((r) => r.table_name);
  const dubaiNow = dubaiTimeRes.rows[0]?.dubai_now ?? null;

  console.log(
    JSON.stringify(
      {
        tables: tableNames,
        counts: {
          barbers: barbersRow?.count ?? 0,
          services: servicesRow?.count ?? 0,
          admins: adminsRow?.count ?? 0,
        },
        staff_pin_hash_exists: Boolean(pinSetting),
        dubai_now: dubaiNow,
      },
      null,
      2,
    ),
  );
}

verify().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown verification error';
  console.error('Verify failed:', message);
  process.exit(1);
});

