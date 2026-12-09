import {
  RememberedAdminCredSchema,
  RememberedStaffPinSchema,
  parseRememberedAdminCred,
  parseRememberedStaffPin,
} from '@/domain/remembered';
import {
  REMEMBERED_ADMIN_CRED_KEY,
  REMEMBERED_STAFF_PIN_KEY,
  deleteSecureItem,
  readSecureItem,
  writeSecureItem,
} from './storage';

export { parseRememberedAdminCred, parseRememberedStaffPin };

export async function readRememberedStaffPin(): Promise<string | null> {
  const raw = await readSecureItem(REMEMBERED_STAFF_PIN_KEY);
  return parseRememberedStaffPin(raw);
}

export async function saveRememberedStaffPin(pin: string): Promise<void> {
  const parsed = RememberedStaffPinSchema.safeParse({ pin });
  if (!parsed.success) return;
  await writeSecureItem(REMEMBERED_STAFF_PIN_KEY, JSON.stringify(parsed.data));
}

export async function clearRememberedStaffPin(): Promise<void> {
  await deleteSecureItem(REMEMBERED_STAFF_PIN_KEY);
}

export async function readRememberedAdminCred(): Promise<{
  email: string;
  password: string;
} | null> {
  const raw = await readSecureItem(REMEMBERED_ADMIN_CRED_KEY);
  return parseRememberedAdminCred(raw);
}

export async function saveRememberedAdminCred(cred: {
  email: string;
  password: string;
}): Promise<void> {
  const parsed = RememberedAdminCredSchema.safeParse(cred);
  if (!parsed.success) return;
  await writeSecureItem(REMEMBERED_ADMIN_CRED_KEY, JSON.stringify(parsed.data));
}

export async function clearRememberedAdminCred(): Promise<void> {
  await deleteSecureItem(REMEMBERED_ADMIN_CRED_KEY);
}
