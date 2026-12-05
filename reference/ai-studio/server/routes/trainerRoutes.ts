import { Router } from 'express';
import { z } from 'zod';
import { DB } from '../db.ts';
import { AuthedRequest, createAuthMiddleware, requireRole } from '../auth.ts';
import { getIstToday, getIstYearMonth, getMonthBounds, listDateRange } from '../../src/shared/date.ts';
import { BatchRow, getBatchHolidays, getBatchSchedules, getWorkingDatesInRange, resolveDayStatus } from '../services/calendarService.ts';
import { assertTrainerAssigned, getBatchDayRoster, markBatchDay } from '../services/attendanceService.ts';
import { decideLeave } from '../services/leaveService.ts';
import { computeBatchStats, computeLearnerStats } from '../services/statsService.ts';
import { getBatchWiseReport, getDailyReport, getIndividualLearnerReport, getMonthlyReport } from '../services/reportService.ts';
import { buildGenericExcelBuffer, buildMonthlyExcelBuffer, toCsv } from '../services/exportService.ts';
import { notify } from '../services/notificationService.ts';

const markSchema = z.object({
  batchId: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  entries: z
    .array(
      z.object({
        learnerId: z.number().int().positive(),
        status: z.enum(['PRESENT', 'LATE', 'ABSENT']),
      })
    )
    .min(1),
});

