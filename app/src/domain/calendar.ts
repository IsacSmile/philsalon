const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export interface CalendarCell {
  date: string | null;
  day: number | null;
  disabled: boolean;
}

export function parseYearMonthFromDate(dateStr: string): { year: number; month: number } {
  const [yStr, mStr] = dateStr.split('-');
  return {
    year: Number(yStr ?? 2026),
    month: Number(mStr ?? 1),
  };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function firstWeekdayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
}

export function stepMonth(
  year: number,
  month: number,
  delta: -1 | 1,
): { year: number; month: number } {
  const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
  };
}

export function canGoNextMonth(year: number, month: number, todayDubai: string): boolean {
  const today = parseYearMonthFromDate(todayDubai);
  return year < today.year || (year === today.year && month < today.month);
}

export function formatMonthTitle(year: number, month: number): string {
  const name = MONTH_NAMES[month - 1] ?? '';
  return `${name} ${year}`;
}

export function buildCalendarCells(
  year: number,
  month: number,
  todayDubai: string,
): CalendarCell[] {
  const totalDays = daysInMonth(year, month);
  const startOffset = firstWeekdayOfMonth(year, month);
  const cells: CalendarCell[] = [];

  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ date: null, day: null, disabled: true });
  }

  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');

  for (let d = 1; d <= totalDays; d += 1) {
    const dd = String(d).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    cells.push({
      date: dateStr,
      day: d,
      disabled: dateStr > todayDubai,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ date: null, day: null, disabled: true });
  }

  return cells;
}

