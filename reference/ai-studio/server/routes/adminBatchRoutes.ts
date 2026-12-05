import { Router } from 'express';
import { z } from 'zod';
import { DB, getNextCode } from '../db.ts';
import { AuthedRequest, createAuthMiddleware, requireRole } from '../auth.ts';
import { addDays, getIstToday, listDateRange } from '../../src/shared/date.ts';
import { BatchRow, getBatchSchedules, getWorkingDatesInRange } from '../services/calendarService.ts';
import { computeBatchStats, computeLearnerStats } from '../services/statsService.ts';
import { logActivity, notify } from '../services/notificationService.ts';

const batchSchema = z.object({
  name: z.string().trim().min(2, 'Batch name is required.'),
  course: z.string().trim().min(2, 'Course name is required.'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid start date.'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid end date.'),
  classStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional().default('09:30'),
  weekdays: z.string().optional().default('1,2,3,4,5,6'),
});

const statusSchema = z.object({
  status: z.enum(['ACTIVE', 'COMPLETED', 'INACTIVE']),
});

const assignTrainerSchema = z.object({
  trainerId: z.number().int().positive(),
  isPrimary: z.boolean().optional().default(false),
});

const assignLearnerSchema = z.object({
  learnerIds: z.array(z.number().int().positive()).min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const transferSchema = z.object({
  learnerIds: z.array(z.number().int().positive()).min(1),
  toBatchId: z.number().int().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confirm: z.boolean().optional().default(false),
});

export function createAdminBatchRouter(db: DB): Router {
  const router = Router();
  router.use(createAuthMiddleware(db), requireRole('ADMIN'));

  // List batches
  router.get('/batches', (req, res) => {
    const status = String(req.query.status || 'ALL');
    const rows = db
      .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at, created_at FROM batches ORDER BY id DESC')
      .all() as unknown as BatchRow[];

    const filtered = status === 'ALL' ? rows : rows.filter((b) => b.status === status);
    const enriched = filtered.map((b) => {
      const trainers = db
        .prepare(
          `SELECT u.id, u.code, u.name, tb.is_primary as isPrimary
           FROM trainer_batches tb JOIN users u ON u.id = tb.trainer_id
           WHERE tb.batch_id = ? ORDER BY tb.is_primary DESC, u.name ASC`
        )
        .all(b.id);
      const schedules = getBatchSchedules(db, b.id);
      const { stats, learnerCount } = computeBatchStats(db, b);
      return {
        ...b,
        trainers,
        currentWeekdays: schedules[schedules.length - 1]?.weekdays ?? '1,2,3,4,5,6',
        learnerCount,
        stats,
      };
    });

    res.json({ batches: enriched });
  });

  // Create batch (B1, C2)
  router.post('/batches', (req: AuthedRequest, res) => {
    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid batch fields.' });
      return;
    }
    const { name, course, startDate, endDate, classStartTime, weekdays } = parsed.data;
    if (startDate > endDate) {
      res.status(400).json({ error: 'End date must be on or after start date.' });
      return;
    }
    const dup = db.prepare('SELECT 1 FROM batches WHERE name = ?').get(name);
    if (dup) {
      res.status(409).json({ error: 'A batch with this name already exists.' });
      return;
    }

    const code = getNextCode(db, 'batches', 'BAT');
    const now = new Date().toISOString();
    let id = 0;

    db.exec('BEGIN');
    try {
      const ins = db
        .prepare(
          `INSERT INTO batches (code, name, course, start_date, end_date, class_start_time, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`
        )
        .run(code, name, course, startDate, endDate, classStartTime, now);
      id = Number(ins.lastInsertRowid);
      db.prepare(
        'INSERT INTO batch_schedules (batch_id, weekdays, effective_from, created_by, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(id, weekdays, startDate, req.user!.id, now);
      logActivity(db, req.user!.id, 'CREATED', 'BATCH', code, `${req.user!.name} created batch ${name} (${code})`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.status(201).json({ id, code });
  });

  // Batch detail (overview + learners + 2-week attendance grid + schedule)
  router.get('/batches/:id', (req, res) => {
    const batchId = Number(req.params.id);
    const batch = db
      .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at FROM batches WHERE id = ?')
      .get(batchId) as BatchRow | undefined;

    if (!batch) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const trainers = db
      .prepare(
        `SELECT u.id, u.code, u.name, u.email, u.mobile, tb.is_primary as isPrimary
         FROM trainer_batches tb JOIN users u ON u.id = tb.trainer_id
         WHERE tb.batch_id = ? ORDER BY tb.is_primary DESC, u.name ASC`
      )
      .all(batchId);

    const learners = db
      .prepare(
        `SELECT u.id, u.code, u.name, u.email, u.mobile, u.is_active as isActive, lb.start_date as joinDate
         FROM learner_batches lb JOIN users u ON u.id = lb.learner_id
         WHERE lb.batch_id = ? AND lb.end_date IS NULL
         ORDER BY u.name ASC`
      )
      .all(batchId) as Array<{
      id: number;
      code: string;
      name: string;
      email: string;
      mobile: string;
      isActive: number;
      joinDate: string;
    }>;

    const learnerRows = learners.map((l) => ({
      ...l,
      isActive: l.isActive === 1,
      stats: computeLearnerStats(db, l.id, { batchId }),
    }));

    const schedules = getBatchSchedules(db, batchId);
    const holidays = db
      .prepare('SELECT id, batch_id, date, name, kind FROM holidays WHERE batch_id IS NULL OR batch_id = ? ORDER BY date ASC')
      .all(batchId);

    // 2-week attendance grid window (query ?end=YYYY-MM-DD, defaults to today capped by batch.end_date)
    const today = getIstToday();
    const defaultGridEnd = today < batch.end_date ? today : batch.end_date;
    const gridEnd = String(req.query.gridEnd || defaultGridEnd);
    const gridStartRaw = addDays(gridEnd, -13);
    const gridStart = gridStartRaw < batch.start_date ? batch.start_date : gridStartRaw;
    const gridDates = listDateRange(gridStart, gridEnd);

    const workingSet = new Set(getWorkingDatesInRange(db, batch, gridStart, gridEnd));
    const attRows = db
      .prepare('SELECT learner_id, date, status FROM attendance WHERE batch_id = ? AND date >= ? AND date <= ?')
      .all(batchId, gridStart, gridEnd) as Array<{ learner_id: number; date: string; status: string }>;
    const attMap = new Map(attRows.map((a) => [`${a.learner_id}:${a.date}`, a.status]));

    const grid = learnerRows.map((l) => ({
      learnerId: l.id,
      code: l.code,
      name: l.name,
      cells: gridDates.map((d) => ({
        date: d,
        isWorking: workingSet.has(d) && d >= l.joinDate,
        status: attMap.get(`${l.id}:${d}`) || null,
      })),
    }));

    const { stats, learnerCount } = computeBatchStats(db, batch);

    res.json({
      batch,
      trainers,
      learners: learnerRows,
      schedules,
      holidays,
      stats,
      learnerCount,
      gridDates,
      grid,
      gridStart,
      gridEnd,
    });
  });

  // Update batch (Rule B7: can't shorten dates past marked days)
  router.patch('/batches/:id', (req: AuthedRequest, res) => {
    const batchId = Number(req.params.id);
    const parsed = batchSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid batch fields.' });
      return;
    }

    const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as BatchRow | undefined;
    if (!batch) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const nextStart = parsed.data.startDate ?? batch.start_date;
    const nextEnd = parsed.data.endDate ?? batch.end_date;
    if (nextStart > nextEnd) {
      res.status(400).json({ error: 'End date must be on or after start date.' });
      return;
    }

    // Rule B7 check
    const boundsRow = db
      .prepare('SELECT MIN(date) as minDate, MAX(date) as maxDate FROM attendance WHERE batch_id = ?')
      .get(batchId) as { minDate: string | null; maxDate: string | null };

    if (boundsRow?.minDate && nextStart > boundsRow.minDate) {
      res.status(400).json({
        error: `Cannot move start date past ${boundsRow.minDate}; attendance is already marked on that day.`,
      });
      return;
    }
    if (boundsRow?.maxDate && nextEnd < boundsRow.maxDate) {
      res.status(400).json({
        error: `Cannot shorten end date before ${boundsRow.maxDate}; attendance is already marked on that day.`,
      });
      return;
    }

    const nextName = parsed.data.name ?? batch.name;
    const dup = db.prepare('SELECT 1 FROM batches WHERE name = ? AND id != ?').get(nextName, batchId);
    if (dup) {
      res.status(409).json({ error: 'Another batch already uses that name.' });
      return;
    }

    db.prepare(
      'UPDATE batches SET name = ?, course = ?, start_date = ?, end_date = ?, class_start_time = ? WHERE id = ?'
    ).run(
      nextName,
      parsed.data.course ?? batch.course,
      nextStart,
      nextEnd,
      parsed.data.classStartTime ?? batch.class_start_time,
      batchId
    );
    logActivity(db, req.user!.id, 'UPDATED', 'BATCH', batch.code, `${req.user!.name} updated ${nextName}`);
    res.json({ ok: true });
  });

  // Change batch status (Rule B6 + Edge Case #24)
  router.post('/batches/:id/status', (req: AuthedRequest, res) => {
    const batchId = Number(req.params.id);
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const batch = db.prepare('SELECT * FROM batches WHERE id = ?').get(batchId) as BatchRow | undefined;
    if (!batch) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const target = parsed.data.status;
    if (target === 'COMPLETED') {
      const pendingLeaves = db
        .prepare("SELECT code, from_date, to_date FROM leave_applications WHERE batch_id = ? AND status = 'PENDING'")
        .all(batchId) as Array<{ code: string; from_date: string; to_date: string }>;

      const today = getIstToday();
      const cutoff = batch.end_date < today ? batch.end_date : today;
      const workingDays = getWorkingDatesInRange(db, batch, batch.start_date, cutoff);
      const unmarkedDates: string[] = [];

      for (const d of workingDays) {
        const eligible = db
          .prepare(
            `SELECT COUNT(*) as cnt FROM learner_batches lb JOIN users u ON u.id = lb.learner_id
             WHERE lb.batch_id = ? AND u.is_active = 1 AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
          )
          .get(batchId, d, d) as { cnt: number };
        const marked = db
          .prepare(
            `SELECT COUNT(*) as cnt FROM attendance a JOIN users u ON u.id = a.learner_id
             WHERE a.batch_id = ? AND a.date = ? AND u.is_active = 1`
          )
          .get(batchId, d) as { cnt: number };
        if (eligible.cnt > 0 && marked.cnt < eligible.cnt) {
          unmarkedDates.push(d);
        }
      }

      if (pendingLeaves.length > 0 || unmarkedDates.length > 0) {
        res.status(400).json({
          error: 'Cannot complete batch while pending leaves or unmarked working days remain.',
          blockers: {
            pendingLeaves,
            unmarkedDates,
          },
        });
        return;
      }
    }

    const completedAt = target === 'COMPLETED' ? new Date().toISOString() : null;
    db.prepare('UPDATE batches SET status = ?, completed_at = ? WHERE id = ?').run(target, completedAt, batchId);
    logActivity(db, req.user!.id, 'STATUS_CHANGED', 'BATCH', batch.code, `${req.user!.name} marked ${batch.name} as ${target}`);
    res.json({ ok: true });
  });

  // Trainer Assignment (S7, B5)
  router.get('/assignments/trainers', (_req, res) => {
    const batches = db.prepare('SELECT id, code, name, course, status FROM batches ORDER BY name ASC').all() as Array<{
      id: number;
      code: string;
      name: string;
      course: string;
      status: string;
    }>;
    const allTrainers = db
      .prepare("SELECT id, code, name, email, mobile, is_active FROM users WHERE role = 'TRAINER' ORDER BY name ASC")
      .all() as Array<{ id: number; code: string; name: string; email: string; mobile: string; is_active: number }>;

    const links = db
      .prepare('SELECT batch_id, trainer_id, is_primary, assigned_at FROM trainer_batches')
      .all() as Array<{ batch_id: number; trainer_id: number; is_primary: number; assigned_at: string }>;

    res.json({
      batches,
      trainers: allTrainers.map((t) => ({ ...t, isActive: t.is_active === 1 })),
      links,
    });
  });

  router.post('/batches/:id/trainers', (req: AuthedRequest, res) => {
    const batchId = Number(req.params.id);
    const parsed = assignTrainerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a trainer.' });
      return;
    }

    const trainer = db
      .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'TRAINER' AND is_active = 1")
      .get(parsed.data.trainerId) as { id: number; name: string } | undefined;
    const batch = db.prepare('SELECT id, code, name FROM batches WHERE id = ?').get(batchId) as
      | { id: number; code: string; name: string }
      | undefined;

    if (!trainer || !batch) {
      res.status(404).json({ error: 'Trainer or batch not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      if (parsed.data.isPrimary) {
        db.prepare('UPDATE trainer_batches SET is_primary = 0 WHERE batch_id = ?').run(batchId);
      }
      const existing = db
        .prepare('SELECT id FROM trainer_batches WHERE trainer_id = ? AND batch_id = ?')
        .get(trainer.id, batchId) as { id: number } | undefined;
      if (existing) {
        db.prepare('UPDATE trainer_batches SET is_primary = ? WHERE id = ?').run(parsed.data.isPrimary ? 1 : 0, existing.id);
      } else {
        db.prepare('INSERT INTO trainer_batches (trainer_id, batch_id, is_primary, assigned_at) VALUES (?, ?, ?, ?)').run(
          trainer.id,
          batchId,
          parsed.data.isPrimary ? 1 : 0,
          new Date().toISOString()
        );
      }
      logActivity(db, req.user!.id, 'ASSIGNED', 'TRAINER', batch.code, `${req.user!.name} assigned ${trainer.name} to ${batch.name}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.json({ ok: true });
  });

  router.delete('/batches/:id/trainers/:trainerId', (req: AuthedRequest, res) => {
    const batchId = Number(req.params.id);
    const trainerId = Number(req.params.trainerId);
    db.prepare('DELETE FROM trainer_batches WHERE batch_id = ? AND trainer_id = ?').run(batchId, trainerId);
    logActivity(db, req.user!.id, 'UNASSIGNED', 'TRAINER', String(batchId), `${req.user!.name} removed trainer from batch`);
    res.json({ ok: true });
  });

  // Learner Assignment & Transfer (S8, B2, B3, B4, B8)
  router.get('/assignments/learners', (_req, res) => {
    const batches = db.prepare('SELECT id, code, name, course, start_date, end_date, status FROM batches ORDER BY name ASC').all();
    const learners = db
      .prepare(
        `SELECT u.id, u.code, u.name, u.email, u.is_active, lb.batch_id as activeBatchId, lb.start_date as joinDate,
                b.name as activeBatchName
         FROM users u
         LEFT JOIN learner_batches lb ON lb.learner_id = u.id AND lb.end_date IS NULL
         LEFT JOIN batches b ON b.id = lb.batch_id
         WHERE u.role = 'LEARNER' AND u.is_active = 1
         ORDER BY u.name ASC`
      )
      .all();

    res.json({ batches, learners });
  });

  router.post('/batches/:id/learners', (req: AuthedRequest, res) => {
    const batchId = Number(req.params.id);
    const parsed = assignLearnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select at least one learner.' });
      return;
    }

    const batch = db.prepare('SELECT id, code, name, start_date, end_date, status FROM batches WHERE id = ?').get(batchId) as
      | BatchRow
      | undefined;
    if (!batch) {
      res.status(404).json({ error: 'Batch not found.' });
      return;
    }
    const today = getIstToday();
    const startDate = parsed.data.startDate || (today < batch.start_date ? batch.start_date : today);
    const now = new Date().toISOString();

    db.exec('BEGIN');
    try {
      for (const lid of parsed.data.learnerIds) {
        const active = db.prepare('SELECT batch_id FROM learner_batches WHERE learner_id = ? AND end_date IS NULL').get(lid) as
          | { batch_id: number }
          | undefined;
        if (active) {
          throw new Error('Learner is already in an active batch. Use Transfer instead.');
        }
        db.prepare(
          'INSERT INTO learner_batches (learner_id, batch_id, start_date, end_date, assigned_at, created_by) VALUES (?, ?, ?, NULL, ?, ?)'
        ).run(lid, batchId, startDate, now, req.user!.id);

        notify(db, {
          userId: lid,
          kind: 'BATCH_ASSIGNED',
          title: `Added to ${batch.name}`,
          body: `You are now enrolled in ${batch.name} (${batch.course}).`,
          link: '/learner',
        });
      }
      logActivity(
        db,
        req.user!.id,
        'ASSIGNED',
        'LEARNER',
        batch.code,
        `${req.user!.name} assigned ${parsed.data.learnerIds.length} learner(s) to ${batch.name}`
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: (err as Error).message });
      return;
    }

    res.json({ ok: true });
  });

  // Transfer learner with preview (B3, B4, B8)
  router.post('/assignments/transfer', (req: AuthedRequest, res) => {
    const parsed = transferSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transfer request.' });
      return;
    }

    const { learnerIds, toBatchId, effectiveDate, confirm } = parsed.data;
    const toBatch = db.prepare('SELECT * FROM batches WHERE id = ?').get(toBatchId) as BatchRow | undefined;
    if (!toBatch || toBatch.status !== 'ACTIVE') {
      res.status(400).json({ error: 'Destination batch must be active.' });
      return;
    }
    if (effectiveDate < toBatch.start_date || effectiveDate > toBatch.end_date) {
      res.status(400).json({ error: `Effective date must be inside ${toBatch.name} (${toBatch.start_date} – ${toBatch.end_date}).` });
      return;
    }

    const closeDate = addDays(effectiveDate, -1);
    const previews: Array<{
      learnerId: number;
      learnerName: string;
      fromBatchName: string;
      untilDate: string;
      toBatchName: string;
      fromDate: string;
      pendingLeavesMoving: number;
      pendingLeavesCancelling: number;
    }> = [];

    for (const lid of learnerIds) {
      const learner = db.prepare("SELECT id, name FROM users WHERE id = ? AND role = 'LEARNER' AND is_active = 1").get(lid) as
        | { id: number; name: string }
        | undefined;
      if (!learner) {
        res.status(400).json({ error: 'One or more learners are inactive or not found.' });
        return;
      }

      const current = db
        .prepare(
          `SELECT lb.id, lb.batch_id, lb.start_date, b.name as batch_name
           FROM learner_batches lb JOIN batches b ON b.id = lb.batch_id
           WHERE lb.learner_id = ? AND lb.end_date IS NULL`
        )
        .get(lid) as { id: number; batch_id: number; start_date: string; batch_name: string } | undefined;

      if (!current) {
        res.status(400).json({ error: `${learner.name} has no active batch to transfer from.` });
        return;
      }
      if (current.batch_id === toBatchId) {
        res.status(400).json({ error: `${learner.name} is already in ${toBatch.name}.` });
        return;
      }
      if (effectiveDate <= current.start_date) {
        res.status(400).json({ error: `Effective date must be after ${learner.name}'s join date (${current.start_date}).` });
        return;
      }

      // Rule B4: Cannot backdate transfer over days already marked in the new batch or overlapping marks on/after effectiveDate
      const markedInNew = db
        .prepare('SELECT COUNT(*) as cnt FROM attendance WHERE batch_id = ? AND date >= ?')
        .get(toBatchId, effectiveDate) as { cnt: number };
      const learnerOldMarksAfter = db
        .prepare('SELECT COUNT(*) as cnt FROM attendance WHERE learner_id = ? AND batch_id = ? AND date >= ?')
        .get(lid, current.batch_id, effectiveDate) as { cnt: number };

      if ((markedInNew?.cnt ?? 0) > 0 || (learnerOldMarksAfter?.cnt ?? 0) > 0) {
        res.status(400).json({
          error: `Transfer cannot be backdated to ${effectiveDate}: attendance is already marked on or after that date.`,
        });
        return;
      }

      // Rule B8: Pending leaves moving vs auto-cancelled
      const pendingLeaves = db
        .prepare("SELECT id, code, from_date, to_date FROM leave_applications WHERE learner_id = ? AND batch_id = ? AND status = 'PENDING'")
        .all(lid, current.batch_id) as Array<{ id: number; code: string; from_date: string; to_date: string }>;

      let moving = 0;
      let cancelling = 0;
      for (const pl of pendingLeaves) {
        if (pl.from_date >= effectiveDate && pl.to_date <= toBatch.end_date) {
          moving += 1;
        } else {
          cancelling += 1;
        }
      }

      previews.push({
        learnerId: lid,
        learnerName: learner.name,
        fromBatchName: current.batch_name,
        untilDate: closeDate,
        toBatchName: toBatch.name,
        fromDate: effectiveDate,
        pendingLeavesMoving: moving,
        pendingLeavesCancelling: cancelling,
      });
    }

    if (!confirm) {
      res.json({ preview: true, items: previews });
      return;
    }

    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      for (const p of previews) {
        const current = db
          .prepare('SELECT id, batch_id FROM learner_batches WHERE learner_id = ? AND end_date IS NULL')
          .get(p.learnerId) as { id: number; batch_id: number };

        db.prepare('UPDATE learner_batches SET end_date = ? WHERE id = ?').run(closeDate, current.id);
        db.prepare(
          'INSERT INTO learner_batches (learner_id, batch_id, start_date, end_date, assigned_at, created_by) VALUES (?, ?, ?, NULL, ?, ?)'
        ).run(p.learnerId, toBatchId, effectiveDate, now, req.user!.id);

        // Rule B8: Pending leaves
        const pendingLeaves = db
          .prepare("SELECT id, code, from_date, to_date FROM leave_applications WHERE learner_id = ? AND batch_id = ? AND status = 'PENDING'")
          .all(p.learnerId, current.batch_id) as Array<{ id: number; code: string; from_date: string; to_date: string }>;

        for (const pl of pendingLeaves) {
          if (pl.from_date >= effectiveDate && pl.to_date <= toBatch.end_date) {
            db.prepare('UPDATE leave_applications SET batch_id = ? WHERE id = ?').run(toBatchId, pl.id);
          } else {
            db.prepare("UPDATE leave_applications SET status = 'CANCELLED', remarks = ? WHERE id = ?").run(
              `Auto-cancelled due to batch transfer to ${toBatch.name} on ${effectiveDate}.`,
              pl.id
            );
            notify(db, {
              userId: p.learnerId,
              kind: 'LEAVE_CANCELLED_TRANSFER',
              title: `Leave ${pl.code} cancelled on transfer`,
              body: `Your pending leave fell outside your new batch (${toBatch.name}) dates.`,
              link: `/learner/leaves/${pl.id}`,
            });
          }
        }

        // Notify learner and both batches' trainers
        notify(db, {
          userId: p.learnerId,
          kind: 'BATCH_TRANSFERRED',
          title: `Transferred to ${toBatch.name}`,
          body: `Effective ${effectiveDate}. Earlier attendance remains in ${p.fromBatchName}.`,
          link: '/learner',
        });

        const trainers = db
          .prepare('SELECT DISTINCT trainer_id FROM trainer_batches WHERE batch_id IN (?, ?)')
          .all(current.batch_id, toBatchId) as Array<{ trainer_id: number }>;
        for (const t of trainers) {
          notify(db, {
            userId: t.trainer_id,
            kind: 'BATCH_TRANSFERRED',
            title: `${p.learnerName} transferred to ${toBatch.name}`,
            body: `Effective ${effectiveDate} (previously ${p.fromBatchName}).`,
            link: `/trainer/batches/${toBatchId}`,
          });
        }

        logActivity(
          db,
          req.user!.id,
          'TRANSFERRED',
          'LEARNER',
          String(p.learnerId),
          `${req.user!.name} transferred ${p.learnerName} from ${p.fromBatchName} to ${toBatch.name} (${effectiveDate})`
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ ok: true, transferred: previews.length });
  });

  return router;
}
