import { Router } from 'express';
import { z } from 'zod';
import { DB } from '../db.ts';
import { AuthedRequest, createAuthMiddleware, requireRole } from '../auth.ts';
import { addDays, getIstToday, getIstYearMonth, getMonthBounds, listDateRange } from '../../src/shared/date.ts';
import { computeWeightedPercentage } from '../../src/shared/percentage.ts';
import { BatchRow, getBatchHolidays, getBatchSchedules, resolveDayStatus } from '../services/calendarService.ts';
import { getBatchDayRoster, markBatchDay } from '../services/attendanceService.ts';
import { decideLeave, revokeLeave } from '../services/leaveService.ts';
import { computeLearnerStats } from '../services/statsService.ts';
import {
  getBatchWiseReport,
  getDailyReport,
  getIndividualLearnerReport,
  getMonthlyReport,
} from '../services/reportService.ts';
import { buildGenericExcelBuffer, buildMonthlyExcelBuffer, toCsv } from '../services/exportService.ts';

const markSchema = z.object({
  batchId: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().optional(),
  entries: z
    .array(
      z.object({
        learnerId: z.number().int().positive(),
        status: z.enum(['PRESENT', 'LATE', 'ABSENT']),
      })
    )
    .min(1),
});

export function createAdminAttendanceRouter(db: DB): Router {
  const router = Router();
  router.use(createAuthMiddleware(db), requireRole('ADMIN'));

  // Admin Dashboard (S17 + E1 Needs-you)
  router.get('/dashboard', (_req, res) => {
    const today = getIstToday();
    const thisMonth = getIstYearMonth(today);
    const { start: mStart, end: mEnd } = getMonthBounds(thisMonth);
    const prevMonthDate = addDays(mStart, -1);
    const prevMonth = getIstYearMonth(prevMonthDate);
    const { start: pmStart, end: pmEnd } = getMonthBounds(prevMonth);

    const learnersCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'LEARNER' AND is_active = 1").get() as { cnt: number }
    ).cnt;
    const trainersCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'TRAINER' AND is_active = 1").get() as { cnt: number }
    ).cnt;

    const activeBatches = db
      .prepare("SELECT * FROM batches WHERE status = 'ACTIVE' ORDER BY code ASC")
      .all() as unknown as BatchRow[];

    const todayRows = db
      .prepare('SELECT batch_id, status, marked_at FROM attendance WHERE date = ?')
      .all(today) as Array<{ batch_id: number; status: string; marked_at: string }>;

    let presentToday = 0;
    let lateToday = 0;
    let absentToday = 0;
    let onLeaveToday = 0;
    for (const r of todayRows) {
      if (r.status === 'PRESENT') presentToday += 1;
      else if (r.status === 'LATE') lateToday += 1;
      else if (r.status === 'ABSENT') absentToday += 1;
      else if (r.status === 'ON_LEAVE') onLeaveToday += 1;
    }

    const pendingLeavesCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM leave_applications WHERE status = 'PENDING'").get() as { cnt: number }
    ).cnt;

    const pendingRequestsCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM admin_requests WHERE status = 'PENDING'").get() as { cnt: number }
    ).cnt;

    // Today by batch
    const todayByBatch = activeBatches.map((b) => {
      const schedules = getBatchSchedules(db, b.id);
      const holidays = getBatchHolidays(db, b.id);
      const dayCheck = resolveDayStatus(b, schedules, holidays, today);

      const primaryTrainer = db
        .prepare(
          `SELECT u.name FROM trainer_batches tb JOIN users u ON u.id = tb.trainer_id
           WHERE tb.batch_id = ? ORDER BY tb.is_primary DESC, tb.assigned_at ASC LIMIT 1`
        )
        .get(b.id) as { name: string } | undefined;

      const eligibleLearners = (
        db
          .prepare(
            `SELECT COUNT(*) as cnt FROM learner_batches lb JOIN users u ON u.id = lb.learner_id
             WHERE lb.batch_id = ? AND u.is_active = 1 AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
          )
          .get(b.id, today, today) as { cnt: number }
      ).cnt;

      const batchToday = todayRows.filter((r) => r.batch_id === b.id);
      const p = batchToday.filter((r) => r.status === 'PRESENT').length;
      const l = batchToday.filter((r) => r.status === 'LATE').length;
      const a = batchToday.filter((r) => r.status === 'ABSENT').length;
      const ol = batchToday.filter((r) => r.status === 'ON_LEAVE').length;
      const markedCount = batchToday.length;
      const lastMarkedAt = batchToday.reduce<string | null>((acc, cur) => (!acc || cur.marked_at > acc ? cur.marked_at : acc), null);

      return {
        batchId: b.id,
        code: b.code,
        name: b.name,
        trainerName: primaryTrainer?.name || 'Unassigned',
        isWorkingToday: dayCheck.isWorking,
        nonWorkingReason: dayCheck.reason,
        eligibleLearners,
        markedCount,
        notMarkedCount: dayCheck.isWorking ? Math.max(0, eligibleLearners - markedCount) : 0,
        isFullyMarked: !dayCheck.isWorking || eligibleLearners === 0 || markedCount >= eligibleLearners,
        present: p,
        late: l,
        absent: a,
        onLeave: ol,
        lastMarkedAt,
      };
    });

    const unmarkedBatchesToday = todayByBatch.filter((b) => b.isWorkingToday && b.eligibleLearners > 0 && !b.isFullyMarked);

    // Academy % this month vs last month (Rule P7)
    const allLearners = db
      .prepare("SELECT id FROM users WHERE role = 'LEARNER'")
      .all() as Array<{ id: number }>;

    const thisMonthStats = allLearners.map((u) => computeLearnerStats(db, u.id, { fromDate: mStart, toDate: today < mEnd ? today : mEnd }));
    const prevMonthStats = allLearners.map((u) => computeLearnerStats(db, u.id, { fromDate: pmStart, toDate: pmEnd }));
    const academyThisMonth = computeWeightedPercentage(thisMonthStats).percentage;
    const academyLastMonth = computeWeightedPercentage(prevMonthStats).percentage;

    // 30-day trend
    const trendStart = addDays(today, -29);
    const trendDates = listDateRange(trendStart, today);
    const trendAtt = db
      .prepare('SELECT date, status FROM attendance WHERE date >= ? AND date <= ?')
      .all(trendStart, today) as Array<{ date: string; status: string }>;

    const trendMap = new Map<string, { attended: number; countable: number }>();
    for (const r of trendAtt) {
      if (r.status === 'ON_LEAVE') continue;
      const cur = trendMap.get(r.date) || { attended: 0, countable: 0 };
      cur.countable += 1;
      if (r.status === 'PRESENT' || r.status === 'LATE') cur.attended += 1;
      trendMap.set(r.date, cur);
    }

    const trend = trendDates.map((d) => {
      const val = trendMap.get(d);
      return {
        date: d,
        percentage: val && val.countable > 0 ? Math.round((val.attended / val.countable) * 1000) / 10 : null,
        countable: val?.countable ?? 0,
      };
    });

    // Pending leaves preview
    const pendingLeaves = db
      .prepare(
        `SELECT l.id, l.code, l.leave_type, l.from_date, l.to_date, l.reason, l.applied_at,
                u.id as learner_id, u.name as learner_name, u.code as learner_code,
                b.id as batch_id, b.name as batch_name
         FROM leave_applications l
         JOIN users u ON u.id = l.learner_id
         JOIN batches b ON b.id = l.batch_id
         WHERE l.status = 'PENDING'
         ORDER BY l.from_date ASC, l.applied_at ASC
         LIMIT 6`
      )
      .all() as Array<{
      id: number;
      code: string;
      leave_type: string;
      from_date: string;
      to_date: string;
      reason: string;
      applied_at: string;
      learner_id: number;
      learner_name: string;
      learner_code: string;
      batch_id: number;
      batch_name: string;
    }>;

    const enrichedPendingLeaves = pendingLeaves.map((lv) => ({
      ...lv,
      isOverdue: lv.from_date <= today,
      learnerPercentage: computeLearnerStats(db, lv.learner_id).percentage,
    }));

    // Recent activity
    const recentActivity = db
      .prepare('SELECT id, verb, object_type, object_id, summary, created_at FROM activity_log ORDER BY created_at DESC, id DESC LIMIT 12')
      .all();

    res.json({
      today,
      stats: {
        learnersCount,
        trainersCount,
        activeBatchesCount: activeBatches.length,
        presentToday: presentToday + lateToday,
        presentOnlyToday: presentToday,
        lateToday,
        absentToday,
        onLeaveToday,
        pendingLeavesCount,
        pendingRequestsCount,
        academyPercentage: academyThisMonth,
        academyLastMonthPercentage: academyLastMonth,
      },
      needsYou: {
        unmarkedBatches: unmarkedBatchesToday,
        pendingLeavesCount,
        pendingRequestsCount,
      },
      todayByBatch,
      pendingLeaves: enrichedPendingLeaves,
      trend,
      recentActivity,
    });
  });

  // Attendance Management (S11, S12)
  router.get('/attendance/roster', (req: AuthedRequest, res) => {
    const batchId = Number(req.query.batchId);
    const date = String(req.query.date || getIstToday());
    if (!batchId) {
      res.status(400).json({ error: 'Select a batch.' });
      return;
    }
    const data = getBatchDayRoster(db, batchId, date, req.user!);
    res.json(data);
  });

  router.post('/attendance/mark', (req: AuthedRequest, res) => {
    const parsed = markSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance payload.' });
      return;
    }
    const result = markBatchDay(
      db,
      parsed.data.batchId,
      parsed.data.date,
      parsed.data.entries,
      req.user!,
      parsed.data.reason
    );
    res.json(result);
  });

  router.get('/attendance/audit-log', (req, res) => {
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const rows = db
      .prepare(
        `SELECT al.*, l.name as learner_name, l.code as learner_code, b.name as batch_name, c.name as changed_by_name
         FROM attendance_audit_log al
         JOIN users l ON l.id = al.learner_id
         JOIN batches b ON b.id = al.batch_id
         JOIN users c ON c.id = al.changed_by
         WHERE (? IS NULL OR al.batch_id = ?)
         ORDER BY al.changed_at DESC, al.id DESC
         LIMIT 200`
      )
      .all(batchId, batchId);

    res.json({ logs: rows });
  });

  // Leave Management (S13, S15, E5)
  router.get('/leaves', (req, res) => {
    const status = String(req.query.status || 'PENDING');
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const learnerId = req.query.learnerId ? Number(req.query.learnerId) : null;
    const today = getIstToday();

    const allRows = db
      .prepare(
        `SELECT l.id, l.code, l.learner_id, l.batch_id, l.leave_type, l.from_date, l.to_date, l.reason,
                l.document_name, l.document_size, l.status, l.applied_at, l.decided_at, l.remarks,
                l.revoked_at, l.revoke_reason,
                u.name as learner_name, u.code as learner_code,
                b.name as batch_name, b.code as batch_code,
                d.name as decided_by_name, r.name as revoked_by_name
         FROM leave_applications l
         JOIN users u ON u.id = l.learner_id
         JOIN batches b ON b.id = l.batch_id
         LEFT JOIN users d ON d.id = l.decided_by
         LEFT JOIN users r ON r.id = l.revoked_by
         ORDER BY CASE WHEN l.status = 'PENDING' THEN 0 ELSE 1 END, l.applied_at DESC`
      )
      .all() as Array<Record<string, unknown> & { id: number; learner_id: number; batch_id: number; status: string; from_date: string }>;

    const counts = {
      PENDING: allRows.filter((r) => r.status === 'PENDING').length,
      APPROVED: allRows.filter((r) => r.status === 'APPROVED').length,
      REJECTED: allRows.filter((r) => r.status === 'REJECTED').length,
      CANCELLED: allRows.filter((r) => r.status === 'CANCELLED' || r.status === 'REVOKED').length,
    };

    const filtered = allRows.filter((r) => {
      if (status === 'CANCELLED') {
        if (r.status !== 'CANCELLED' && r.status !== 'REVOKED') return false;
      } else if (status !== 'ALL' && r.status !== status) {
        return false;
      }
      if (batchId && r.batch_id !== batchId) return false;
      if (learnerId && r.learner_id !== learnerId) return false;
      return true;
    });

    const enriched = filtered.map((r) => ({
      ...r,
      hasDocument: Boolean(r.document_name),
      isOverdue: r.status === 'PENDING' && r.from_date <= today,
      learnerStats: computeLearnerStats(db, r.learner_id),
    }));

    res.json({ leaves: enriched, counts });
  });

  router.get('/leaves/:id', (req, res) => {
    const leaveId = Number(req.params.id);
    const leave = db
      .prepare(
        `SELECT l.*, u.name as learner_name, u.code as learner_code, u.email as learner_email,
                b.name as batch_name, b.code as batch_code, b.start_date as batch_start, b.end_date as batch_end,
                d.name as decided_by_name, r.name as revoked_by_name
         FROM leave_applications l
         JOIN users u ON u.id = l.learner_id
         JOIN batches b ON b.id = l.batch_id
         LEFT JOIN users d ON d.id = l.decided_by
         LEFT JOIN users r ON r.id = l.revoked_by
         WHERE l.id = ?`
      )
      .get(leaveId) as (Record<string, unknown> & { learner_id: number; batch_id: number; from_date: string; to_date: string; batch_start: string; batch_end: string; document_data?: unknown }) | undefined;

    if (!leave) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const { document_data: _omitted, ...safeLeave } = leave;
    const learnerStats = computeLearnerStats(db, leave.learner_id);
    const pastLeaves = db
      .prepare(
        `SELECT id, code, leave_type, from_date, to_date, status, remarks
         FROM leave_applications
         WHERE learner_id = ? AND id != ?
         ORDER BY applied_at DESC LIMIT 3`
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
    const result = decideLeave(db, leaveId, parsed.data.decision, parsed.data.remarks, req.user!);
    res.json(result);
  });

  router.post('/leaves/:id/revoke', (req: AuthedRequest, res) => {
    const leaveId = Number(req.params.id);
    const reason = String(req.body?.reason || '');
    const result = revokeLeave(db, leaveId, reason, req.user!);
    res.json(result);
  });

  // Reports (S22–S26)
  router.get('/reports/daily', (req, res) => {
    const batchId = Number(req.query.batchId);
    const date = String(req.query.date || getIstToday());
    if (!batchId) {
      res.status(400).json({ error: 'Select a batch.' });
      return;
    }
    res.json(getDailyReport(db, batchId, date));
  });

  router.get('/reports/monthly', (req, res) => {
    const batchId = Number(req.query.batchId);
    const yearMonth = String(req.query.month || getIstYearMonth());
    if (!batchId) {
      res.status(400).json({ error: 'Select a batch.' });
      return;
    }
    res.json(getMonthlyReport(db, batchId, yearMonth));
  });

  router.get('/reports/learner', (req, res) => {
    const learnerId = Number(req.query.learnerId);
    const yearMonth = req.query.month ? String(req.query.month) : undefined;
    if (!learnerId) {
      res.status(400).json({ error: 'Select a learner.' });
      return;
    }
    res.json(getIndividualLearnerReport(db, learnerId, yearMonth));
  });

  router.get('/reports/batches', (req, res) => {
    const yearMonth = String(req.query.month || getIstYearMonth());
    res.json(getBatchWiseReport(db, yearMonth));
  });

  // Exports (Excel + CSV)
  router.get('/reports/export', async (req: AuthedRequest, res) => {
    const type = String(req.query.type || 'monthly');
    const format = String(req.query.format || 'xlsx');
    const batchId = Number(req.query.batchId || 0);
    const yearMonth = String(req.query.month || getIstYearMonth());
    const date = String(req.query.date || getIstToday());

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

    if (type === 'batches') {
      const data = getBatchWiseReport(db, yearMonth);
      if (format === 'csv') {
        const csv = toCsv(
          ['Batch ID', 'Batch', 'Trainer', 'Learners', 'Present', 'Late', 'Absent', 'On leave', 'Average %'],
          data.rows.map((r) => [
            r.code,
            r.name,
            r.trainerName,
            r.learners,
            r.present,
            r.late,
            r.absent,
            r.onLeave,
            r.percentage === null ? '—' : `${r.percentage}%`,
          ])
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="Calibo_Batch_Wise_${yearMonth}.csv"`);
        res.send(csv);
        return;
      }
      const buf = await buildGenericExcelBuffer(
        'Batch-wise Report',
        [
          { header: 'Batch ID', key: 'code', width: 14 },
          { header: 'Batch', key: 'name', width: 24 },
          { header: 'Trainer', key: 'trainerName', width: 22 },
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
          trainerName: r.trainerName,
          learners: r.learners,
          present: r.present,
          late: r.late,
          absent: r.absent,
          onLeave: r.onLeave,
          pct: r.percentage === null ? '—' : `${r.percentage}%`,
        }))
      );
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="Calibo_Batch_Wise_${yearMonth}.xlsx"`);
      res.send(buf);
      return;
    }

    res.status(400).json({ error: 'Unsupported export type.' });
  });

  return router;
}
