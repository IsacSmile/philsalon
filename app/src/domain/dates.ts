import { isValidCalendarDate } from '@philsalon/shared';

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  if (!isValidCalendarDate(dateStr)) {
    throw new Error(`Invalid YYYY-MM-DD date: ${dateStr}`);
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  return {
    year: Number(yStr),
    month: Number(mStr),
    day: Number(dStr),
  };
}

/**
 * Pure calendar arithmetic in UTC (completely independent of device timezone).
 */
export function shiftDateString(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canGoNextDubaiDate(selectedDate: string, todayDubai: string): boolean {
  return selectedDate < todayDubai;
}

export function stepDubaiDate(
  selectedDate: string,
  deltaDays: -1 | 1,
  todayDubai: string,
): string {
  if (deltaDays > 0 && !canGoNextDubaiDate(selectedDate, todayDubai)) {
    return selectedDate;
  }
  const next = shiftDateString(selectedDate, deltaDays);
  return next > todayDubai ? todayDubai : next;
}

export function formatDubaiDateLabel(selectedDate: string, todayDubai: string): string {
  const { year, month, day } = parseDateParts(selectedDate);
  const monthLabel = SHORT_MONTHS[month - 1] ?? '';
  const dd = String(day).padStart(2, '0');

  if (selectedDate === todayDubai) {
    return `Today · ${dd} ${monthLabel}`;
  }
  if (selectedDate === shiftDateString(todayDubai, -1)) {
    return `Yesterday · ${dd} ${monthLabel}`;
  }
  return `${dd} ${monthLabel} ${year}`;
}

