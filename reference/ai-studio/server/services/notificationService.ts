import { DB } from '../db.ts';
import { getIstNowParts } from '../../src/shared/date.ts';
import { getBatchHolidays, getBatchSchedules, resolveDayStatus } from './calendarService.ts';

export interface NotifyInput {
  userId: number;
  kind: string;
  title: string;
  body: string;
  link: string;
  dedupeKey?: string;
}

/**
 * Rule 9: Single notify() function for all 8 in-app notification events.
 */
export function notify(db: DB, input: NotifyInput): void {
  const now = new Date().toISOString();
  if (input.dedupeKey) {
    db.prepare(
      `INSERT OR IGNORE INTO notifications (user_id, kind, title, body, link, dedupe_key, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(input.userId, input.kind, input.title, input.body, input.link, input.dedupeKey, now);
  } else {
    db.prepare(
      `INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 0, ?)`
    ).run(input.userId, input.kind, input.title, input.body, input.link, now);
  }
}

export function logActivity(
  db: DB,
  actorId: number | null,
  verb: string,
  objectType: string,
  objectId: string | number,
  summary: string
): void {
  db.prepare(
    'INSERT INTO activity_log (actor_id, verb, object_type, object_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actorId, verb, objectType, String(objectId), summary, new Date().toISOString());
}

/**
 * 11:00 AM IST check for unmarked working-day batches (notifies trainers and admins once per day).
 */
export function runUnmarked11AmCheck(db: DB): { notifiedCount: number } {
  const { date: today, totalMinutes } = getIstNowParts();
  if (totalMinutes < 11 * 60) {
    return { notifiedCount: 0 };
  }

  const activeBatches = db
    .prepare("SELECT id, code, name, start_date, end_date FROM batches WHERE status = 'ACTIVE'")
    .all() as Array<{ id: number; code: string; name: string; start_date: string; end_date: string }>;

  const admins = db
    .prepare("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1")
    .all() as Array<{ id: number }>;

  let count = 0;

  for (const batch of activeBatches) {
    const schedules = getBatchSchedules(db, batch.id);
    const holidays = getBatchHolidays(db, batch.id);
    const dayStatus = resolveDayStatus(batch, schedules, holidays, today);
    if (!dayStatus.isWorking) continue;

    const activeLearnersRow = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM learner_batches lb
         JOIN users u ON u.id = lb.learner_id
         WHERE lb.batch_id = ? AND u.is_active = 1
           AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
      )
      .get(batch.id, today, today) as { cnt: number };

    if ((activeLearnersRow?.cnt ?? 0) === 0) continue;

    const markedCountRow = db
      .prepare(
        `SELECT COUNT(*) as cnt FROM attendance a
         JOIN users u ON u.id = a.learner_id
         WHERE a.batch_id = ? AND a.date = ? AND u.is_active = 1`
      )
      .get(batch.id, today) as { cnt: number };

    if ((markedCountRow?.cnt ?? 0) >= activeLearnersRow.cnt) continue;

    const trainers = db
      .prepare(
        `SELECT tb.trainer_id FROM trainer_batches tb
         JOIN users u ON u.id = tb.trainer_id
         WHERE tb.batch_id = ? AND u.is_active = 1`
      )
      .all(batch.id) as Array<{ trainer_id: number }>;

    for (const t of trainers) {
      const dedupeKey = `unmarked:${today}:batch:${batch.id}:user:${t.trainer_id}`;
      notify(db, {
        userId: t.trainer_id,
        kind: 'BATCH_NOT_MARKED',
        title: `${batch.name} not marked yet`,
        body: `Attendance for ${today} is still incomplete after 11:00 AM.`,
        link: `/trainer/mark?batchId=${batch.id}&date=${today}`,
        dedupeKey,
      });
      count += 1;
    }

    for (const a of admins) {
      const dedupeKey = `unmarked:${today}:batch:${batch.id}:user:${a.id}`;
      notify(db, {
        userId: a.id,
        kind: 'BATCH_NOT_MARKED',
        title: `${batch.name} not marked yet`,
        body: `Trainer has not finished marking ${batch.name} for ${today}.`,
        link: `/admin/attendance?batchId=${batch.id}&date=${today}`,
        dedupeKey,
      });
      count += 1;
    }
  }

  return { notifiedCount: count };
}
