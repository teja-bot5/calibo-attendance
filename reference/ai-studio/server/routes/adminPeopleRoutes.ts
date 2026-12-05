import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { DB, getNextCode, getSettingInt } from '../db.ts';
import { AuthedRequest, createAuthMiddleware, requireRole } from '../auth.ts';
import { hashPassword } from '../seed.ts';
import { getIstToday } from '../../src/shared/date.ts';
import { computeLearnerStats } from '../services/statsService.ts';
import { countMarksOnDate } from '../services/calendarService.ts';
import { logActivity } from '../services/notificationService.ts';
import { getIndividualLearnerReport } from '../services/reportService.ts';

function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = 'Calibo-';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

const createPersonSchema = z.object({
  name: z.string().trim().min(2, 'Name is required.'),
  email: z.string().trim().email('Enter a valid email address.'),
  username: z.string().trim().min(2).max(40).optional().or(z.literal('')),
  mobile: z.string().trim().max(20).optional().default(''),
  batchId: z.number().int().positive().optional().nullable(),
});

const updatePersonSchema = z.object({
  name: z.string().trim().min(2).optional(),
  email: z.string().trim().email().optional(),
  username: z.string().trim().min(2).max(40).optional().nullable().or(z.literal('')),
  mobile: z.string().trim().max(20).optional(),
});

const holidaySchema = z.object({
  batchId: z.number().int().positive().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().min(2, 'Holiday or event name is required.'),
  kind: z.enum(['OFF', 'EXTRA_CLASS']).default('OFF'),
  confirm: z.boolean().optional().default(false),
});

const scheduleChangeSchema = z.object({
  batchId: z.number().int().positive(),
  weekdays: z.string().min(1, 'Pick at least one working weekday.'),
  effectiveFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confirm: z.boolean().optional().default(false),
});

const settingsSchema = z.object({
  trainerEditWindowDays: z.number().int().min(0).max(30),
  pastLeaveWindowDays: z.number().int().min(0).max(30),
  lateAfterMinutes: z.number().int().min(1).max(120),
});

