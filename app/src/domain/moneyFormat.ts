import { SHOP_CURRENCY, normalizeMoneyString } from '@philsalon/shared';

function toCentsBigInt(value: string): bigint {
  const normalized = normalizeMoneyString(value);
  const [whole = '0', frac = '00'] = normalized.split('.');
  return BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2));
}

function centsBigIntToString(cents: bigint): string {
  const sign = cents < 0n ? '-' : '';
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${sign}${whole.toString()}.${frac}`;
}

/**
 * Pure decimal string addition (never JS floats).
 */
export function addMoneyStrings(...values: readonly string[]): string {
  let sum = 0n;
  for (const val of values) {
    sum += toCentsBigInt(val);
  }
  return centsBigIntToString(sum);
}

export function computeBarberCollectedTotal(row: {
  cash: string;
  card: string;
  cashTips: string;
  cardTips: string;
}): string {
  return addMoneyStrings(row.cash, row.card, row.cashTips, row.cardTips);
}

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
