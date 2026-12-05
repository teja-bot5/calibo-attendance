import crypto from 'node:crypto';

export type LeaveApproversMode = 'both' | 'trainer' | 'admin';

const ephemeralSecret = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): Uint8Array {
  const raw = process.env.JWT_SECRET?.trim() || ephemeralSecret;
  return new TextEncoder().encode(raw);
}

export function getLeaveApproversMode(): LeaveApproversMode {
  const val = (process.env.LEAVE_APPROVERS || 'both').trim().toLowerCase();
  if (val === 'trainer' || val === 'admin' || val === 'both') return val;
  return 'both';
}

export function getAppUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}
