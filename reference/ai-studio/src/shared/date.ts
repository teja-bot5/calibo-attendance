const IST_TZ = 'Asia/Kolkata';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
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
];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function getIstToday(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getIstNowParts(): { date: string; hours: number; minutes: number; totalMinutes: number } {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const hours = Number(parts.hour === '24' ? '0' : parts.hour);
  const minutes = Number(parts.minute);
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hours,
    minutes,
    totalMinutes: hours * 60 + minutes,
  };
}

export function getIstNowIso(): string {
  return new Date().toISOString();
}

export function parseDateParts(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function toDateStr(year: number, month: number, day: number): string {
  const dt = new Date(Date.UTC(year, month - 1, day));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string, delta: number): string {
  const { year, month, day } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  return toDateStr(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDays(fromStr: string, toStr: string): number {
  const a = parseDateParts(fromStr);
  const b = parseDateParts(toStr);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

/** Returns 0 = Sun, 1 = Mon, ..., 6 = Sat */
export function getWeekday(dateStr: string): number {
  const { year, month, day } = parseDateParts(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function listDateRange(startStr: string, endStr: string): string[] {
  if (!startStr || !endStr || startStr > endStr) return [];
  const dates: string[] = [];
  let cursor = startStr;
  while (cursor <= endStr) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export function getMonthBounds(yearMonth: string): { start: string; end: string; year: number; month: number } {
  const [y, m] = yearMonth.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    year: y,
    month: m,
    start: toDateStr(y, m, 1),
    end: toDateStr(y, m, lastDay),
  };
}

export function getIstYearMonth(dateStr?: string): string {
  const d = dateStr || getIstToday();
  return d.slice(0, 7);
}

/** Formats YYYY-MM-DD as "Tue 8 Dec" */
export function formatShortDate(dateStr: string): string {
  if (!dateStr) return '—';
  const { year, month, day } = parseDateParts(dateStr);
  const wd = WEEKDAYS_SHORT[getWeekday(dateStr)];
  return `${wd} ${day} ${MONTHS_SHORT[month - 1]}`;
}

/** Formats YYYY-MM-DD as "8 Dec 2026" */
export function formatDateWithYear(dateStr: string): string {
  if (!dateStr) return '—';
  const { year, month, day } = parseDateParts(dateStr);
  return `${day} ${MONTHS_SHORT[month - 1]} ${year}`;
}

/** Formats YYYY-MM-DD as "Saturday, 5 December" */
export function formatHeaderDate(dateStr: string): string {
  if (!dateStr) return '—';
  const { month, day } = parseDateParts(dateStr);
  const wd = WEEKDAYS_FULL[getWeekday(dateStr)];
  return `${wd}, ${day} ${MONTHS_FULL[month - 1]}`;
}

/** Formats YYYY-MM as "December 2026" */
export function formatMonthYear(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  return `${MONTHS_FULL[m - 1]} ${y}`;
}

/** Formats ISO timestamp in IST as "9:42 AM" */
export function formatIstTime(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

/** Formats ISO timestamp in IST as "5 Dec, 9:42 AM" */
export function formatIstDateTime(isoStr: string | null | undefined): string {
  if (!isoStr) return '—';
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TZ,
    day: 'numeric',
    month: 'short',
  }).format(dt);
  return `${datePart}, ${formatIstTime(isoStr)}`;
}

export const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  0: 'Sun',
};

export function formatWeekdaysSummary(weekdaysStr: string): string {
  const set = new Set(weekdaysStr.split(',').filter(Boolean).map(Number));
  const order = [1, 2, 3, 4, 5, 6, 0];
  const active = order.filter((d) => set.has(d));
  if (active.join(',') === '1,2,3,4,5,6') return 'Mon – Sat';
  if (active.join(',') === '1,2,3,4,5') return 'Mon – Fri';
  return active.map((d) => WEEKDAY_LABELS[d]).join(', ');
}
