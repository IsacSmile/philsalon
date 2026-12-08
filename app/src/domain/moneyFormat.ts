import { SHOP_CURRENCY, normalizeMoneyString } from '@philsalon/shared';

/**
 * Formats a valid money string with thousands separators (pure string math, never JS floats).
 * Example: "1250.5" -> "1,250.50"
 */
export function formatAedAmount(value: string): string {
  const normalized = normalizeMoneyString(value);
  const [whole = '0', frac = '00'] = normalized.split('.');
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${withCommas}.${frac}`;
}

export function formatAedWithCurrency(value: string): string {
  return `${SHOP_CURRENCY} ${formatAedAmount(value)}`;
}

