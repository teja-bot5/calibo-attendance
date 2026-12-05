import { SignJWT, jwtVerify } from 'jose';
import type { NextFunction, Request, Response } from 'express';
import { getJwtSecret } from './config.ts';
import { DB } from './db.ts';

export type UserRole = 'ADMIN' | 'TRAINER' | 'LEARNER';

export interface AuthUser {
  id: number;
  code: string;
  name: string;
  email: string;
  username: string | null;
  role: UserRole;
  mustChangePassword: boolean;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

const SESSION_COOKIE = 'calibo_session';

export async function signSessionToken(userId: number, role: UserRole, rememberMe: boolean): Promise<string> {
  const expiresIn = rememberMe ? '30d' : '12h';
  return new SignJWT({ sub: String(userId), role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<{ userId: number; role: UserRole } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const userId = Number(payload.sub);
    const role = payload.role as UserRole;
    if (!Number.isFinite(userId) || !['ADMIN', 'TRAINER', 'LEARNER'].includes(role)) {
      return null;
    }
    return { userId, role };
  } catch {
    return null;
  }
}

export function parseCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string, rememberMe: boolean): void {
  const maxAgeMs = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    const cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${Math.floor(maxAgeMs / 1000)}; HttpOnly; Secure; SameSite=None; Partitioned`;
    res.setHeader('Set-Cookie', cookie);
  } else {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: maxAgeMs,
      path: '/',
    });
  }
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`);
  } else {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }
}

export function extractToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return parseCookie(req.headers.cookie, SESSION_COOKIE);
}

export function createAuthMiddleware(db: DB) {
  return async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const usedCookie = !req.headers.authorization && Boolean(parseCookie(req.headers.cookie, SESSION_COOKIE));
    // CSRF guard for cookie-authenticated state-changing calls
    if (usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const requestedWith = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      let originOk = false;
      if (origin && host) {
        try {
          originOk = new URL(origin).host === String(host);
        } catch {
          originOk = false;
        }
      }
      if (requestedWith !== 'CaliboApp' && !originOk) {
        res.status(403).json({ error: 'Request verification failed. Please reload and try again.' });
        return;
      }
    }

    const token = extractToken(req);
    if (!token) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }

    const verified = await verifySessionToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
      return;
    }

    const userRow = db
      .prepare(
        'SELECT id, code, name, email, username, role, is_active, must_change_password FROM users WHERE id = ?'
      )
      .get(verified.userId) as
      | {
          id: number;
          code: string;
          name: string;
          email: string;
          username: string | null;
          role: UserRole;
          is_active: number;
          must_change_password: number;
        }
      | undefined;

    if (!userRow || userRow.is_active !== 1) {
      res.status(401).json({ error: 'This account is inactive or no longer exists.' });
      return;
    }

    req.user = {
      id: userRow.id,
      code: userRow.code,
      name: userRow.name,
      email: userRow.email,
      username: userRow.username,
      role: userRow.role,
      mustChangePassword: userRow.must_change_password === 1,
    };
    next();
  };
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    next();
  };
}