export function createTrainerRouter(db: DB): Router {
  const router = Router();
  router.use(createAuthMiddleware(db), requireRole('TRAINER'));

  function getAssignedBatchIds(trainerId: number): number[] {
    const rows = db
      .prepare('SELECT batch_id FROM trainer_batches WHERE trainer_id = ?')
      .all(trainerId) as Array<{ batch_id: number }>;
    return rows.map((r) => r.batch_id);
  }

  // Trainer Dashboard (S18, E1)
  router.get('/dashboard', (req: AuthedRequest, res) => {
    const today = getIstToday();
    const batches = db
      .prepare(
        `SELECT b.*, tb.is_primary
         FROM trainer_batches tb JOIN batches b ON b.id = tb.batch_id
         WHERE tb.trainer_id = ?
         ORDER BY CASE WHEN b.status = 'ACTIVE' THEN 0 ELSE 1 END, tb.is_primary DESC, b.name ASC`
      )
      .all(req.user!.id) as unknown as Array<BatchRow & { is_primary: number }>;

    const batchIds = batches.map((b) => b.id);
    const activeBatches = batches.filter((b) => b.status === 'ACTIVE');

    let totalLearners = 0;
    let presentToday = 0;
    let lateToday = 0;
    let absentToday = 0;
    let onLeaveToday = 0;

    const batchCards = batches.map((b) => {
      const schedules = getBatchSchedules(db, b.id);
      const holidays = getBatchHolidays(db, b.id);
      const dayCheck = resolveDayStatus(b, schedules, holidays, today);
      const { stats, learnerCount } = computeBatchStats(db, b);
      if (b.status === 'ACTIVE') totalLearners += learnerCount;

      const todayMarks = db
        .prepare('SELECT status FROM attendance WHERE batch_id = ? AND date = ?')
        .all(b.id, today) as Array<{ status: string }>;

      if (b.status === 'ACTIVE') {
        for (const m of todayMarks) {
          if (m.status === 'PRESENT') presentToday += 1;
          else if (m.status === 'LATE') lateToday += 1;
          else if (m.status === 'ABSENT') absentToday += 1;
          else if (m.status === 'ON_LEAVE') onLeaveToday += 1;
        }
      }

      const eligibleToday = (
        db
          .prepare(
            `SELECT COUNT(*) as cnt FROM learner_batches lb JOIN users u ON u.id = lb.learner_id
             WHERE lb.batch_id = ? AND u.is_active = 1 AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
          )
          .get(b.id, today, today) as { cnt: number }
      ).cnt;

      return {
        ...b,
        isPrimary: b.is_primary === 1,
        learnerCount,
        percentage: stats.percentage,
        isWorkingToday: dayCheck.isWorking,
        markedTodayCount: todayMarks.length,
        eligibleTodayCount: eligibleToday,
        needsMarkingToday: b.status === 'ACTIVE' && dayCheck.isWorking && eligibleToday > 0 && todayMarks.length < eligibleToday,
      };
    });

    const unmarkedBatches = batchCards.filter((b) => b.needsMarkingToday);

    const pendingLeaves =
      batchIds.length > 0
        ? (db
            .prepare(
              `SELECT l.id, l.code, l.leave_type, l.from_date, l.to_date, l.reason, l.applied_at,
                      u.id as learner_id, u.name as learner_name, b.id as batch_id, b.name as batch_name
               FROM leave_applications l
               JOIN users u ON u.id = l.learner_id
               JOIN batches b ON b.id = l.batch_id
               WHERE l.status = 'PENDING' AND l.batch_id IN (${batchIds.map(() => '?').join(',')})
               ORDER BY l.from_date ASC, l.applied_at ASC`
            )
            .all(...batchIds) as Array<Record<string, unknown> & { learner_id: number; from_date: string }>)
        : [];

    res.json({
      today,
      stats: {
        assignedBatches: activeBatches.length,
        learnersCount: totalLearners,
        presentToday: presentToday + lateToday,
        presentOnlyToday: presentToday,
        lateToday,
        absentToday,
        onLeaveToday,
        pendingLeavesCount: pendingLeaves.length,
      },
      needsYou: {
        unmarkedBatches,
        pendingLeavesCount: pendingLeaves.length,
      },
      batches: batchCards,
      pendingLeaves: pendingLeaves.slice(0, 5).map((lv) => ({
        ...lv,
        isOverdue: lv.from_date <= today,
        learnerPercentage: computeLearnerStats(db, lv.learner_id).percentage,
      })),
    });
  });

  // My Assigned Batches
  router.get('/batches', (req: AuthedRequest, res) => {
    const batches = db
      .prepare(
        `SELECT b.*, tb.is_primary
         FROM trainer_batches tb JOIN batches b ON b.id = tb.batch_id
         WHERE tb.trainer_id = ?
         ORDER BY CASE WHEN b.status = 'ACTIVE' THEN 0 ELSE 1 END, b.name ASC`
      )
      .all(req.user!.id) as unknown as Array<BatchRow & { is_primary: number }>;

    res.json({
      batches: batches.map((b) => {
        const { stats, learnerCount } = computeBatchStats(db, b);
        return { ...b, isPrimary: b.is_primary === 1, learnerCount, stats };
      }),
    });
  });

  // Batch Learner List (scoped, Rule A7)
  router.get('/batches/:id', (req: AuthedRequest, res) => {
    const batchId = Number(req.params.id);
    assertTrainerAssigned(db, req.user!.id, batchId);

    const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as BatchRow | undefined;
    if (!batch) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const learners = db
      .prepare(
        `SELECT u.id, u.code, u.name, u.email, u.mobile, u.is_active, lb.start_date as joinDate
         FROM learner_batches lb JOIN users u ON u.id = lb.learner_id
         WHERE lb.batch_id = ? AND lb.end_date IS NULL
         ORDER BY u.name ASC`
      )
      .all(batchId) as Array<{ id: number; code: string; name: string; email: string; mobile: string; is_active: number; joinDate: string }>;

    const { stats } = computeBatchStats(db, batch);

    res.json({
      batch,
      stats,
      learners: learners.map((l) => ({
        ...l,
        isActive: l.is_active === 1,
        stats: computeLearnerStats(db, l.id, { batchId }),
      })),
    });
  });

  // Mark Attendance (S10, E4)
  router.get('/mark/roster', (req: AuthedRequest, res) => {
    const batchId = Number(req.query.batchId);
    const date = String(req.query.date || getIstToday());
    if (!batchId) {
      res.status(400).json({ error: 'Select a batch.' });
      return;
    }
    res.json(getBatchDayRoster(db, batchId, date, req.user!));
  });

  router.post('/mark', (req: AuthedRequest, res) => {
    const parsed = markSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance marks.' });
      return;
    }
    res.json(markBatchDay(db, parsed.data.batchId, parsed.data.date, parsed.data.entries, req.user!));
  });

  // Edge case #2: Trainer asks admin to mark an old day past edit window
  router.post('/request-admin-mark', (req: AuthedRequest, res) => {
    const schema = z.object({
      batchId: z.number().int().positive(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      note: z.string().trim().min(3, 'Briefly explain what needs updating.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request.' });
      return;
    }
    assertTrainerAssigned(db, req.user!.id, parsed.data.batchId);
    const batch = db.prepare('SELECT name FROM batches WHERE id = ?').get(parsed.data.batchId) as { name: string } | undefined;

    db.prepare(
      `INSERT INTO admin_requests (type, requested_by, batch_id, target_date, details_json, status, created_at)
       VALUES ('OLD_DAY_MARK', ?, ?, ?, ?, 'PENDING', ?)`
    ).run(
      req.user!.id,
      parsed.data.batchId,
      parsed.data.date,
      JSON.stringify({ note: parsed.data.note }),
      new Date().toISOString()
    );

    const admins = db.prepare("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1").all() as Array<{ id: number }>;
    for (const a of admins) {
      notify(db, {
        userId: a.id,
        kind: 'OLD_DAY_MARK_REQUESTED',
        title: `Old-day edit request from ${req.user!.name}`,
        body: `${batch?.name || 'Batch'} on ${parsed.data.date}: ${parsed.data.note}`,
        link: '/admin/requests',
      });
    }
    res.json({ ok: true });
  });

  // Attendance History (S21)
  router.get('/history', (req: AuthedRequest, res) => {
    const batchId = Number(req.query.batchId);
    const yearMonth = String(req.query.month || getIstYearMonth());
    if (!batchId) {
      res.status(400).json({ error: 'Select a batch.' });
      return;
    }
    assertTrainerAssigned(db, req.user!.id, batchId);

    const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as BatchRow | undefined;
    if (!batch) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const today = getIstToday();
    const { start, end } = getMonthBounds(yearMonth);
    const effectiveEnd = end < today ? end : today;
    const workingDates = getWorkingDatesInRange(db, batch, start, effectiveEnd).reverse();

    const days = workingDates.map((d) => {
      const eligible = (
        db
          .prepare(
            `SELECT COUNT(*) as cnt FROM learner_batches lb JOIN users u ON u.id = lb.learner_id
             WHERE lb.batch_id = ? AND u.is_active = 1 AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
          )
          .get(batchId, d, d) as { cnt: number }
      ).cnt;

      const marks = db
        .prepare(
          `SELECT a.status, a.marked_at, u.name as marked_by_name
           FROM attendance a JOIN users u ON u.id = a.marked_by
           WHERE a.batch_id = ? AND a.date = ?`
        )
        .all(batchId, d) as Array<{ status: string; marked_at: string; marked_by_name: string }>;

      const present = marks.filter((m) => m.status === 'PRESENT').length;
      const late = marks.filter((m) => m.status === 'LATE').length;
      const absent = marks.filter((m) => m.status === 'ABSENT').length;
      const onLeave = marks.filter((m) => m.status === 'ON_LEAVE').length;
      const notMarked = Math.max(0, eligible - marks.length);

      return {
        date: d,
        eligible,
        present,
        late,
        absent,
        onLeave,
        notMarked,
        submitted: eligible > 0 && marks.length >= eligible,
        markedBy: marks[0]?.marked_by_name ?? null,
        markedAt: marks[0]?.marked_at ?? null,
      };
    });

    res.json({ batch, yearMonth, days });
  });

  // Leave Requests & Detail (scoped to trainer's batches)
  router.get('/leaves', (req: AuthedRequest, res) => {
    const batchIds = getAssignedBatchIds(req.user!.id);
    const today = getIstToday();
    if (batchIds.length === 0) {
      res.json({ leaves: [], counts: { PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 } });
      return;
    }

    const status = String(req.query.status || 'PENDING');
    const filterBatchId = req.query.batchId ? Number(req.query.batchId) : null;

    const rows = db
      .prepare(
        `SELECT l.id, l.code, l.learner_id, l.batch_id, l.leave_type, l.from_date, l.to_date, l.reason,
                l.document_name, l.status, l.applied_at, l.decided_at, l.remarks,
                u.name as learner_name, u.code as learner_code, b.name as batch_name, d.name as decided_by_name
         FROM leave_applications l
         JOIN users u ON u.id = l.learner_id
         JOIN batches b ON b.id = l.batch_id
         LEFT JOIN users d ON d.id = l.decided_by
         WHERE l.batch_id IN (${batchIds.map(() => '?').join(',')})
         ORDER BY CASE WHEN l.status = 'PENDING' THEN 0 ELSE 1 END, l.applied_at DESC`
      )
      .all(...batchIds) as Array<Record<string, unknown> & { id: number; learner_id: number; batch_id: number; status: string; from_date: string }>;

    const counts = {
      PENDING: rows.filter((r) => r.status === 'PENDING').length,
      APPROVED: rows.filter((r) => r.status === 'APPROVED').length,
      REJECTED: rows.filter((r) => r.status === 'REJECTED').length,
      CANCELLED: rows.filter((r) => r.status === 'CANCELLED' || r.status === 'REVOKED').length,
    };

    const filtered = rows.filter((r) => {
      if (status !== 'ALL' && r.status !== status) return false;
      if (filterBatchId && r.batch_id !== filterBatchId) return false;
      return true;
    });

    res.json({
      leaves: filtered.map((r) => ({
        ...r,
        hasDocument: Boolean(r.document_name),
        isOverdue: r.status === 'PENDING' && r.from_date <= today,
        learnerStats: computeLearnerStats(db, r.learner_id),
      })),
      counts,
    });
  });

  router.get('/leaves/:id', (req: AuthedRequest, res) => {
    const leaveId = Number(req.params.id);
    const leave = db
      .prepare(
        `SELECT l.*, u.name as learner_name, u.code as learner_code, u.email as learner_email,
                b.name as batch_name, b.code as batch_code, b.start_date as batch_start, b.end_date as batch_end,
                d.name as decided_by_name
         FROM leave_applications l
         JOIN users u ON u.id = l.learner_id
         JOIN batches b ON b.id = l.batch_id
         LEFT JOIN users d ON d.id = l.decided_by
         WHERE l.id = ?`
      )
      .get(leaveId) as (Record<string, unknown> & { learner_id: number; batch_id: number; from_date: string; to_date: string; batch_start: string; batch_end: string }) | undefined;

    if (!leave) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    assertTrainerAssigned(db, req.user!.id, leave.batch_id);

    const { document_data: _omitted, ...safeLeave } = leave;
    const learnerStats = computeLearnerStats(db, leave.learner_id);
    const pastLeaves = db
      .prepare(
        'SELECT id, code, leave_type, from_date, to_date, status, remarks FROM leave_applications WHERE learner_id = ? AND id != ? ORDER BY applied_at DESC LIMIT 3'
      )
      .all(leave.learner_id, leaveId);

    const schedules = getBatchSchedules(db, leave.batch_id);
    const holidays = getBatchHolidays(db, leave.batch_id);
    const workingDaysCount = listDateRange(leave.from_date, leave.to_date).filter(
      (d) => resolveDayStatus({ start_date: leave.batch_start, end_date: leave.batch_end }, schedules, holidays, d).isWorking
    ).length;

    res.json({
      leave: { ...safeLeave, hasDocument: Boolean(leave.document_name), workingDaysCount },
      learnerStats,
      pastLeaves,
    });
  });

  router.post('/leaves/:id/decide', (req: AuthedRequest, res) => {
    const leaveId = Number(req.params.id);
    const schema = z.object({
      decision: z.enum(['APPROVED', 'REJECTED']),
      remarks: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid decision payload.' });
      return;
    }
    res.json(decideLeave(db, leaveId, parsed.data.decision, parsed.data.remarks, req.user!));
  });

  // Trainer Reports (own batches only, Rule A7)
  router.get('/reports/daily', (req: AuthedRequest, res) => {
    const batchId = Number(req.query.batchId);
    assertTrainerAssigned(db, req.user!.id, batchId);
    res.json(getDailyReport(db, batchId, String(req.query.date || getIstToday())));
  });

  router.get('/reports/monthly', (req: AuthedRequest, res) => {
    const batchId = Number(req.query.batchId);
    assertTrainerAssigned(db, req.user!.id, batchId);
    res.json(getMonthlyReport(db, batchId, String(req.query.month || getIstYearMonth())));
  });

  router.get('/reports/batches', (req: AuthedRequest, res) => {
    const batchIds = getAssignedBatchIds(req.user!.id);
    res.json(getBatchWiseReport(db, String(req.query.month || getIstYearMonth()), batchIds));
  });

  router.get('/reports/learner', (req: AuthedRequest, res) => {
    const learnerId = Number(req.query.learnerId);
    const batchIds = getAssignedBatchIds(req.user!.id);
    if (batchIds.length === 0) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const belongs = db
      .prepare(
        `SELECT 1 FROM learner_batches WHERE learner_id = ? AND batch_id IN (${batchIds.map(() => '?').join(',')})`
      )
      .get(learnerId, ...batchIds);
    if (!belongs) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.json(getIndividualLearnerReport(db, learnerId, req.query.month ? String(req.query.month) : undefined));
  });

  router.get('/reports/export', async (req: AuthedRequest, res) => {
    const type = String(req.query.type || 'monthly');
    const format = String(req.query.format || 'xlsx');
    const batchId = Number(req.query.batchId || 0);
    const yearMonth = String(req.query.month || getIstYearMonth());
    const date = String(req.query.date || getIstToday());
    const allowedIds = getAssignedBatchIds(req.user!.id);

    if (type === 'monthly' || type === 'daily') {
      assertTrainerAssigned(db, req.user!.id, batchId);
    }

    if (type === 'monthly') {
      const data = getMonthlyReport(db, batchId, yearMonth);
      const safeCode = data.batch.code.replace(/[^A-Za-z0-9_-]/g, '-');
      if (format === 'csv') {
        const csv = toCsv(
          ['Learner ID', 'Name', 'Working days', 'Present', 'Late', 'Absent', 'Approved leave', 'Pending', 'Countable days', 'Attendance %'],
          data.learnerRows.map((r) => [
            r.code,
            r.name,
            r.workingDays,
            r.present,
            r.late,
            r.absent,
            r.onLeave,
            r.pending,
            r.countable,
            r.percentage === null ? '—' : `${r.percentage}%`,
          ])
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="Calibo_${safeCode}_Attendance_${yearMonth}.csv"`);
        res.send(csv);
        return;
      }
      const buf = await buildMonthlyExcelBuffer({
        batchName: data.batch.name,
        batchCode: data.batch.code,
        course: data.batch.course,
        yearMonth,
        generatedBy: req.user!.name,
        unmarkedDaysCount: data.unmarkedDaysCount,
        summaryTotals: data.summaryTotals,
        learnerRows: data.learnerRows,
        dayDates: data.dayDates,
        dayGridRows: data.dayGridRows,
      });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Calibo_${safeCode}_Attendance_${yearMonth}.xlsx"`);
      res.send(buf);
      return;
    }

    if (type === 'batches') {
      const data = getBatchWiseReport(db, yearMonth, allowedIds);
      if (format === 'csv') {
        const csv = toCsv(
          ['Batch ID', 'Batch', 'Learners', 'Present', 'Late', 'Absent', 'On leave', 'Average %'],
          data.rows.map((r) => [
            r.code,
            r.name,
            r.learners,
            r.present,
            r.late,
            r.absent,
            r.onLeave,
            r.percentage === null ? '—' : `${r.percentage}%`,
          ])
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="Calibo_Trainer_Batches_${yearMonth}.csv"`);
        res.send(csv);
        return;
      }
      const buf = await buildGenericExcelBuffer(
        'My Batches Report',
        [
          { header: 'Batch ID', key: 'code', width: 14 },
          { header: 'Batch', key: 'name', width: 24 },
          { header: 'Learners', key: 'learners', width: 12 },
          { header: 'Present', key: 'present', width: 12 },
          { header: 'Late', key: 'late', width: 10 },
          { header: 'Absent', key: 'absent', width: 12 },
          { header: 'On leave', key: 'onLeave', width: 12 },
          { header: 'Average %', key: 'pct', width: 14 },
        ],
        data.rows.map((r) => ({
          code: r.code,
          name: r.name,
          learners: r.learners,
          present: r.present,
          late: r.late,
          absent: r.absent,
          onLeave: r.onLeave,
          pct: r.percentage === null ? '—' : `${r.percentage}%`,
        }))
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Calibo_Trainer_Batches_${yearMonth}.xlsx"`);
      res.send(buf);
      return;
    }

    if (type === 'daily') {
      const data = getDailyReport(db, batchId, date);
      const safeCode = data.batch.code.replace(/[^A-Za-z0-9_-]/g, '-');
      if (format === 'csv') {
        const csv = toCsv(
          ['Learner ID', 'Name', 'Status', 'Marked by', 'Marked at', 'Note'],
          data.rows.map((r) => [r.code, r.name, r.status, r.markedBy || '', r.markedAt || '', r.note || ''])
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="Calibo_Daily_${safeCode}_${date}.csv"`);
        res.send(csv);
        return;
      }
      const buf = await buildGenericExcelBuffer(
        'Daily Report',
        [
          { header: 'Learner ID', key: 'code', width: 14 },
          { header: 'Name', key: 'name', width: 26 },
          { header: 'Status', key: 'status', width: 16 },
          { header: 'Marked by', key: 'markedBy', width: 22 },
          { header: 'Note', key: 'note', width: 28 },
        ],
        data.rows.map((r) => ({ code: r.code, name: r.name, status: r.status, markedBy: r.markedBy || '—', note: r.note || '' }))
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Calibo_Daily_${safeCode}_${date}.xlsx"`);
      res.send(buf);
      return;
    }

    res.status(400).json({ error: 'Unsupported export.' });
  });

  return router;
}
