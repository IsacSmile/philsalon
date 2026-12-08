import bcrypt from 'bcryptjs';
import { sql } from 'drizzle-orm';
import { getDb, withTransaction } from './client';
import { loadApiEnv } from './loadEnv';
import { admins, barbers, services, settings } from './schema';

loadApiEnv();

const SEED_BARBERS = [
  { name: 'Barber 1', counterNo: 1 },
  { name: 'Barber 2', counterNo: 2 },
  { name: 'Barber 3', counterNo: 3 },
  { name: 'Barber 4', counterNo: 4 },
];

const SEED_SERVICES = [
  { name: 'Haircut', icon: 'scissors', sortOrder: 1 },
  { name: 'Beard Trim', icon: 'beard', sortOrder: 2 },
  { name: 'Shave', icon: 'razor', sortOrder: 3 },
  { name: 'Beard Maintenance', icon: 'trim', sortOrder: 4 },
  { name: 'Facial', icon: 'facial', sortOrder: 5 },
  { name: 'Massage', icon: 'massage', sortOrder: 6 },
  { name: 'Hair Wash', icon: 'water', sortOrder: 7 },
  { name: 'Hair Color', icon: 'palette', sortOrder: 8 },
  { name: 'Kids Haircut', icon: 'kids', sortOrder: 9 },
  { name: 'Head Massage', icon: 'head', sortOrder: 10 },
];

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

async function seed() {
  const adminEmail = requireEnv('SEED_ADMIN_EMAIL').toLowerCase();
  const adminPassword = requireEnv('SEED_ADMIN_PASSWORD');
  const staffPin = requireEnv('SEED_STAFF_PIN');

  const [passwordHash, pinHash] = await Promise.all([
    bcrypt.hash(adminPassword, 12),
    bcrypt.hash(staffPin, 10),
  ]);

  await withTransaction(async (tx) => {
    await tx
      .insert(barbers)
      .values(SEED_BARBERS)
      .onConflictDoNothing({ target: barbers.counterNo });

    const [serviceRow] = await tx
      .select({ serviceCount: sql<number>`count(*)::int` })
      .from(services);

    if ((serviceRow?.serviceCount ?? 0) === 0) {
      await tx.insert(services).values(SEED_SERVICES);
    }

    // Insert-only: never overwrite existing admin or staff PIN hashes on re-seed.
    // Use `npm run db:set-credentials -- --confirm` or in-app Super Admin settings to change credentials.
    await tx
      .insert(admins)
      .values({ email: adminEmail, passwordHash })
      .onConflictDoNothing({ target: admins.email });

    await tx
      .insert(settings)
      .values({ key: 'staff_pin_hash', value: pinHash })
      .onConflictDoNothing({ target: settings.key });
  });

  const db = getDb();
  const [bCount] = await db.select({ count: sql<number>`count(*)::int` }).from(barbers);
  const [sCount] = await db.select({ count: sql<number>`count(*)::int` }).from(services);
  const [aCount] = await db.select({ count: sql<number>`count(*)::int` }).from(admins);

  console.log(
    `Seed complete: barbers=${bCount?.count ?? 0}, services=${sCount?.count ?? 0}, admins=${aCount?.count ?? 0}`,
  );
}

seed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown seed error';
  console.error('Seed failed:', message);
  process.exit(1);
});