export function createAdminPeopleRouter(db: DB): Router {
  const router = Router();
  router.use(createAuthMiddleware(db), requireRole('ADMIN'));

  // Trainers list
  router.get('/trainers', (_req, res) => {
    const rows = db
      .prepare("SELECT id, code, name, email, username, mobile, is_active, created_at FROM users WHERE role = 'TRAINER' ORDER BY name ASC")
      .all() as Array<{ id: number; code: string; name: string; email: string; username: string | null; mobile: string; is_active: number; created_at: string }>;

    const batches = db
      .prepare(
        `SELECT tb.trainer_id, b.id, b.code, b.name, tb.is_primary
         FROM trainer_batches tb JOIN batches b ON b.id = tb.batch_id`
      )
      .all() as Array<{ trainer_id: number; id: number; code: string; name: string; is_primary: number }>;

    const map = new Map<number, typeof batches>();
    for (const b of batches) {
      const arr = map.get(b.trainer_id) || [];
      arr.push(b);
      map.set(b.trainer_id, arr);
    }

    res.json({
      trainers: rows.map((r) => ({
        ...r,
        isActive: r.is_active === 1,
        batches: map.get(r.id) || [],
      })),
    });
  });

  router.post('/trainers', (req: AuthedRequest, res) => {
    const parsed = createPersonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid trainer fields.' });
      return;
    }

    const { name, email, username, mobile, batchId } = parsed.data;
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const cleanUsername = username ? username.trim() : null;
    if (cleanUsername && db.prepare('SELECT 1 FROM users WHERE username = ?').get(cleanUsername)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const tempPassword = generateTempPassword();
    const code = getNextCode(db, 'users', 'TRN');
    const now = new Date().toISOString();

    const ins = db
      .prepare(
        `INSERT INTO users (code, name, email, username, mobile, password_hash, role, is_active, must_change_password, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'TRAINER', 1, 1, ?)`
      )
      .run(code, name, email, cleanUsername, mobile, hashPassword(tempPassword), now);

    const id = Number(ins.lastInsertRowid);
    if (batchId) {
      db.prepare('INSERT OR IGNORE INTO trainer_batches (trainer_id, batch_id, is_primary, assigned_at) VALUES (?, ?, 0, ?)').run(
        id,
        batchId,
        now
      );
    }
    logActivity(db, req.user!.id, 'CREATED', 'TRAINER', code, `${req.user!.name} added trainer ${name}`);
    res.status(201).json({ id, code, name, email, tempPassword });
  });

  // Learners list
  router.get('/learners', (req, res) => {
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const status = String(req.query.status || 'ALL');
    const q = String(req.query.q || '').trim().toLowerCase();

    const rows = db
      .prepare(
        `SELECT u.id, u.code, u.name, u.email, u.username, u.mobile, u.is_active, u.created_at,
                lb.batch_id as activeBatchId, b.name as activeBatchName, b.code as activeBatchCode, lb.start_date as joinDate
         FROM users u
         LEFT JOIN learner_batches lb ON lb.learner_id = u.id AND lb.end_date IS NULL
         LEFT JOIN batches b ON b.id = lb.batch_id
         WHERE u.role = 'LEARNER'
         ORDER BY u.name ASC`
      )
      .all() as Array<{
      id: number;
      code: string;
      name: string;
      email: string;
      username: string | null;
      mobile: string;
      is_active: number;
      created_at: string;
      activeBatchId: number | null;
      activeBatchName: string | null;
      activeBatchCode: string | null;
      joinDate: string | null;
    }>;

    const filtered = rows.filter((r) => {
      if (batchId === -1 && r.activeBatchId !== null) return false;
      if (batchId && batchId > 0 && r.activeBatchId !== batchId) return false;
      if (status === 'ACTIVE' && r.is_active !== 1) return false;
      if (status === 'INACTIVE' && r.is_active !== 0) return false;
      if (q && !r.name.toLowerCase().includes(q) && !r.code.toLowerCase().includes(q) && !r.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const enriched = filtered.map((r) => ({
      ...r,
      isActive: r.is_active === 1,
      stats: computeLearnerStats(db, r.id),
    }));

    res.json({ learners: enriched });
  });

  router.post('/learners', (req: AuthedRequest, res) => {
    const parsed = createPersonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid learner fields.' });
      return;
    }

    const { name, email, username, mobile, batchId } = parsed.data;
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const cleanUsername = username ? username.trim() : null;
    if (cleanUsername && db.prepare('SELECT 1 FROM users WHERE username = ?').get(cleanUsername)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    const tempPassword = generateTempPassword();
    const code = getNextCode(db, 'users', 'LRN');
    const now = new Date().toISOString();
    const today = getIstToday();

    db.exec('BEGIN');
    try {
      const ins = db
        .prepare(
          `INSERT INTO users (code, name, email, username, mobile, password_hash, role, is_active, must_change_password, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'LEARNER', 1, 1, ?)`
        )
        .run(code, name, email, cleanUsername, mobile, hashPassword(tempPassword), now);
      const id = Number(ins.lastInsertRowid);

      if (batchId) {
        const batch = db.prepare('SELECT start_date FROM batches WHERE id = ?').get(batchId) as { start_date: string } | undefined;
        if (batch) {
          const startDate = today < batch.start_date ? batch.start_date : today;
          db.prepare(
            'INSERT INTO learner_batches (learner_id, batch_id, start_date, end_date, assigned_at, created_by) VALUES (?, ?, ?, NULL, ?, ?)'
          ).run(id, batchId, startDate, now, req.user!.id);
        }
      }
      logActivity(db, req.user!.id, 'CREATED', 'LEARNER', code, `${req.user!.name} added learner ${name}`);
      db.exec('COMMIT');
      res.status(201).json({ id, code, name, email, tempPassword });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // CSV Import learners (E6 + Edge Case #22 duplicate email skipped)
  router.post('/learners/import-csv', (req: AuthedRequest, res) => {
    const schema = z.object({
      batchId: z.number().int().positive().nullable().optional(),
      rows: z
        .array(
          z.object({
            name: z.string().trim(),
            email: z.string().trim(),
            mobile: z.string().trim().optional().default(''),
          })
        )
        .min(1, 'Provide at least one row to import.'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid CSV rows.' });
      return;
    }

    const now = new Date().toISOString();
    const today = getIstToday();
    let batchStart = today;
    if (parsed.data.batchId) {
      const b = db.prepare('SELECT start_date FROM batches WHERE id = ?').get(parsed.data.batchId) as { start_date: string } | undefined;
      if (b && today < b.start_date) batchStart = b.start_date;
    }

    const created: Array<{ code: string; name: string; email: string; tempPassword: string }> = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    db.exec('BEGIN');
    try {
      for (const row of parsed.data.rows) {
        if (!row.name || !row.email || !row.email.includes('@')) {
          skipped.push({ email: row.email || '(blank)', reason: 'Missing name or valid email' });
          continue;
        }
        const dup = db.prepare('SELECT 1 FROM users WHERE email = ?').get(row.email);
        if (dup) {
          skipped.push({ email: row.email, reason: 'Duplicate email already exists' });
          continue;
        }

        const tempPassword = generateTempPassword();
        const code = getNextCode(db, 'users', 'LRN');
        const ins = db
          .prepare(
            `INSERT INTO users (code, name, email, username, mobile, password_hash, role, is_active, must_change_password, created_at)
             VALUES (?, ?, ?, NULL, ?, ?, 'LEARNER', 1, 1, ?)`
          )
          .run(code, row.name, row.email, row.mobile, hashPassword(tempPassword), now);
        const id = Number(ins.lastInsertRowid);

        if (parsed.data.batchId) {
          db.prepare(
            'INSERT INTO learner_batches (learner_id, batch_id, start_date, end_date, assigned_at, created_by) VALUES (?, ?, ?, NULL, ?, ?)'
          ).run(id, parsed.data.batchId, batchStart, now, req.user!.id);
        }
        created.push({ code, name: row.name, email: row.email, tempPassword });
      }
      logActivity(
        db,
        req.user!.id,
        'IMPORTED',
        'LEARNER',
        'CSV',
        `${req.user!.name} imported ${created.length} learner(s) via CSV (${skipped.length} skipped)`
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json({ created, skipped });
  });

  // Learner 360 detail
  router.get('/learners/:id', (req, res) => {
    const id = Number(req.params.id);
    const data = getIndividualLearnerReport(db, id);
    res.json(data);
  });

  // Edit user (trainer or learner)
  router.patch('/users/:id', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const parsed = updatePersonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fields.' });
      return;
    }
    const existing = db.prepare('SELECT id, code, name, email, username, mobile FROM users WHERE id = ?').get(id) as
      | { id: number; code: string; name: string; email: string; username: string | null; mobile: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const nextEmail = parsed.data.email ?? existing.email;
    if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(nextEmail, id)) {
      res.status(409).json({ error: 'Another account uses that email.' });
      return;
    }
    const nextUsername = parsed.data.username === '' ? null : parsed.data.username ?? existing.username;
    if (nextUsername && db.prepare('SELECT 1 FROM users WHERE username = ? AND id != ?').get(nextUsername, id)) {
      res.status(409).json({ error: 'That username is already taken.' });
      return;
    }

    db.prepare('UPDATE users SET name = ?, email = ?, username = ?, mobile = ? WHERE id = ?').run(
      parsed.data.name ?? existing.name,
      nextEmail,
      nextUsername,
      parsed.data.mobile ?? existing.mobile,
      id
    );
    logActivity(db, req.user!.id, 'UPDATED', 'USER', existing.code, `${req.user!.name} updated ${parsed.data.name ?? existing.name}`);
    res.json({ ok: true });
  });

  // Activate / Deactivate user (Rule A6, A9)
  router.post('/users/:id/active', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const active = Boolean(req.body?.isActive);
    const user = db.prepare('SELECT id, code, name, role, is_active FROM users WHERE id = ?').get(id) as
      | { id: number; code: string; name: string; role: string; is_active: number }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    // Rule A9: Cannot deactivate the last active admin
    if (!active && user.role === 'ADMIN') {
      const adminCount = db
        .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'ADMIN' AND is_active = 1 AND id != ?")
        .get(id) as { cnt: number };
      if ((adminCount?.cnt ?? 0) === 0) {
        res.status(400).json({ error: 'Cannot deactivate the last active admin account.' });
        return;
      }
    }

    db.prepare('UPDATE users SET is_active = ?, deactivated_at = ? WHERE id = ?').run(
      active ? 1 : 0,
      active ? null : new Date().toISOString(),
      id
    );
    logActivity(db, req.user!.id, active ? 'ACTIVATED' : 'DEACTIVATED', 'USER', user.code, `${req.user!.name} ${active ? 'activated' : 'deactivated'} ${user.name}`);
    res.json({ ok: true });
  });

  // Bulk deactivate learners
  router.post('/learners/bulk-deactivate', (req: AuthedRequest, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isFinite) : [];
    const now = new Date().toISOString();
    for (const id of ids) {
      db.prepare("UPDATE users SET is_active = 0, deactivated_at = ? WHERE id = ? AND role = 'LEARNER'").run(now, id);
    }
    logActivity(db, req.user!.id, 'DEACTIVATED', 'LEARNER', 'BULK', `${req.user!.name} deactivated ${ids.length} learner(s)`);
    res.json({ ok: true, count: ids.length });
  });

  // Admin reset password -> returns one-time temp password (Rule A4)
  router.post('/users/:id/reset-password', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const user = db.prepare('SELECT id, code, name, email FROM users WHERE id = ?').get(id) as
      | { id: number; code: string; name: string; email: string }
      | undefined;
    if (!user) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const tempPassword = generateTempPassword();
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 1, failed_logins = 0, locked_until = NULL WHERE id = ?').run(
      hashPassword(tempPassword),
      id
    );
    logActivity(db, req.user!.id, 'RESET_PASSWORD', 'USER', user.code, `${req.user!.name} issued temporary password for ${user.name}`);
    res.json({ tempPassword, name: user.name, email: user.email });
  });

  // Holidays & Batch Schedules (S9, C2, C3, C4)
  router.get('/holidays', (req, res) => {
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const holidays = batchId
      ? db
          .prepare(
            `SELECT h.*, b.name as batch_name FROM holidays h
             LEFT JOIN batches b ON b.id = h.batch_id
             WHERE h.batch_id IS NULL OR h.batch_id = ? ORDER BY h.date ASC`
          )
          .all(batchId)
      : db
          .prepare(
            `SELECT h.*, b.name as batch_name FROM holidays h
             LEFT JOIN batches b ON b.id = h.batch_id
             ORDER BY h.date ASC`
          )
          .all();

    const schedules = db
      .prepare(
        `SELECT bs.*, b.name as batch_name, b.code as batch_code
         FROM batch_schedules bs JOIN batches b ON b.id = bs.batch_id
         ORDER BY b.name ASC, bs.effective_from DESC`
      )
      .all();

    res.json({ holidays, schedules });
  });

  router.post('/holidays', (req: AuthedRequest, res) => {
    const parsed = holidaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid holiday entry.' });
      return;
    }

    const { batchId, date, name, kind, confirm } = parsed.data;
    if (kind === 'OFF') {
      const impacted = countMarksOnDate(db, batchId ?? null, date);
      if (impacted > 0 && !confirm) {
        res.status(409).json({
          requiresConfirm: true,
          impactedMarks: impacted,
          warning: `${impacted} existing mark${impacted > 1 ? 's' : ''} on ${date} will stop counting in percentages (marks stay saved).`,
        });
        return;
      }
    }

    const ins = db
      .prepare('INSERT INTO holidays (batch_id, date, name, kind, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(batchId ?? null, date, name, kind, req.user!.id, new Date().toISOString());

    logActivity(
      db,
      req.user!.id,
      kind === 'EXTRA_CLASS' ? 'ADDED_EXTRA_CLASS' : 'ADDED_HOLIDAY',
      'HOLIDAY',
      String(ins.lastInsertRowid),
      `${req.user!.name} added ${kind === 'EXTRA_CLASS' ? 'extra class' : 'holiday'}: ${name} (${date})`
    );
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  });

  router.delete('/holidays/:id', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM holidays WHERE id = ?').run(id);
    logActivity(db, req.user!.id, 'DELETED', 'HOLIDAY', String(id), `${req.user!.name} removed holiday entry`);
    res.json({ ok: true });
  });

  router.post('/schedules', (req: AuthedRequest, res) => {
    const parsed = scheduleChangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid schedule.' });
      return;
    }
    const { batchId, weekdays, effectiveFrom, confirm } = parsed.data;
    const batch = db.prepare('SELECT id, code, name FROM batches WHERE id = ?').get(batchId) as
      | { id: number; code: string; name: string }
      | undefined;
    if (!batch) {
      res.status(404).json({ error: 'Batch not found.' });
      return;
    }

    // Rule C4: warn if turning already-marked days on/after effectiveFrom into non-working days
    const allowedWeekdays = new Set(weekdays.split(',').filter(Boolean).map(Number));
    const markedDates = db
      .prepare('SELECT date, COUNT(*) as cnt FROM attendance WHERE batch_id = ? AND date >= ? GROUP BY date')
      .all(batchId, effectiveFrom) as Array<{ date: string; cnt: number }>;

    let impactedMarks = 0;
    for (const row of markedDates) {
      const [y, m, d] = row.date.split('-').map(Number);
      const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      if (!allowedWeekdays.has(wd)) impactedMarks += row.cnt;
    }

    if (impactedMarks > 0 && !confirm) {
      res.status(409).json({
        requiresConfirm: true,
        impactedMarks,
        warning: `${impactedMarks} existing mark${impactedMarks > 1 ? 's' : ''} on or after ${effectiveFrom} will stop counting.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const existing = db
      .prepare('SELECT id FROM batch_schedules WHERE batch_id = ? AND effective_from = ?')
      .get(batchId, effectiveFrom) as { id: number } | undefined;
    if (existing) {
      db.prepare('UPDATE batch_schedules SET weekdays = ?, created_by = ?, created_at = ? WHERE id = ?').run(
        weekdays,
        req.user!.id,
        now,
        existing.id
      );
    } else {
      db.prepare('INSERT INTO batch_schedules (batch_id, weekdays, effective_from, created_by, created_at) VALUES (?, ?, ?, ?, ?)').run(
        batchId,
        weekdays,
        effectiveFrom,
        req.user!.id,
        now
      );
    }
    logActivity(db, req.user!.id, 'UPDATED_SCHEDULE', 'BATCH', batch.code, `${req.user!.name} updated working days for ${batch.name} from ${effectiveFrom}`);
    res.json({ ok: true });
  });

  // Settings (S16)
  router.get('/settings', (_req, res) => {
    res.json({
      trainerEditWindowDays: getSettingInt(db, 'trainer_edit_window_days', 3),
      pastLeaveWindowDays: getSettingInt(db, 'past_leave_window_days', 2),
      lateAfterMinutes: getSettingInt(db, 'late_after_minutes', 15),
    });
  });

  router.put('/settings', (req: AuthedRequest, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings values.' });
      return;
    }
    const now = new Date().toISOString();
    const upsert = db.prepare(
      'INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at'
    );
    upsert.run('trainer_edit_window_days', String(parsed.data.trainerEditWindowDays), req.user!.id, now);
    upsert.run('past_leave_window_days', String(parsed.data.pastLeaveWindowDays), req.user!.id, now);
    upsert.run('late_after_minutes', String(parsed.data.lateAfterMinutes), req.user!.id, now);
    logActivity(db, req.user!.id, 'UPDATED_SETTINGS', 'SETTINGS', 'RULES', `${req.user!.name} updated attendance rules`);
    res.json({ ok: true });
  });

  // Requests (Password reset + Old day mark from trainers)
  router.get('/requests', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT ar.*, reqBy.name as requested_by_name, target.name as target_user_name, target.email as target_user_email,
                b.name as batch_name, resBy.name as resolved_by_name
         FROM admin_requests ar
         LEFT JOIN users reqBy ON reqBy.id = ar.requested_by
         LEFT JOIN users target ON target.id = ar.target_user_id
         LEFT JOIN batches b ON b.id = ar.batch_id
         LEFT JOIN users resBy ON resBy.id = ar.resolved_by
         ORDER BY CASE WHEN ar.status = 'PENDING' THEN 0 ELSE 1 END, ar.created_at DESC`
      )
      .all();

    res.json({ requests: rows });
  });

  router.post('/requests/:id/resolve', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const reqRow = db.prepare('SELECT * FROM admin_requests WHERE id = ?').get(id) as
      | {
          id: number;
          type: 'PASSWORD_RESET' | 'OLD_DAY_MARK';
          target_user_id: number | null;
          status: string;
        }
      | undefined;
    if (!reqRow) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    const action = req.body?.action === 'DISMISS' ? 'DISMISSED' : 'RESOLVED';
    let tempPassword: string | null = null;

    if (action === 'RESOLVED' && reqRow.type === 'PASSWORD_RESET' && reqRow.target_user_id) {
      tempPassword = generateTempPassword();
      db.prepare('UPDATE users SET password_hash = ?, must_change_password = 1, failed_logins = 0, locked_until = NULL WHERE id = ?').run(
        hashPassword(tempPassword),
        reqRow.target_user_id
      );
    }

    db.prepare('UPDATE admin_requests SET status = ?, resolved_by = ?, resolved_at = ?, resolution_note = ? WHERE id = ?').run(
      action,
      req.user!.id,
      new Date().toISOString(),
      req.body?.note || null,
      id
    );
    logActivity(db, req.user!.id, action, 'REQUEST', String(id), `${req.user!.name} ${action.toLowerCase()} admin request #${id}`);
    res.json({ ok: true, tempPassword });
  });

  return router;
}
