import type { PaymentMethod } from '@philsalon/shared';
import { shiftDateString } from './dates';

export type LedgerPreset = 'today' | 'yesterday' | 'last7';

export interface LedgerFilters {
  fromDate: string | null;
  toDate: string | null;
  fromTime: string;
  toTime: string;
  barberId: number | null;
  paymentMethod: PaymentMethod | null;
  includeVoided: boolean;
}

export const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTimeHHmm(raw: string): boolean {
  return TIME_HHMM_REGEX.test(raw.trim());
}

export function applyTimeDigitKey(
  currentDigits: string,
  key: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'BACK',
): string {
  if (key === 'BACK') {
    return currentDigits.slice(0, -1);
  }
  if (currentDigits.length >= 4) {
    return currentDigits;
  }
  const next = `${currentDigits}${key}`;
  if (next.length === 1 && Number(next) > 2) return currentDigits;
  if (next.length === 2 && Number(next) > 23) return currentDigits;
  if (next.length === 3 && Number(next[2]) > 5) return currentDigits;
  return next;
}

export function formatDigitsToHHmm(digits: string): string {
  if (digits.length === 4) {
    return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
  }
  return '';
}

export function getLedgerPresetRange(
  preset: LedgerPreset,
  todayDubai: string,
): { fromDate: string; toDate: string } {
  if (preset === 'today') {
    return { fromDate: todayDubai, toDate: todayDubai };
  }
  if (preset === 'yesterday') {
    const y = shiftDateString(todayDubai, -1);
    return { fromDate: y, toDate: y };
  }
  return {
    fromDate: shiftDateString(todayDubai, -6),
    toDate: todayDubai,
  };
}

export function buildLedgerQueryParams(
  filters: LedgerFilters,
  cursor?: string | null,
  limit = 50,
): URLSearchParams {
  const params = new URLSearchParams();

  if (filters.fromDate) {
    const fromVal = isValidTimeHHmm(filters.fromTime)
      ? `${filters.fromDate}T${filters.fromTime.trim()}`
      : filters.fromDate;
    params.set('from', fromVal);
  }

  if (filters.toDate) {
    const toVal = isValidTimeHHmm(filters.toTime)
      ? `${filters.toDate}T${filters.toTime.trim()}`
      : filters.toDate;
    params.set('to', toVal);
  }

  if (filters.barberId !== null) {
    params.set('barberId', String(filters.barberId));
  }

  if (filters.paymentMethod !== null) {
    params.set('paymentMethod', filters.paymentMethod);
  }

  params.set('includeVoided', filters.includeVoided ? 'true' : 'false');
  params.set('limit', String(limit));

  if (cursor) {
    params.set('cursor', cursor);
  }

  return params;
}

