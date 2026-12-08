import bcrypt from 'bcryptjs';
import { withTransaction } from './client';
import { hasConfirmFlag, loadApiEnv } from './loadEnv';
import { admins, settings } from './schema';
import {
  ADMIN_TOKEN_VERSION_KEY,
  STAFF_TOKEN_VERSION_KEY,
  bumpTokenVersionInTx,
} from '../lib/tokenVersion';

loadApiEnv();

function requireTrimmedEnv(name: string): string {
  const val = process.env[name]?.replace(/\r/g, '').trim();
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

async function setCredentials() {
  if (!hasConfirmFlag(process.argv)) {
    console.error(
      'Refusing to overwrite credentials: db:set-credentials replaces in-app credentials and revokes active sessions. Pass --confirm to proceed (e.g. npm run db:set-credentials -- --confirm).',
    );
    process.exit(1);
  }

  const adminEmail = requireTrimmedEnv('SEED_ADMIN_EMAIL').toLowerCase();
  const adminPassword = requireTrimmedEnv('SEED_ADMIN_PASSWORD');
  const staffPin = requireTrimmedEnv('SEED_STAFF_PIN');

  const [passwordHash, pinHash] = await Promise.all([
    bcrypt.hash(adminPassword, 12),
    bcrypt.hash(staffPin, 10),
  ]);

  const result = await withTransaction(async (tx) => {
    const [adminRow] = await tx
      .insert(admins)
      .values({ email: adminEmail, passwordHash })
      .onConflictDoUpdate({
        target: admins.email,
        set: { passwordHash },
      })
      .returning({ id: admins.id });

    const [pinRow] = await tx
      .insert(settings)
      .values({ key: 'staff_pin_hash', value: pinHash })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value: pinHash },
      })
      .returning({ key: settings.key });

    await bumpTokenVersionInTx(tx, STAFF_TOKEN_VERSION_KEY);
    await bumpTokenVersionInTx(tx, ADMIN_TOKEN_VERSION_KEY);

    return {
      adminUpdated: Boolean(adminRow),
      staffPinUpdated: Boolean(pinRow),
    };
  });

  console.log(`admin updated: ${result.adminUpdated}`);
  console.log(`staff pin updated: ${result.staffPinUpdated}`);
}

setCredentials().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : 'Unknown error updating credentials';
  console.error('set-credentials failed:', message);
  process.exit(1);
});
