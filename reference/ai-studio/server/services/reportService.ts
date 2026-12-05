import { DB } from '../db.ts';
import { getIstToday, getMonthBounds, listDateRange } from '../../src/shared/date.ts';
import { AttendanceStatus, computeWeightedPercentage } from '../../src/shared/percentage.ts';
import { BatchRow, getBatchHolidays, getBatchSchedules, getWorkingDatesInRange, resolveDayStatus } from './calendarService.ts';
import { computeLearnerStats, getLearnerAssignments } from './statsService.ts';
import { ServiceError } from './attendanceService.ts';

export function getDailyReport(db: DB, batchId: number, date: string) {
  const batch = db
    .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at FROM batches WHERE id = ?')
    .get(batchId) as BatchRow | undefined;
  if (!batch) throw new ServiceError(404, 'Not found');

  const schedules = getBatchSchedules(db, batchId);
  const holidays = getBatchHolidays(db, batchId);
  const dayCheck = resolveDayStatus(batch, schedules, holidays, date);

  const learners = db
    .prepare(
      `SELECT u.id, u.code, u.name
       FROM learner_batches lb
       JOIN users u ON u.id = lb.learner_id
       WHERE lb.batch_id = ? AND u.role = 'LEARNER' AND u.is_active = 1
         AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)
       ORDER BY u.name ASC`
    )
    .all(batchId, date, date) as Array<{ id: number; code: string; name: string }>;

  const attRows = db
    .prepare(
      `SELECT a.learner_id, a.status, a.marked_at, a.updated_at, a.leave_id,
              m.name as marked_by_name, u.name as updated_by_name, l.code as leave_code
       FROM attendance a
       JOIN users m ON m.id = a.marked_by
       LEFT JOIN users u ON u.id = a.updated_by
       LEFT JOIN leave_applications l ON l.id = a.leave_id
       WHERE a.batch_id = ? AND a.date = ?`
    )
    .all(batchId, date) as Array<{
    learner_id: number;
    status: AttendanceStatus;
    marked_at: string;
    updated_at: string | null;
    leave_id: number | null;
    marked_by_name: string;
    updated_by_name: string | null;
    leave_code: string | null;
  }>;
  const attMap = new Map(attRows.map((r) => [r.learner_id, r]));

  const totals = { present: 0, late: 0, absent: 0, onLeave: 0, notMarked: 0, total: learners.length };
  const rows = learners.map((l) => {
    const att = attMap.get(l.id);
    if (!att) {
      if (dayCheck.isWorking) totals.notMarked += 1;
      return {
        learnerId: l.id,
        code: l.code,
        name: l.name,
        status: dayCheck.isWorking ? ('NOT_MARKED' as const) : ('NON_WORKING' as const),
        markedBy: null as string | null,
        markedAt: null as string | null,
        note: dayCheck.isWorking ? null : dayCheck.reason,
      };
    }
    if (att.status === 'PRESENT') totals.present += 1;
    else if (att.status === 'LATE') totals.late += 1;
    else if (att.status === 'ABSENT') totals.absent += 1;
    else if (att.status === 'ON_LEAVE') totals.onLeave += 1;

    const notes: string[] = [];
    if (att.leave_code) notes.push(`Leave ${att.leave_code}`);
    if (att.updated_at) notes.push(`Edited by ${att.updated_by_name || 'admin'}`);
    return {
      learnerId: l.id,
      code: l.code,
      name: l.name,
      status: att.status,
      markedBy: att.updated_by_name || att.marked_by_name,
      markedAt: att.updated_at || att.marked_at,
      note: notes.join(' · ') || null,
    };
  });

  return { batch, date, dayCheck, totals, rows, generatedAt: new Date().toISOString() };
}

