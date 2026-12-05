export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'ON_LEAVE';

export interface AttendanceStatsInput {
  /** Working dates in range (up to cutoff date, e.g. today IST, when counting unmarked) */
  workingDates: string[];
  /** Map of date -> AttendanceStatus */
  attendanceByDate: Record<string, AttendanceStatus | undefined>;
  /** Dates covered by a pending leave that don't yet have an approved leave */
  pendingLeaveDates?: Set<string>;
  /** Only dates <= todayStr count as "notMarked" */
  todayStr: string;
}

export interface AttendanceStats {
  workingDays: number;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  pending: number;
  notMarked: number;
  attended: number;
  countable: number;
  /** Percentage rounded to 1 decimal place, or null if countable === 0 (Rule P6) */
  percentage: number | null;
}

/**
 * Rule P1-P9: Single source of truth for attendance percentage across the entire app.
 * % = (Present + Late) / (Present + Late + Absent) * 100, rounded to 1 decimal place.
 * Approved leave, holidays, non-working days, pending leave, and unmarked days are left out.
 * Nothing countable yet -> null (UI renders "—", never 0%).
 */
export function computeAttendanceStats(input: AttendanceStatsInput): AttendanceStats {
  let present = 0;
  let late = 0;
  let absent = 0;
  let onLeave = 0;
  let pending = 0;
  let notMarked = 0;

  const pendingSet = input.pendingLeaveDates ?? new Set<string>();

  for (const date of input.workingDates) {
    const status = input.attendanceByDate[date];
    if (status === 'PRESENT') {
      present += 1;
    } else if (status === 'LATE') {
      late += 1;
    } else if (status === 'ABSENT') {
      absent += 1;
    } else if (status === 'ON_LEAVE') {
      onLeave += 1;
    } else if (pendingSet.has(date)) {
      pending += 1;
    } else if (date <= input.todayStr) {
      notMarked += 1;
    }
  }

  const attended = present + late;
  const countable = present + late + absent;
  const percentage = countable > 0 ? Math.round((attended / countable) * 1000) / 10 : null;

  return {
    workingDays: input.workingDates.length,
    present,
    late,
    absent,
    onLeave,
    pending,
    notMarked,
    attended,
    countable,
    percentage,
  };
}

/**
 * Rule P7: Batch and academy % = total attended / total countable (weighted by days),
 * never an unweighted average of learners' percentages.
 */
export function computeWeightedPercentage(
  items: Array<{ attended: number; countable: number }>
): { attended: number; countable: number; percentage: number | null } {
  let attended = 0;
  let countable = 0;
  for (const item of items) {
    attended += item.attended;
    countable += item.countable;
  }
  const percentage = countable > 0 ? Math.round((attended / countable) * 1000) / 10 : null;
  return { attended, countable, percentage };
}

export function formatPercentage(pct: number | null): string {
  if (pct === null || Number.isNaN(pct)) return '—';
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}
