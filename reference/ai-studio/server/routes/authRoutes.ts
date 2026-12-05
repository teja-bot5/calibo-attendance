import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { DB } from '../db.ts';
import {
  AuthedRequest,
  clearSessionCookie,
  createAuthMiddleware,
  setSessionCookie,
  signSessionToken,
  UserRole,
} from '../auth.ts';
import { hashPassword, verifyPassword } from '../seed.ts';
import { logActivity, notify } from '../services/notificationService.ts';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Please enter your email or username.'),
  password: z.string().min(1, 'Please enter your password.'),
  rememberMe: z.boolean().optional().default(false),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const resetSchema = z.object({
  token: z.string().min(10, 'Invalid reset link.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

const adminResetReqSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or username.'),
  note: z.string().trim().max(300).optional(),
});

export function createAuthRouter(db: DB): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login details.' });
      return;
    }

    const { identifier, password, rememberMe } = parsed.data;
    const user = db
      .prepare(
        `SELECT id, code, name, email, username, password_hash, role, is_active, must_change_password, failed_logins, locked_until
         FROM users WHERE email = ? OR username = ?`
      )
      .get(identifier, identifier) as
      | {
          id: number;
          code: string;
          name: string;
          email: string;
          username: string | null;
          password_hash: string;
          role: UserRole;
          is_active: number;
          must_change_password: number;
          failed_logins: number;
          locked_until: string | null;
        }
      | undefined;

    if (!user) {
      res.status(401).json({ error: "That email and password don't match." });
      return;
    }

    // Rule A6: Deactivated users can't log in
    if (user.is_active !== 1) {
      res.status(403).json({ error: 'This account has been deactivated. Contact the academy admin.' });
      return;
    }

    // Rule A5: 5 wrong passwords in 15 min -> locked for 15 min
    const now = Date.now();
    if (user.locked_until && new Date(user.locked_until).getTime() > now) {
      const minsLeft = Math.max(1, Math.ceil((new Date(user.locked_until).getTime() - now) / 60_000));
      res.status(429).json({ error: `Too many failed attempts. Try again in ${minsLeft} minute${minsLeft > 1 ? 's' : ''}.` });
      return;
    }

    const valid = verifyPassword(password, user.password_hash);
    if (!valid) {
      const nextFails = (user.locked_until && new Date(user.locked_until).getTime() <= now ? 0 : user.failed_logins) + 1;
      if (nextFails >= 5) {
        const lockUntil = new Date(now + 15 * 60_000).toISOString();
        db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(nextFails, lockUntil, user.id);
        res.status(429).json({ error: 'Too many wrong passwords. Sign-in is paused for 15 minutes.' });
        return;
      }
      db.prepare('UPDATE users SET failed_logins = ?, locked_until = NULL WHERE id = ?').run(nextFails, user.id);
      res.status(401).json({ error: "That email and password don't match." });
      return;
    }

    // Success: reset fail count
    db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(user.id);
    const token = await signSessionToken(user.id, user.role, rememberMe);
    setSessionCookie(req, res, token, rememberMe);

    res.json({
      token,
      user: {
        id: user.id,
        code: user.code,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        mustChangePassword: user.must_change_password === 1,
      },
    });
  });

  router.post('/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.user });
  });

  router.post('/change-password', requireAuth, (req: AuthedRequest, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password.' });
      return;
    }

    const row = db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(req.user!.id) as { password_hash: string } | undefined;

    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(400).json({ error: 'Your current password is incorrect.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?').run(nextHash, req.user!.id);
    logActivity(db, req.user!.id, 'CHANGED_PASSWORD', 'USER', req.user!.code, `${req.user!.name} updated their password`);
    res.json({ ok: true });
  });

  // Rule A4: Forgot password link valid 30 min, single use, hash stored
  router.post('/forgot-password', (req, res) => {
    const parsed = forgotSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid email.' });
      return;
    }

    const user = db
      .prepare('SELECT id, email, is_active FROM users WHERE email = ?')
      .get(parsed.data.email) as { id: number; email: string; is_active: number } | undefined;

    if (user && user.is_active === 1) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 30 * 60_000).toISOString();
      db.prepare(
        'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
      ).run(user.id, tokenHash, expiresAt, new Date().toISOString());

      // Never return raw token in response so errors/responses never reveal email existence (Rule A4 & UI/UX Plan)
      console.info(`[Calibo Auth] Password reset link generated for ${user.email}: /reset-password?token=${rawToken}`);
    }

    res.json({
      ok: true,
      message: 'If this email is registered, a reset link is on its way.',
    });
  });

  router.get('/reset-password/check', (req, res) => {
    const rawToken = String(req.query.token || '');
    if (!rawToken) {
      res.status(400).json({ valid: false, error: 'This reset link is invalid.' });
      return;
    }
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const row = db
      .prepare('SELECT id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?')
      .get(tokenHash) as { id: number; expires_at: string; used_at: string | null } | undefined;

    if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
      res.status(400).json({ valid: false, error: 'This reset link has expired or already been used.' });
      return;
    }
    res.json({ valid: true });
  });

  router.post('/reset-password', async (req, res) => {
    const parsed = resetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
      return;
    }

    const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
    const row = db
      .prepare(
        `SELECT prt.id, prt.user_id, prt.expires_at, prt.used_at, u.role, u.is_active, u.code, u.name, u.email, u.username
         FROM password_reset_tokens prt
         JOIN users u ON u.id = prt.user_id
         WHERE prt.token_hash = ?`
      )
      .get(tokenHash) as
      | {
          id: number;
          user_id: number;
          expires_at: string;
          used_at: string | null;
          role: UserRole;
          is_active: number;
          code: string;
          name: string;
          email: string;
          username: string | null;
        }
      | undefined;

    if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
      res.status(400).json({ error: 'This reset link has expired or already been used.' });
      return;
    }
    if (row.is_active !== 1) {
      res.status(403).json({ error: 'This account is inactive.' });
      return;
    }

    const nextHash = hashPassword(parsed.data.newPassword);
    const now = new Date().toISOString();
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, failed_logins = 0, locked_until = NULL WHERE id = ?').run(
        nextHash,
        row.user_id
      );
      db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(now, row.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const sessionToken = await signSessionToken(row.user_id, row.role, false);
    setSessionCookie(req, res, sessionToken, false);
    res.json({
      token: sessionToken,
      user: {
        id: row.user_id,
        code: row.code,
        name: row.name,
        email: row.email,
        username: row.username,
        role: row.role,
        mustChangePassword: false,
      },
    });
  });

  // Backup flow: "No access to email? Ask the admin"
  router.post('/request-admin-reset', (req, res) => {
    const parsed = adminResetReqSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter your email or username.' });
      return;
    }

    const user = db
      .prepare('SELECT id, name, email, is_active FROM users WHERE email = ? OR username = ?')
      .get(parsed.data.identifier, parsed.data.identifier) as
      | { id: number; name: string; email: string; is_active: number }
      | undefined;

    if (user && user.is_active === 1) {
      const existing = db
        .prepare("SELECT 1 FROM admin_requests WHERE type = 'PASSWORD_RESET' AND target_user_id = ? AND status = 'PENDING'")
        .get(user.id);
      if (!existing) {
        db.prepare(
          `INSERT INTO admin_requests (type, requested_by, target_user_id, details_json, status, created_at)
           VALUES ('PASSWORD_RESET', ?, ?, ?, 'PENDING', ?)`
        ).run(
          user.id,
          user.id,
          JSON.stringify({ identifier: parsed.data.identifier, note: parsed.data.note || 'No access to email' }),
          new Date().toISOString()
        );

        const admins = db.prepare("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1").all() as Array<{ id: number }>;
        for (const a of admins) {
          notify(db, {
            userId: a.id,
            kind: 'PASSWORD_RESET_REQUESTED',
            title: `Password reset requested by ${user.name}`,
            body: 'Review and issue a temporary password in Requests.',
            link: '/admin/requests',
          });
        }
      }
    }

    res.json({
      ok: true,
      message: 'If your account exists, a reset request has been sent to the academy admin.',
    });
  });

  return router;
}
