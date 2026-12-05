import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export type DB = DatabaseSync;

export function createDatabase(dbPath?: string): DB {
  const resolvedPath = dbPath || process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'calibo.db');
  if (resolvedPath !== ':memory:') {
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (resolvedPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  initSchema(db);
  return db;
}

export function initSchema(db: DB): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      username TEXT UNIQUE COLLATE NOCASE,
      mobile TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('ADMIN', 'TRAINER', 'LEARNER')),
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      failed_logins INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      created_at TEXT NOT NULL,
      deactivated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      course TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      class_start_time TEXT NOT NULL DEFAULT '09:30',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'COMPLETED', 'INACTIVE')),
      completed_at TEXT,
      created_at TEXT NOT NULL,
      CHECK(start_date <= end_date)
    );

    CREATE TABLE IF NOT EXISTS batch_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      weekdays TEXT NOT NULL,
      effective_from TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      UNIQUE(batch_id, effective_from)
    );

    CREATE TABLE IF NOT EXISTS trainer_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      is_primary INTEGER NOT NULL DEFAULT 0,
      assigned_at TEXT NOT NULL,
      UNIQUE(trainer_id, batch_id)
    );

    CREATE TABLE IF NOT EXISTS learner_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT,
      assigned_at TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_learner_one_active_batch
      ON learner_batches(learner_id)
      WHERE end_date IS NULL;

    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      batch_id INTEGER REFERENCES batches(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'OFF' CHECK(kind IN ('OFF', 'EXTRA_CLASS')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leave_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      leave_type TEXT NOT NULL CHECK(leave_type IN ('FULL_DAY', 'HALF_DAY')),
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      document_name TEXT,
      document_mime TEXT,
      document_data TEXT,
      document_size INTEGER,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'REVOKED')),
      applied_at TEXT NOT NULL,
      decided_by INTEGER REFERENCES users(id),
      decided_at TEXT,
      remarks TEXT,
      revoked_by INTEGER REFERENCES users(id),
      revoked_at TEXT,
      revoke_reason TEXT
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      learner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PRESENT', 'LATE', 'ABSENT', 'ON_LEAVE')),
      marked_by INTEGER NOT NULL REFERENCES users(id),
      marked_at TEXT NOT NULL,
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT,
      leave_id INTEGER REFERENCES leave_applications(id),
      UNIQUE(learner_id, batch_id, date)
    );

    CREATE TABLE IF NOT EXISTS attendance_audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      attendance_id INTEGER REFERENCES attendance(id) ON DELETE SET NULL,
      learner_id INTEGER NOT NULL REFERENCES users(id),
      batch_id INTEGER NOT NULL REFERENCES batches(id),
      date TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT NOT NULL,
      changed_by INTEGER NOT NULL REFERENCES users(id),
      changed_at TEXT NOT NULL,
      reason TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      link TEXT NOT NULL,
      dedupe_key TEXT UNIQUE,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('PASSWORD_RESET', 'OLD_DAY_MARK')),
      requested_by INTEGER REFERENCES users(id),
      target_user_id INTEGER REFERENCES users(id),
      batch_id INTEGER REFERENCES batches(id),
      target_date TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'RESOLVED', 'DISMISSED')),
      resolved_by INTEGER REFERENCES users(id),
      resolved_at TEXT,
      resolution_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id),
      verb TEXT NOT NULL,
      object_type TEXT NOT NULL,
      object_id TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      page_path TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_batch_date ON attendance(batch_id, date);
    CREATE INDEX IF NOT EXISTS idx_attendance_learner_date ON attendance(learner_id, date);
    CREATE INDEX IF NOT EXISTS idx_leave_batch_status ON leave_applications(batch_id, status);
    CREATE INDEX IF NOT EXISTS idx_leave_learner ON leave_applications(learner_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  // Ensure default app_settings exist
  const now = new Date().toISOString();
  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  insertSetting.run('trainer_edit_window_days', '3', now);
  insertSetting.run('past_leave_window_days', '2', now);
  insertSetting.run('late_after_minutes', '15', now);
}

export function getNextCode(db: DB, table: 'users' | 'batches' | 'leave_applications', prefix: string): string {
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM ${table}`).get() as { cnt: number };
  let num = (row?.cnt ?? 0) + 1;
  while (true) {
    const candidate = `${prefix}-${String(num).padStart(3, '0')}`;
    const existing = db.prepare(`SELECT 1 FROM ${table} WHERE code = ?`).get(candidate);
    if (!existing) return candidate;
    num += 1;
  }
}

export function getSettingInt(db: DB, key: string, fallback: number): number {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  if (!row) return fallback;
  const parsed = Number.parseInt(row.value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}
