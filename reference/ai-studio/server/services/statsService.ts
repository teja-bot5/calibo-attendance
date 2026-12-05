import { DB } from '../db.ts';
import { getIstToday, listDateRange } from '../../src/shared/date.ts';
import {
  AttendanceStats,
  AttendanceStatus,
  computeAttendanceStats,
  computeWeightedPercentage,
} from '../../src/shared/percentage.ts';
import { BatchRow, getWorkingDatesInRange } from './calendarService.ts';

export interface LearnerBatchAssignment {
  batch_id: number;
  batch_code: string;
  batch_name: string;
  course: string;
  batch_start: string;
  batch_end: string;
  batch_status: string;
  start_date: string;
  end_date: string | null;
}

export function getLearnerAssignments(db: DB, learnerId: number): LearnerBatchAssignment[] {
  return db
    .prepare(
      `SELECT lb.batch_id, b.code as batch_code, b.name as batch_name, b.course,
              b.start_date as batch_start, b.end_date as batch_end, b.status as batch_status,
              lb.start_date, lb.end_date
       FROM learner_batches lb
       JOIN batches b ON b.id = lb.batch_id
       WHERE lb.learner_id = ?
       ORDER BY lb.start_date ASC`
    )
    .all(learnerId) as unknown as LearnerBatchAssignment[];
}

export function computeLearnerStats(
  db: DB,
  learnerId: number,
  options?: { batchId?: number; fromDate?: string; toDate?: string }
): AttendanceStats {
  const today = getIstToday();
  const cutoff = options?.toDate && options.toDate < today ? options.toDate : today;
  const assignments = getLearnerAssignments(db, learnerId).filter((a) =>
    options?.batchId ? a.batch_id === options.batchId : true
  );

  let present = 0;
  let late = 0;
  let absent = 0;
  let onLeave = 0;
  let pending = 0;
  let notMarked = 0;
  let workingDays = 0;

  for (const a of assignments) {
    const start = options?.fromDate && options.fromDate > a.start_date ? options.fromDate : a.start_date;
    const endCap = [cutoff, a.batch_end, a.end_date || cutoff].sort()[0];
    if (start > endCap) continue;

    const workingDates = getWorkingDatesInRange(
      db,
      { id: a.batch_id, start_date: a.batch_start, end_date: a.batch_end },
      start,
      endCap,
      a.start_date,
      a.end_date
    );

    if (workingDates.length === 0) continue;

    const attRows = db
      .prepare('SELECT date, status FROM attendance WHERE learner_id = ? AND batch_id = ? AND date >= ? AND date <= ?')
      .all(learnerId, a.batch_id, start, endCap) as Array<{ date: string; status: AttendanceStatus }>;

    const attMap: Record<string, AttendanceStatus> = {};
    for (const r of attRows) attMap[r.date] = r.status;

    const pendingLeaves = db
      .prepare(
        "SELECT from_date, to_date FROM leave_applications WHERE learner_id = ? AND batch_id = ? AND status = 'PENDING'"
      )
      .all(learnerId, a.batch_id) as Array<{ from_date: string; to_date: string }>;

    const pendingDates = new Set<string>();
    for (const pl of pendingLeaves) {
      for (const d of listDateRange(pl.from_date, pl.to_date)) {
        pendingDates.add(d);
      }
    }

    const st = computeAttendanceStats({
      workingDates,
      attendanceByDate: attMap,
      pendingLeaveDates: pendingDates,
      todayStr: today,
    });

    workingDays += st.workingDays;
    present += st.present;
    late += st.late;
    absent += st.absent;
    onLeave += st.onLeave;
    pending += st.pending;
    notMarked += st.notMarked;
  }

  const attended = present + late;
  const countable = present + late + absent;
  const percentage = countable > 0 ? Math.round((attended / countable) * 1000) / 10 : null;

  return {
    workingDays,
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

export function computeBatchStats(
  db: DB,
  batch: BatchRow,
  options?: { fromDate?: string; toDate?: string }
): {
  stats: { attended: number; countable: number; percentage: number | null; present: number; late: number; absent: number; onLeave: number; notMarked: number; workingDays: number };
  learnerCount: number;
} {
  const today = getIstToday();
  const assignments = db
    .prepare(
      `SELECT lb.learner_id, lb.start_date, lb.end_date
       FROM learner_batches lb
       JOIN users u ON u.id = lb.learner_id
       WHERE lb.batch_id = ? AND u.role = 'LEARNER'`
    )
    .all(batch.id) as Array<{ learner_id: number; start_date: string; end_date: string | null }>;

  const activeNow = assignments.filter((a) => a.end_date === null).length;

  const perLearner: AttendanceStats[] = [];
  let present = 0;
  let late = 0;
  let absent = 0;
  let onLeave = 0;
  let notMarked = 0;

  for (const a of assignments) {
    const st = computeLearnerStats(db, a.learner_id, {
      batchId: batch.id,
      fromDate: options?.fromDate,
      toDate: options?.toDate,
    });
    perLearner.push(st);
    present += st.present;
    late += st.late;
    absent += st.absent;
    onLeave += st.onLeave;
    notMarked += st.notMarked;
  }

  const weighted = computeWeightedPercentage(perLearner);
  const workingDates = getWorkingDatesInRange(
    db,
    batch,
    options?.fromDate || batch.start_date,
    options?.toDate && options.toDate < today ? options.toDate : today
  );

  return {
    stats: {
      attended: weighted.attended,
      countable: weighted.countable,
      percentage: weighted.percentage,
      present,
      late,
      absent,
      onLeave,
      notMarked,
      workingDays: workingDates.length,
    },
    learnerCount: activeNow,
  };
}