export function getMonthlyReport(db: DB, batchId: number, yearMonth: string) {
  const batch = db
    .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at FROM batches WHERE id = ?')
    .get(batchId) as BatchRow | undefined;
  if (!batch) throw new ServiceError(404, 'Not found');

  const today = getIstToday();
  const { start, end } = getMonthBounds(yearMonth);
  const effectiveEnd = end < today ? end : today;

  // Include all learners who had an assignment in this batch overlapping [start, end]
  const learners = db
    .prepare(
      `SELECT DISTINCT u.id, u.code, u.name, u.is_active, lb.start_date, lb.end_date
       FROM learner_batches lb
       JOIN users u ON u.id = lb.learner_id
       WHERE lb.batch_id = ?
         AND lb.start_date <= ?
         AND (lb.end_date IS NULL OR lb.end_date >= ?)
       ORDER BY u.name ASC`
    )
    .all(batchId, end, start) as Array<{
    id: number;
    code: string;
    name: string;
    is_active: number;
    start_date: string;
    end_date: string | null;
  }>;

  const learnerRows = learners.map((l) => {
    const st = computeLearnerStats(db, l.id, { batchId, fromDate: start, toDate: effectiveEnd });
    return {
      learnerId: l.id,
      code: l.code,
      name: l.name,
      isActive: l.is_active === 1,
      transferredOut: l.end_date !== null && l.end_date < end,
      ...st,
    };
  });

  const weighted = computeWeightedPercentage(learnerRows);
  const summaryTotals = {
    learners: learnerRows.length,
    present: learnerRows.reduce((s, r) => s + r.present, 0),
    late: learnerRows.reduce((s, r) => s + r.late, 0),
    absent: learnerRows.reduce((s, r) => s + r.absent, 0),
    onLeave: learnerRows.reduce((s, r) => s + r.onLeave, 0),
    notMarked: learnerRows.reduce((s, r) => s + r.notMarked, 0),
    attended: weighted.attended,
    countable: weighted.countable,
    percentage: weighted.percentage,
  };

  // Day-by-day grid for the month
  const monthDays = listDateRange(start, end);
  const schedules = getBatchSchedules(db, batchId);
  const holidays = getBatchHolidays(db, batchId);

  const attAll = db
    .prepare('SELECT learner_id, date, status FROM attendance WHERE batch_id = ? AND date >= ? AND date <= ?')
    .all(batchId, start, end) as Array<{ learner_id: number; date: string; status: AttendanceStatus }>;

  const attLookup = new Map<string, AttendanceStatus>();
  for (const r of attAll) {
    attLookup.set(`${r.learner_id}:${r.date}`, r.status);
  }

  // Count how many past working days in this month have any unmarked learners
  const pastWorkingDates = getWorkingDatesInRange(db, batch, start, effectiveEnd);
  let unmarkedDaysCount = 0;
  for (const d of pastWorkingDates) {
    const eligibleCount = learners.filter((l) => l.start_date <= d && (!l.end_date || l.end_date >= d) && l.is_active === 1).length;
    const markedCount = attAll.filter((a) => a.date === d).length;
    if (eligibleCount > 0 && markedCount < eligibleCount) {
      unmarkedDaysCount += 1;
    }
  }

  const dayGridRows = learners.map((l) => {
    const cells: Record<string, string> = {};
    for (const d of monthDays) {
      const ds = resolveDayStatus(batch, schedules, holidays, d, l.start_date, l.end_date);
      if (!ds.isWorking) {
        cells[d] = ds.holidayName ? 'HOL' : '—';
        continue;
      }
      const st = attLookup.get(`${l.id}:${d}`);
      if (st === 'PRESENT') cells[d] = 'P';
      else if (st === 'LATE') cells[d] = 'L';
      else if (st === 'ABSENT') cells[d] = 'A';
      else if (st === 'ON_LEAVE') cells[d] = 'OL';
      else cells[d] = d <= today ? 'NM' : '—';
    }
    return { learnerId: l.id, code: l.code, name: l.name, cells };
  });

  return {
    batch,
    yearMonth,
    unmarkedDaysCount,
    summaryTotals,
    learnerRows,
    dayDates: monthDays,
    dayGridRows,
    generatedAt: new Date().toISOString(),
  };
}

