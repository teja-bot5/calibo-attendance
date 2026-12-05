import { Router } from 'express';
import { z } from 'zod';
import { DB, getSettingInt } from '../db.ts';
import { AuthedRequest, createAuthMiddleware, requireRole } from '../auth.ts';
import { addDays, getIstToday, getIstYearMonth, getMonthBounds, listDateRange } from '../../src/shared/date.ts';
import { BatchRow, getBatchHolidays, getBatchSchedules, resolveDayStatus } from '../services/calendarService.ts';
import { computeLearnerStats, getLearnerAssignments } from '../services/statsService.ts';
import { applyForLeave, cancelLeave } from '../services/leaveService.ts';

const applyLeaveSchema = z.object({
  leaveType: z.enum(['FULL_DAY', 'HALF_DAY']),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters.'),
  documentName: z.string().max(200).nullable().optional(),
  documentMime: z.string().max(100).nullable().optional(),
  documentData: z.string().nullable().optional(),
  documentSize: z.number().int().nullable().optional(),
});

export function createLearnerRouter(db: DB): Router {
  const router = Router();
  router.use(createAuthMiddleware(db), requireRole('LEARNER'));

  // Learner Dashboard (S19, E2)
  router.get('/dashboard', (req: AuthedRequest, res) => {
    const today = getIstToday();
    const learnerId = req.user!.id;
    const assignments = getLearnerAssignments(db, learnerId);
    const activeBatch = assignments.find((a) => a.end_date === null) || assignments[assignments.length - 1] || null;
    const overall = computeLearnerStats(db, learnerId);

    // Today's status
    let todayStatus: {
      status: string;
      markedBy: string | null;
      markedAt: string | null;
      isWorkingDay: boolean;
      nonWorkingReason: string | null;
    } = {
      status: 'NOT_MARKED',
      markedBy: null,
      markedAt: null,
      isWorkingDay: true,
      nonWorkingReason: null,
    };

    if (activeBatch) {
      const schedules = getBatchSchedules(db, activeBatch.batch_id);
      const holidays = getBatchHolidays(db, activeBatch.batch_id);
      const dayCheck = resolveDayStatus(
        { start_date: activeBatch.batch_start, end_date: activeBatch.batch_end },
        schedules,
        holidays,
        today,
        activeBatch.start_date,
        activeBatch.end_date
      );
      const att = db
        .prepare(
          `SELECT a.status, a.marked_at, a.updated_at, m.name as marked_by_name, u.name as updated_by_name
           FROM attendance a
           JOIN users m ON m.id = a.marked_by
           LEFT JOIN users u ON u.id = a.updated_by
           WHERE a.learner_id = ? AND a.batch_id = ? AND a.date = ?`
        )
        .get(learnerId, activeBatch.batch_id, today) as
        | { status: string; marked_at: string; updated_at: string | null; marked_by_name: string; updated_by_name: string | null }
        | undefined;

      const pendingToday = db
        .prepare(
          "SELECT 1 FROM leave_applications WHERE learner_id = ? AND status = 'PENDING' AND from_date <= ? AND to_date >= ?"
        )
        .get(learnerId, today, today);

      todayStatus = {
        status: att ? att.status : !dayCheck.isWorking ? 'HOLIDAY' : pendingToday ? 'PENDING_LEAVE' : 'NOT_MARKED',
        markedBy: att ? att.updated_by_name || att.marked_by_name : null,
        markedAt: att ? att.updated_at || att.marked_at : null,
        isWorkingDay: dayCheck.isWorking,
        nonWorkingReason: dayCheck.reason,
      };
    }

    // Last 10 calendar days
    const last10Dates = listDateRange(addDays(today, -9), today);
    const attRows = db
      .prepare('SELECT date, status FROM attendance WHERE learner_id = ? AND date >= ? AND date <= ?')
      .all(learnerId, addDays(today, -9), today) as Array<{ date: string; status: string }>;
    const attMap = new Map(attRows.map((r) => [r.date, r.status]));

    const last10Days = last10Dates.map((d) => {
      const assignment = assignments.find((a) => a.start_date <= d && (!a.end_date || a.end_date >= d));
      if (!assignment) return { date: d, status: 'NON_WORKING' };
      const schedules = getBatchSchedules(db, assignment.batch_id);
      const holidays = getBatchHolidays(db, assignment.batch_id);
      const ds = resolveDayStatus(
        { start_date: assignment.batch_start, end_date: assignment.batch_end },
        schedules,
        holidays,
        d,
        assignment.start_date,
        assignment.end_date
      );
      if (!ds.isWorking) return { date: d, status: 'HOLIDAY', note: ds.reason };
      return { date: d, status: attMap.get(d) || 'NOT_MARKED' };
    });

    const pendingLeaves = db
      .prepare(
        `SELECT l.id, l.code, l.leave_type, l.from_date, l.to_date, l.status, l.applied_at, b.name as batch_name
         FROM leave_applications l JOIN batches b ON b.id = l.batch_id
         WHERE l.learner_id = ? AND l.status = 'PENDING'
         ORDER BY l.from_date ASC`
      )
      .all(learnerId);

    res.json({
      today,
      learner: req.user,
      activeBatch,
      stats: overall,
      todayStatus,
      last10Days,
      pendingLeaves,
    });
  });

  // My Attendance (day-by-day list)
  router.get('/attendance', (req: AuthedRequest, res) => {
    const yearMonth = req.query.month ? String(req.query.month) : getIstYearMonth();
    const { start, end } = getMonthBounds(yearMonth);
    const today = getIstToday();
    const learnerId = req.user!.id;

    const stats = computeLearnerStats(db, learnerId, { fromDate: start, toDate: end < today ? end : today });
    const rows = db
      .prepare(
        `SELECT a.date, a.status, a.marked_at, a.updated_at, b.name as batch_name,
                m.name as marked_by_name, u.name as updated_by_name, l.code as leave_code
         FROM attendance a
         JOIN batches b ON b.id = a.batch_id
         JOIN users m ON m.id = a.marked_by
         LEFT JOIN users u ON u.id = a.updated_by
         LEFT JOIN leave_applications l ON l.id = a.leave_id
         WHERE a.learner_id = ? AND a.date >= ? AND a.date <= ?
         ORDER BY a.date DESC`
      )
      .all(learnerId, start, end);

    res.json({ yearMonth, stats, rows });
  });

  // Monthly Attendance Calendar (S20, BRD 5.5)
  router.get('/calendar', (req: AuthedRequest, res) => {
    const yearMonth = String(req.query.month || getIstYearMonth());
    const { start, end } = getMonthBounds(yearMonth);
    const today = getIstToday();
    const learnerId = req.user!.id;

    const assignments = getLearnerAssignments(db, learnerId);
    const stats = computeLearnerStats(db, learnerId, { fromDate: start, toDate: end < today ? end : today });

    const attRows = db
      .prepare(
        `SELECT a.date, a.status, a.marked_at, a.updated_at, m.name as marked_by_name, u.name as updated_by_name,
                b.name as batch_name, l.code as leave_code
         FROM attendance a
         JOIN batches b ON b.id = a.batch_id
         JOIN users m ON m.id = a.marked_by
         LEFT JOIN users u ON u.id = a.updated_by
         LEFT JOIN leave_applications l ON l.id = a.leave_id
         WHERE a.learner_id = ? AND a.date >= ? AND a.date <= ?`
      )
      .all(learnerId, start, end) as Array<{
      date: string;
      status: string;
      marked_at: string;
      updated_at: string | null;
      marked_by_name: string;
      updated_by_name: string | null;
      batch_name: string;
      leave_code: string | null;
    }>;

    const attMap = new Map(attRows.map((r) => [r.date, r]));
    const pendingLeaves = db
      .prepare("SELECT code, from_date, to_date FROM leave_applications WHERE learner_id = ? AND status = 'PENDING'")
      .all(learnerId) as Array<{ code: string; from_date: string; to_date: string }>;

    const days = listDateRange(start, end).map((d) => {
      const assignment = assignments.find((a) => a.start_date <= d && (!a.end_date || a.end_date >= d));
      if (!assignment) {
        return { date: d, status: 'OUTSIDE_BATCH', batchName: null, reason: 'Not enrolled on this date' };
      }
      const schedules = getBatchSchedules(db, assignment.batch_id);
      const holidays = getBatchHolidays(db, assignment.batch_id);
      const ds = resolveDayStatus(
        { start_date: assignment.batch_start, end_date: assignment.batch_end },
        schedules,
        holidays,
        d,
        assignment.start_date,
        assignment.end_date
      );

      if (!ds.isWorking) {
        return { date: d, status: 'HOLIDAY', batchName: assignment.batch_name, reason: ds.reason };
      }

      const att = attMap.get(d);
      if (att) {
        return {
          date: d,
          status: att.status,
          batchName: att.batch_name,
          markedBy: att.updated_by_name || att.marked_by_name,
          markedAt: att.updated_at || att.marked_at,
          leaveCode: att.leave_code,
          wasCorrected: Boolean(att.updated_at),
        };
      }

      const pending = pendingLeaves.find((p) => p.from_date <= d && p.to_date >= d);
      if (pending) {
        return { date: d, status: 'PENDING_LEAVE', batchName: assignment.batch_name, leaveCode: pending.code };
      }

      return {
        date: d,
        status: d <= today ? 'NOT_MARKED' : 'UPCOMING',
        batchName: assignment.batch_name,
      };
    });

    res.json({ yearMonth, today, stats, days });
  });

  // Leave context for Apply for Leave date picker (holidays, working days, past window)
  router.get('/leaves/context', (req: AuthedRequest, res) => {
    const today = getIstToday();
    const pastWindow = getSettingInt(db, 'past_leave_window_days', 2);
    const active = db
      .prepare(
        `SELECT lb.batch_id, lb.start_date, b.name as batch_name, b.start_date as batch_start, b.end_date as batch_end, b.status
         FROM learner_batches lb JOIN batches b ON b.id = lb.batch_id
         WHERE lb.learner_id = ? AND lb.end_date IS NULL`
      )
      .get(req.user!.id) as
      | { batch_id: number; start_date: string; batch_name: string; batch_start: string; batch_end: string; status: string }
      | undefined;

    if (!active) {
      res.json({ activeBatch: null, pastWindow, minDate: today });
      return;
    }

    const schedules = getBatchSchedules(db, active.batch_id);
    const holidays = getBatchHolidays(db, active.batch_id);
    const minCandidate = addDays(today, -pastWindow);
    const minDate = minCandidate > active.start_date ? minCandidate : active.start_date;

    res.json({
      activeBatch: active,
      pastWindow,
      minDate,
      maxDate: active.batch_end,
      schedules,
      holidays,
    });
  });

  // Preview working days count for selected range
  router.post('/leaves/preview-days', (req: AuthedRequest, res) => {
    const { fromDate, toDate, leaveType } = req.body || {};
    const active = db
      .prepare(
        `SELECT lb.batch_id, lb.start_date, b.start_date as batch_start, b.end_date as batch_end
         FROM learner_batches lb JOIN batches b ON b.id = lb.batch_id
         WHERE lb.learner_id = ? AND lb.end_date IS NULL`
      )
      .get(req.user!.id) as { batch_id: number; start_date: string; batch_start: string; batch_end: string } | undefined;

    if (!active || !fromDate) {
      res.json({ workingDays: 0 });
      return;
    }

    const effectiveTo = leaveType === 'HALF_DAY' ? fromDate : toDate || fromDate;
    const schedules = getBatchSchedules(db, active.batch_id);
    const holidays = getBatchHolidays(db, active.batch_id);
    const workingDates = listDateRange(fromDate, effectiveTo).filter(
      (d) =>
        resolveDayStatus(
          { start_date: active.batch_start, end_date: active.batch_end },
          schedules,
          holidays,
          d,
          active.start_date,
          null
        ).isWorking
    );
    res.json({ workingDays: workingDates.length });
  });

  router.get('/leaves', (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT l.id, l.code, l.leave_type, l.from_date, l.to_date, l.reason, l.document_name,
                l.status, l.applied_at, l.decided_at, l.remarks, l.revoked_at, l.revoke_reason,
                b.name as batch_name, d.name as decided_by_name
         FROM leave_applications l
         JOIN batches b ON b.id = l.batch_id
         LEFT JOIN users d ON d.id = l.decided_by
         WHERE l.learner_id = ?
         ORDER BY l.applied_at DESC`
      )
      .all(req.user!.id);

    res.json({ leaves: rows });
  });

  router.post('/leaves', (req: AuthedRequest, res) => {
    const parsed = applyLeaveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid leave form.' });
      return;
    }
    const result = applyForLeave(db, req.user!, parsed.data);
    res.status(201).json(result);
  });

  router.get('/leaves/:id', (req: AuthedRequest, res) => {
    const leaveId = Number(req.params.id);
    const leave = db
      .prepare(
        `SELECT l.id, l.code, l.learner_id, l.batch_id, l.leave_type, l.from_date, l.to_date, l.reason,
                l.document_name, l.document_size, l.status, l.applied_at, l.decided_at, l.remarks,
                l.revoked_at, l.revoke_reason, b.name as batch_name, b.start_date as batch_start, b.end_date as batch_end,
                d.name as decided_by_name, r.name as revoked_by_name
         FROM leave_applications l
         JOIN batches b ON b.id = l.batch_id
         LEFT JOIN users d ON d.id = l.decided_by
         LEFT JOIN users r ON r.id = l.revoked_by
         WHERE l.id = ? AND l.learner_id = ?`
      )
      .get(leaveId, req.user!.id) as (Record<string, unknown> & { batch_id: number; from_date: string; to_date: string; batch_start: string; batch_end: string }) | undefined;

    if (!leave) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const schedules = getBatchSchedules(db, leave.batch_id);
    const holidays = getBatchHolidays(db, leave.batch_id);
    const workingDaysCount = listDateRange(leave.from_date, leave.to_date).filter(
      (d) => resolveDayStatus({ start_date: leave.batch_start, end_date: leave.batch_end }, schedules, holidays, d).isWorking
    ).length;

    res.json({ leave: { ...leave, hasDocument: Boolean(leave.document_name), workingDaysCount } });
  });

  router.post('/leaves/:id/cancel', (req: AuthedRequest, res) => {
    const leaveId = Number(req.params.id);
    res.json(cancelLeave(db, leaveId, req.user!));
  });

  return router;
}
