import { Router } from 'express';
import { z } from 'zod';
import { DB } from '../db.ts';
import { AuthedRequest, createAuthMiddleware } from '../auth.ts';
import { getLearnerAssignments } from '../services/statsService.ts';

const feedbackSchema = z.object({
  pagePath: z.string().max(200),
  message: z.string().trim().min(3, 'Please enter at least 3 characters.').max(1000),
});

export function createCommonRouter(db: DB): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  router.use(requireAuth);

  // User Profile Page (/account)
  router.get('/profile', (req: AuthedRequest, res) => {
    const user = db
      .prepare('SELECT id, code, name, email, username, mobile, role, is_active, created_at FROM users WHERE id = ?')
      .get(req.user!.id) as Record<string, unknown> | undefined;

    if (!user) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    let batches: Array<Record<string, unknown>> = [];
    if (req.user!.role === 'LEARNER') {
      batches = getLearnerAssignments(db, req.user!.id).map((a) => ({
        batchId: a.batch_id,
        code: a.batch_code,
        name: a.batch_name,
        course: a.course,
        startDate: a.start_date,
        endDate: a.end_date,
        status: a.batch_status,
      }));
    } else if (req.user!.role === 'TRAINER') {
      batches = db
        .prepare(
          `SELECT b.id as batchId, b.code, b.name, b.course, b.status, tb.is_primary as isPrimary
           FROM trainer_batches tb
           JOIN batches b ON b.id = tb.batch_id
           WHERE tb.trainer_id = ?
           ORDER BY b.name ASC`
        )
        .all(req.user!.id) as Array<Record<string, unknown>>;
    }

    res.json({ profile: user, batches });
  });

  // Notifications
  router.get('/notifications', (req: AuthedRequest, res) => {
    const rows = db
      .prepare(
        `SELECT id, kind, title, body, link, is_read, created_at
         FROM notifications
         WHERE user_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 40`
      )
      .all(req.user!.id);

    const unreadRow = db
      .prepare('SELECT COUNT(*) as cnt FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(req.user!.id) as { cnt: number };

    res.json({ notifications: rows, unreadCount: unreadRow?.cnt ?? 0 });
  });

  router.post('/notifications/:id/read', (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', (req: AuthedRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  // Scoped leave document download
  router.get('/leaves/:id/document', (req: AuthedRequest, res) => {
    const leaveId = Number(req.params.id);
    const leave = db
      .prepare('SELECT learner_id, batch_id, document_name, document_mime, document_data FROM leave_applications WHERE id = ?')
      .get(leaveId) as
      | {
          learner_id: number;
          batch_id: number;
          document_name: string | null;
          document_mime: string | null;
          document_data: string | null;
        }
      | undefined;

    if (!leave || !leave.document_data || !leave.document_mime) {
      res.status(404).json({ error: 'Not found' });
      return;
    }

    if (req.user!.role === 'LEARNER' && leave.learner_id !== req.user!.id) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    if (req.user!.role === 'TRAINER') {
      const assigned = db
        .prepare('SELECT 1 FROM trainer_batches WHERE trainer_id = ? AND batch_id = ?')
        .get(req.user!.id, leave.batch_id);
      if (!assigned) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
    }

    const base64 = leave.document_data.includes(',') ? leave.document_data.split(',')[1] : leave.document_data;
    const buf = Buffer.from(base64, 'base64');
    res.setHeader('Content-Type', leave.document_mime);
    const safeDocName = (leave.document_name || 'document').replace(/[\r\n"]/g, '');
    res.setHeader('Content-Disposition', `inline; filename="${safeDocName}"`);
    res.send(buf);
  });

  // Feedback note (Master Plan p.28)
  router.post('/feedback', (req: AuthedRequest, res) => {
    const parsed = feedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback.' });
      return;
    }
    db.prepare('INSERT INTO feedback_notes (user_id, page_path, message, created_at) VALUES (?, ?, ?, ?)').run(
      req.user!.id,
      parsed.data.pagePath,
      parsed.data.message,
      new Date().toISOString()
    );
    res.json({ ok: true });
  });

  return router;
}
