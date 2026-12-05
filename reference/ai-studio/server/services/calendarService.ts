import { DB } from '../db.ts';
import { getWeekday, listDateRange } from '../../src/shared/date.ts';

export interface BatchRow {
  id: number;
  code: string;
  name: string;
  course: string;
  start_date: string;
  end_date: string;
  class_start_time: string;
  status: 'ACTIVE' | 'COMPLETED' | 'INACTIVE';
  completed_at: string | null;
}

export interface ScheduleRow {
  id: number;
  batch_id: number;
  weekdays: string;
  effective_from: string;
}

export interface HolidayRow {
  id: number;
  batch_id: number | null;
  date: string;
  name: string;
  kind: 'OFF' | 'EXTRA_CLASS';
}

export function getBatchSchedules(db: DB, batchId: number): ScheduleRow[] {
  return db
    .prepare('SELECT id, batch_id, weekdays, effective_from FROM batch_schedules WHERE batch_id = ? ORDER BY effective_from ASC')
    .all(batchId) as unknown as ScheduleRow[];
}

export function getBatchHolidays(db: DB, batchId: number): HolidayRow[] {
  return db
    .prepare('SELECT id, batch_id, date, name, kind FROM holidays WHERE batch_id IS NULL OR batch_id = ? ORDER BY date ASC')
    .all(batchId) as unknown as HolidayRow[];
}

export function getEffectiveWeekdaysOnDate(schedules: ScheduleRow[], date: string): Set<number> {
  let chosen = schedules[0]?.weekdays ?? '1,2,3,4,5,6';
  for (const s of schedules) {
    if (s.effective_from <= date) {
      chosen = s.weekdays;
    } else {
      break;
    }
  }
  return new Set(
    chosen
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
  );
}

/**
 * Rule C1: Working day = inside batch dates (and optional learner assignment dates),
 * one of that batch's working weekdays on that date, not an OFF holiday — OR an EXTRA_CLASS day.
 */
export function resolveDayStatus(
  batch: Pick<BatchRow, 'start_date' | 'end_date'>,
  schedules: ScheduleRow[],
  holidays: HolidayRow[],
  date: string,
  assignmentStart?: string,
  assignmentEnd?: string | null
): { isWorking: boolean; reason: string | null; holidayName: string | null; isExtraClass: boolean } {
  if (date < batch.start_date || date > batch.end_date) {
    return { isWorking: false, reason: 'Outside batch dates', holidayName: null, isExtraClass: false };
  }
  if (assignmentStart && date < assignmentStart) {
    return { isWorking: false, reason: 'Before learner assignment', holidayName: null, isExtraClass: false };
  }
  if (assignmentEnd && date > assignmentEnd) {
    return { isWorking: false, reason: 'After learner transfer', holidayName: null, isExtraClass: false };
  }

  // Batch-specific holiday/extra-class overrides academy-wide
  const batchHoliday = holidays.find((h) => h.batch_id !== null && h.date === date);
  const globalHoliday = holidays.find((h) => h.batch_id === null && h.date === date);
  const matchedHoliday = batchHoliday ?? globalHoliday;

  if (matchedHoliday) {
    if (matchedHoliday.kind === 'EXTRA_CLASS') {
      return { isWorking: true, reason: null, holidayName: matchedHoliday.name, isExtraClass: true };
    }
    return { isWorking: false, reason: matchedHoliday.name, holidayName: matchedHoliday.name, isExtraClass: false };
  }

  const weekday = getWeekday(date);
  const activeWeekdays = getEffectiveWeekdaysOnDate(schedules, date);
  if (!activeWeekdays.has(weekday)) {
    return { isWorking: false, reason: 'Non-working weekday', holidayName: null, isExtraClass: false };
  }

  return { isWorking: true, reason: null, holidayName: null, isExtraClass: false };
}

export function getWorkingDatesInRange(
  db: DB,
  batch: Pick<BatchRow, 'id' | 'start_date' | 'end_date'>,
  fromDate: string,
  toDate: string,
  assignmentStart?: string,
  assignmentEnd?: string | null
): string[] {
  const start = [batch.start_date, fromDate, assignmentStart || ''].filter(Boolean).sort().pop()!;
  const ends = [batch.end_date, toDate, assignmentEnd || ''].filter(Boolean).sort();
  const end = ends[0];
  if (!start || !end || start > end) return [];

  const schedules = getBatchSchedules(db, batch.id);
  const holidays = getBatchHolidays(db, batch.id);
  const days = listDateRange(start, end);
  return days.filter((d) => resolveDayStatus(batch, schedules, holidays, d, assignmentStart, assignmentEnd).isWorking);
}

/**
 * Rule C4: Count existing attendance marks that would stop counting if a day becomes non-working.
 */
export function countMarksOnDate(db: DB, batchId: number | null, date: string): number {
  if (batchId === null) {
    const row = db
      .prepare('SELECT COUNT(*) as cnt FROM attendance WHERE date = ?')
      .get(date) as { cnt: number };
    return row?.cnt ?? 0;
  }
  const row = db
    .prepare('SELECT COUNT(*) as cnt FROM attendance WHERE batch_id = ? AND date = ?')
    .get(batchId, date) as { cnt: number };
  return row?.cnt ?? 0;
}
