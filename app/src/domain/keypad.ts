import { PositiveMoneyStringSchema, normalizeMoneyString } from '@philsalon/shared';

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'BACK';

const MAX_INTEGER_DIGITS = 8;
const MAX_DECIMAL_DIGITS = 2;

/**
 * Pure reducer for custom AED money keypad input:
 * - Max 8 integer digits, max 2 decimals
 * - Single decimal dot
 * - No leading zeros (e.g. "0" + "5" -> "5"; "" + "." -> "0.")
 */
export function applyMoneyKey(current: string, key: KeypadKey): string {
  if (key === 'BACK') {
    return current.length > 0 ? current.slice(0, -1) : '';
  }

  if (key === '.') {
    if (current.includes('.')) {
      return current;
    }
    return current === '' ? '0.' : `${current}.`;
  }

  // Digit 0-9
  if (current.includes('.')) {
    const [, frac = ''] = current.split('.');
    if (frac.length >= MAX_DECIMAL_DIGITS) {
      return current;
    }
    return `${current}${key}`;
  }

  if (current === '0') {
    return key === '0' ? '0' : key;
  }

  if (current.length >= MAX_INTEGER_DIGITS) {
    return current;
  }

  return `${current}${key}`;
}

/**
 * Converts a keypad input string into a canonical 2-decimal API money string
 * without floating-point arithmetic.
 */
export function toApiMoneyString(raw: string, fallback = '0.00'): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') {
    return fallback;
  }
  const clean = trimmed.endsWith('.') ? trimmed.slice(0, -1) : trimmed;
  if (!clean) {
    return fallback;
  }
  return normalizeMoneyString(clean);
}

export function isPositiveMoneyInput(raw: string): boolean {
  const normalized = toApiMoneyString(raw, '0.00');
  return PositiveMoneyStringSchema.safeParse(normalized).success;
}

/**
 * Formats keypad raw string into clean input display text (without trailing-zero padding while typing).
 */
export function formatKeypadDisplay(raw: string): string {
  return raw === '' ? '0' : raw;
}

/**
 * Converts stored API "50.00" -> clean editable keypad string ("50" or "50.5" or "50.25", "0.00" -> "").
 */
export function moneyStringToEditableInput(apiMoney: string): string {
  const norm = normalizeMoneyString(apiMoney);
  if (norm === '0.00') {
    return '';
  }
  if (norm.endsWith('.00')) {
    return norm.slice(0, -3);
  }
  if (norm.endsWith('0')) {
    return norm.slice(0, -1);
  }
  return norm;
}