export function getIndividualLearnerReport(db: DB, learnerId: number, yearMonth?: string) {
  const user = db
    .prepare("SELECT id, code, name, email, mobile, is_active FROM users WHERE id = ? AND role = 'LEARNER'")
    .get(learnerId) as { id: number; code: string; name: string; email: string; mobile: string; is_active: number } | undefined;

  if (!user) throw new ServiceError(404, 'Not found');

  const assignments = getLearnerAssignments(db, learnerId);
  const bounds = yearMonth ? getMonthBounds(yearMonth) : null;
  const overall = computeLearnerStats(db, learnerId, bounds ? { fromDate: bounds.start, toDate: bounds.end } : undefined);

  const history = db
    .prepare(
      `SELECT a.date, a.status, a.marked_at, a.updated_at, b.name as batch_name, b.code as batch_code,
              m.name as marked_by_name, u.name as updated_by_name, l.code as leave_code
       FROM attendance a
       JOIN batches b ON b.id = a.batch_id
       JOIN users m ON m.id = a.marked_by
       LEFT JOIN users u ON u.id = a.updated_by
       LEFT JOIN leave_applications l ON l.id = a.leave_id
       WHERE a.learner_id = ?
         ${bounds ? 'AND a.date >= ? AND a.date <= ?' : ''}
       ORDER BY a.date DESC`
    )
    .all(...(bounds ? [learnerId, bounds.start, bounds.end] : [learnerId])) as Array<{
    date: string;
    status: AttendanceStatus;
    marked_at: string;
    updated_at: string | null;
    batch_name: string;
    batch_code: string;
    marked_by_name: string;
    updated_by_name: string | null;
    leave_code: string | null;
  }>;

  const leaves = db
    .prepare(
      `SELECT l.id, l.code, l.leave_type, l.from_date, l.to_date, l.reason, l.status, l.applied_at, l.remarks,
              b.name as batch_name, d.name as decided_by_name
       FROM leave_applications l
       JOIN batches b ON b.id = l.batch_id
       LEFT JOIN users d ON d.id = l.decided_by
       WHERE l.learner_id = ?
       ORDER BY l.applied_at DESC`
    )
    .all(learnerId);

  const corrections = db
    .prepare(
      `SELECT al.date, al.old_status, al.new_status, al.changed_at, al.reason, c.name as changed_by_name, b.name as batch_name
       FROM attendance_audit_log al
       JOIN users c ON c.id = al.changed_by
       JOIN batches b ON b.id = al.batch_id
       WHERE al.learner_id = ? AND al.old_status IS NOT NULL
       ORDER BY al.changed_at DESC`
    )
    .all(learnerId);

  return {
    learner: { ...user, isActive: user.is_active === 1 },
    assignments,
    stats: overall,
    history,
    leaves,
    corrections,
    generatedAt: new Date().toISOString(),
  };
}

export function getBatchWiseReport(db: DB, yearMonth: string, allowedBatchIds?: number[]) {
  const { start, end } = getMonthBounds(yearMonth);
  const today = getIstToday();
  const effectiveEnd = end < today ? end : today;

  let batches = db
    .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at FROM batches ORDER BY code ASC')
    .all() as unknown as BatchRow[];

  if (allowedBatchIds) {
    const allowed = new Set(allowedBatchIds);
    batches = batches.filter((b) => allowed.has(b.id));
  }

  const rows = batches.map((b) => {
    const primaryTrainer = db
      .prepare(
        `SELECT u.name FROM trainer_batches tb
         JOIN users u ON u.id = tb.trainer_id
         WHERE tb.batch_id = ?
         ORDER BY tb.is_primary DESC, tb.assigned_at ASC LIMIT 1`
      )
      .get(b.id) as { name: string } | undefined;

    const learners = db
      .prepare(
        `SELECT DISTINCT u.id
         FROM learner_batches lb
         JOIN users u ON u.id = lb.learner_id
         WHERE lb.batch_id = ? AND u.role = 'LEARNER'
           AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
      )
      .all(b.id, end, start) as Array<{ id: number }>;

    const statsList = learners.map((l) => computeLearnerStats(db, l.id, { batchId: b.id, fromDate: start, toDate: effectiveEnd }));
    const weighted = computeWeightedPercentage(statsList);

    return {
      batchId: b.id,
      code: b.code,
      name: b.name,
      course: b.course,
      status: b.status,
      trainerName: primaryTrainer?.name || 'Unassigned',
      learners: learners.length,
      present: statsList.reduce((s, x) => s + x.present, 0),
      late: statsList.reduce((s, x) => s + x.late, 0),
      absent: statsList.reduce((s, x) => s + x.absent, 0),
      onLeave: statsList.reduce((s, x) => s + x.onLeave, 0),
      notMarked: statsList.reduce((s, x) => s + x.notMarked, 0),
      attended: weighted.attended,
      countable: weighted.countable,
      percentage: weighted.percentage,
    };
  });

  const academyWeighted = computeWeightedPercentage(rows);
  const totals = {
    learners: rows.reduce((s, r) => s + r.learners, 0),
    present: rows.reduce((s, r) => s + r.present, 0),
    late: rows.reduce((s, r) => s + r.late, 0),
    absent: rows.reduce((s, r) => s + r.absent, 0),
    onLeave: rows.reduce((s, r) => s + r.onLeave, 0),
    notMarked: rows.reduce((s, r) => s + r.notMarked, 0),
    percentage: academyWeighted.percentage,
  };

  return { yearMonth, rows, totals, generatedAt: new Date().toISOString() };
}
