import {
  DATE_STRING_REGEX,
  SHOP_TIMEZONE,
  isValidCalendarDate,
  isValidDubaiDateOrDateTime,
} from '@philsalon/shared';
import { AppError } from './errors';

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: SHOP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const dubaiTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: SHOP_TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

function getZonedParts(date: Date) {
  const parts = partsFormatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes) => {
    const val = parts.find((p) => p.type === type)?.value;
    return Number(val ?? 0);
  };
  return {
    year: lookup('year'),
    month: lookup('month'),
    day: lookup('day'),
    hour: lookup('hour'),
    minute: lookup('minute'),
    second: lookup('second'),
  };
}

function getTimeZoneOffsetMs(date: Date): number {
  const p = getZonedParts(date);
  const zonedAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
  const utcSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return zonedAsUtc - utcSeconds;
}

export function dubaiLocalToUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): Date {
  const guessMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  const offset1 = getTimeZoneOffsetMs(new Date(guessMs));
  const candidateMs = guessMs - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(candidateMs));
  if (offset2 !== offset1) {
    return new Date(guessMs - offset2);
  }
  return new Date(candidateMs);
}

export function getTodayDubaiDateString(now: Date = new Date()): string {
  const p = getZonedParts(now);
  const y = String(p.year).padStart(4, '0');
  const m = String(p.month).padStart(2, '0');
  const d = String(p.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface DubaiDayRange {
  date: string;
  startUtc: Date;
  endUtc: Date;
}

/**
 * Returns [startUtc, endUtc) for a Dubai calendar date (defaults to today in Asia/Dubai).
 */
export function dubaiDayRange(dateStr?: string): DubaiDayRange {
  const target = dateStr === undefined ? getTodayDubaiDateString() : dateStr.trim();
  if (!isValidCalendarDate(target)) {
    throw new AppError(400, 'INVALID_DATE', 'Date must be a valid YYYY-MM-DD calendar date');
  }

  const [yStr, mStr, dStr] = target.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  const startUtc = dubaiLocalToUtc(year, month, day, 0, 0, 0);
  const nextCal = new Date(Date.UTC(year, month - 1, day + 1));
  const endUtc = dubaiLocalToUtc(
    nextCal.getUTCFullYear(),
    nextCal.getUTCMonth() + 1,
    nextCal.getUTCDate(),
    0,
    0,
    0,
  );

  return { date: target, startUtc, endUtc };
}

function parseDubaiBound(value: string, isEndBound: boolean): Date {
  const trimmed = value.trim();
  if (!isValidDubaiDateOrDateTime(trimmed)) {
    throw new AppError(
      400,
      'INVALID_DATE_RANGE',
      'Date range values must be valid YYYY-MM-DD or YYYY-MM-DDTHH:mm in Asia/Dubai',
    );
  }

  if (DATE_STRING_REGEX.test(trimmed)) {
    const [yStr, mStr, dStr] = trimmed.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    const day = Number(dStr);
    if (!isEndBound) {
      return dubaiLocalToUtc(year, month, day, 0, 0, 0);
    }
    const nextCal = new Date(Date.UTC(year, month - 1, day + 1));
    return dubaiLocalToUtc(
      nextCal.getUTCFullYear(),
      nextCal.getUTCMonth() + 1,
      nextCal.getUTCDate(),
      0,
      0,
      0,
    );
  }

  const [datePart, timePart] = trimmed.split('T');
  const [yStr, mStr, dStr] = (datePart ?? '').split('-');
  const [hhStr, mmStr] = (timePart ?? '').split(':');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const hour = Number(hhStr);
  const minute = Number(mmStr);

  if (!isEndBound) {
    return dubaiLocalToUtc(year, month, day, hour, minute, 0);
  }

  const nextMin = new Date(Date.UTC(year, month - 1, day, hour, minute + 1, 0));
  return dubaiLocalToUtc(
    nextMin.getUTCFullYear(),
    nextMin.getUTCMonth() + 1,
    nextMin.getUTCDate(),
    nextMin.getUTCHours(),
    nextMin.getUTCMinutes(),
    0,
  );
}

export function parseDubaiLedgerRange(
  from?: string,
  to?: string,
): { startUtc?: Date; endUtc?: Date } {
  const startUtc = from !== undefined && from !== '' ? parseDubaiBound(from, false) : undefined;
  const endUtc = to !== undefined && to !== '' ? parseDubaiBound(to, true) : undefined;

  if (startUtc && endUtc && startUtc >= endUtc) {
    throw new AppError(400, 'INVALID_DATE_RANGE', '"from" must be before "to"');
  }

  return { startUtc, endUtc };
}

export function formatDubaiTime(date: Date): string {
  return dubaiTimeFormatter.format(date);
}

