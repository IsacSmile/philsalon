import { STAFF_PIN_REGEX } from '@philsalon/shared';

export const BARBER_NAME_MAX_LENGTH = 40;
export const MAX_COUNTER_NO = 99;
export const ADMIN_PASSWORD_MIN_LENGTH = 10;

export function suggestNextFreeCounter(
  barbers: ReadonlyArray<{ counterNo: number }>,
): number {
  const used = new Set(barbers.map((b) => b.counterNo));
  for (let n = 1; n <= MAX_COUNTER_NO; n += 1) {
    if (!used.has(n)) {
      return n;
    }
  }
  return MAX_COUNTER_NO;
}

export function validateBarberName(name: string): {
  valid: boolean;
  trimmed: string;
  error: string | null;
} {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { valid: false, trimmed, error: 'Barber name is required' };
  }
  if (trimmed.length > BARBER_NAME_MAX_LENGTH) {
    return {
      valid: false,
      trimmed,
      error: `Name must be ${BARBER_NAME_MAX_LENGTH} characters or fewer`,
    };
  }
  return { valid: true, trimmed, error: null };
}

export function validateCounterNo(
  raw: string,
  existingCounters: ReadonlySet<number>,
): { valid: boolean; value: number | null; error: string | null } {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, value: null, error: 'Enter a counter number (1–99)' };
  }
  const num = Number(trimmed);
  if (!Number.isInteger(num) || num < 1 || num > MAX_COUNTER_NO) {
    return {
      valid: false,
      value: null,
      error: `Counter number must be between 1 and ${MAX_COUNTER_NO}`,
    };
  }
  if (existingCounters.has(num)) {
    return {
      valid: false,
      value: null,
      error: 'That counter number is already used',
    };
  }
  return { valid: true, value: num, error: null };
}

export function validateStaffPinChange(input: {
  currentPassword: string;
  newPin: string;
  confirmPin: string;
}): { valid: boolean; error: string | null } {
  if (input.currentPassword.trim().length === 0) {
    return { valid: false, error: 'Current admin password is required' };
  }
  const pin = input.newPin.trim();
  if (!STAFF_PIN_REGEX.test(pin)) {
    return { valid: false, error: 'New PIN must be 4 to 8 digits' };
  }
  if (input.confirmPin.trim() !== pin) {
    return { valid: false, error: 'PINs do not match' };
  }
  return { valid: true, error: null };
}

export function validateAdminPasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): { valid: boolean; error: string | null } {
  const curr = input.currentPassword.trim();
  const next = input.newPassword.trim();
  const confirm = input.confirmPassword.trim();

  if (curr.length === 0) {
    return { valid: false, error: 'Current password is required' };
  }
  if (next.length < ADMIN_PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: `New password must be at least ${ADMIN_PASSWORD_MIN_LENGTH} characters`,
    };
  }
  if (next === curr) {
    return {
      valid: false,
      error: 'New password must be different from current password',
    };
  }
  if (confirm !== next) {
    return { valid: false, error: 'Passwords do not match' };
  }
  return { valid: true, error: null };
}

