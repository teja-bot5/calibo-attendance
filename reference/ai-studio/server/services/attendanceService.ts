import { DB, getSettingInt } from '../db.ts';
import { AuthUser } from '../auth.ts';
import { addDays, diffDays, getIstToday } from '../../src/shared/date.ts';
import { AttendanceStatus } from '../../src/shared/percentage.ts';
import { BatchRow, getBatchHolidays, getBatchSchedules, resolveDayStatus } from './calendarService.ts';
import { logActivity, notify } from './notificationService.ts';

export class ServiceError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface RosterEntry {
  learnerId: number;
  code: string;
  name: string;
  email: string;
  mobile: string;
  status: AttendanceStatus | null;
  markedByName: string | null;
  markedAt: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
  lockedByLeave: boolean;
  leaveInfo: { id: number; code: string; status: string; approvedByName: string | null; leaveType: string } | null;
  pendingLeaveInfo: { id: number; code: string; leaveType: string; fromDate: string; toDate: string } | null;
}

export function assertTrainerAssigned(db: DB, trainerId: number, batchId: number): void {
  const row = db
    .prepare('SELECT 1 FROM trainer_batches WHERE trainer_id = ? AND batch_id = ?')
    .get(trainerId, batchId);
  if (!row) {
    throw new ServiceError(404, 'Not found');
  }
}

export function getBatchDayRoster(db: DB, batchId: number, date: string, actor: AuthUser) {
  const batch = db
    .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at FROM batches WHERE id = ?')
    .get(batchId) as BatchRow | undefined;

  if (!batch) {
    throw new ServiceError(404, 'Not found');
  }
  if (actor.role === 'TRAINER') {
    assertTrainerAssigned(db, actor.id, batchId);
  }

  const today = getIstToday();
  const editWindowDays = getSettingInt(db, 'trainer_edit_window_days', 3);
  const lateAfterMinutes = getSettingInt(db, 'late_after_minutes', 15);
  const schedules = getBatchSchedules(db, batchId);
  const holidays = getBatchHolidays(db, batchId);
  const dayCheck = resolveDayStatus(batch, schedules, holidays, date);

  const daysAgo = diffDays(date, today);
  const editUntilDate = addDays(date, editWindowDays);
  const isFuture = date > today;
  const withinTrainerWindow = daysAgo >= 0 && daysAgo <= editWindowDays;

  let canEdit = true;
  let lockReason: string | null = null;

  if (batch.status === 'COMPLETED') {
    canEdit = false;
    lockReason = 'Batch is completed and read-only.';
  } else if (batch.status === 'INACTIVE') {
    canEdit = false;
    lockReason = 'Batch is inactive.';
  } else if (isFuture) {
    canEdit = false;
    lockReason = 'Future dates cannot be marked.';
  } else if (!dayCheck.isWorking) {
    canEdit = false;
    lockReason = dayCheck.reason ? `Non-working day: ${dayCheck.reason}` : 'Non-working day.';
  } else if (actor.role === 'TRAINER' && !withinTrainerWindow) {
    canEdit = false;
    lockReason = `This day is past the ${editWindowDays}-day edit window. Ask the admin to change it.`;
  }

  // Rule M2: Only active learners assigned to that batch on that date
  const learners = db
    .prepare(
      `SELECT u.id, u.code, u.name, u.email, u.mobile
       FROM learner_batches lb
       JOIN users u ON u.id = lb.learner_id
       WHERE lb.batch_id = ?
         AND u.role = 'LEARNER'
         AND u.is_active = 1
         AND lb.start_date <= ?
         AND (lb.end_date IS NULL OR lb.end_date >= ?)
       ORDER BY u.name ASC`
    )
    .all(batchId, date, date) as Array<{ id: number; code: string; name: string; email: string; mobile: string }>;

  const attRows = db
    .prepare(
      `SELECT a.learner_id, a.status, a.marked_at, a.updated_at, a.leave_id,
              m.name as marked_by_name, u.name as updated_by_name
       FROM attendance a
       JOIN users m ON m.id = a.marked_by
       LEFT JOIN users u ON u.id = a.updated_by
       WHERE a.batch_id = ? AND a.date = ?`
    )
    .all(batchId, date) as Array<{
    learner_id: number;
    status: AttendanceStatus;
    marked_at: string;
    updated_at: string | null;
    leave_id: number | null;
    marked_by_name: string;
    updated_by_name: string | null;
  }>;

  const attMap = new Map(attRows.map((r) => [r.learner_id, r]));

  const leaveRows = db
    .prepare(
      `SELECT l.id, l.code, l.learner_id, l.leave_type, l.from_date, l.to_date, l.status, d.name as decided_by_name
       FROM leave_applications l
       LEFT JOIN users d ON d.id = l.decided_by
       WHERE l.batch_id = ?
         AND l.from_date <= ?
         AND l.to_date >= ?
         AND l.status IN ('APPROVED', 'PENDING')`
    )
    .all(batchId, date, date) as Array<{
    id: number;
    code: string;
    learner_id: number;
    leave_type: string;
    from_date: string;
    to_date: string;
    status: string;
    decided_by_name: string | null;
  }>;

  let lastMarkedAt: string | null = null;
  let lastMarkedBy: string | null = null;

  const roster: RosterEntry[] = learners.map((l) => {
    const att = attMap.get(l.id);
    if (att) {
      const ts = att.updated_at || att.marked_at;
      const by = att.updated_by_name || att.marked_by_name;
      if (!lastMarkedAt || ts > lastMarkedAt) {
        lastMarkedAt = ts;
        lastMarkedBy = by;
      }
    }
    const approvedLeave = leaveRows.find(
      (lv) => lv.learner_id === l.id && lv.status === 'APPROVED' && lv.leave_type === 'FULL_DAY'
    );
    const pendingLeave = leaveRows.find((lv) => lv.learner_id === l.id && lv.status === 'PENDING');

    const effectiveStatus: AttendanceStatus | null = approvedLeave
      ? 'ON_LEAVE'
      : att
      ? att.status
      : null;

    return {
      learnerId: l.id,
      code: l.code,
      name: l.name,
      email: l.email,
      mobile: l.mobile,
      status: effectiveStatus,
      markedByName: att?.marked_by_name ?? null,
      markedAt: att?.marked_at ?? null,
      updatedByName: att?.updated_by_name ?? null,
      updatedAt: att?.updated_at ?? null,
      lockedByLeave: Boolean(approvedLeave) || att?.status === 'ON_LEAVE',
      leaveInfo: approvedLeave
        ? {
            id: approvedLeave.id,
            code: approvedLeave.code,
            status: approvedLeave.status,
            approvedByName: approvedLeave.decided_by_name,
            leaveType: approvedLeave.leave_type,
          }
        : null,
      pendingLeaveInfo: pendingLeave
        ? {
            id: pendingLeave.id,
            code: pendingLeave.code,
            leaveType: pendingLeave.leave_type,
            fromDate: pendingLeave.from_date,
            toDate: pendingLeave.to_date,
          }
        : null,
    };
  });

  return {
    batch,
    date,
    today,
    dayCheck,
    canEdit,
    lockReason,
    editWindowDays,
    editUntilDate,
    lateAfterMinutes,
    lastMarkedAt,
    lastMarkedBy,
    roster,
  };
}

export function markBatchDay(
  db: DB,
  batchId: number,
  date: string,
  entries: Array<{ learnerId: number; status: 'PRESENT' | 'LATE' | 'ABSENT' }>,
  actor: AuthUser,
  reason?: string
) {
  const batch = db
    .prepare('SELECT id, code, name, course, start_date, end_date, class_start_time, status, completed_at FROM batches WHERE id = ?')
    .get(batchId) as BatchRow | undefined;

  if (!batch) throw new ServiceError(404, 'Not found');
  if (actor.role === 'TRAINER') {
    assertTrainerAssigned(db, actor.id, batchId);
  } else if (actor.role !== 'ADMIN') {
    throw new ServiceError(404, 'Not found');
  }

  if (batch.status !== 'ACTIVE') {
    throw new ServiceError(400, batch.status === 'COMPLETED' ? 'Batch is completed and read-only.' : 'Batch is inactive.');
  }

  const today = getIstToday();
  if (date > today) {
    throw new ServiceError(400, 'Future dates cannot be marked.');
  }

  const schedules = getBatchSchedules(db, batchId);
  const holidays = getBatchHolidays(db, batchId);
  const dayCheck = resolveDayStatus(batch, schedules, holidays, date);
  if (!dayCheck.isWorking) {
    throw new ServiceError(400, dayCheck.reason ? `Cannot mark non-working day (${dayCheck.reason}).` : 'Cannot mark a non-working day.');
  }

  const editWindowDays = getSettingInt(db, 'trainer_edit_window_days', 3);
  const daysAgo = diffDays(date, today);
  if (actor.role === 'TRAINER' && daysAgo > editWindowDays) {
    throw new ServiceError(403, `This day is past the ${editWindowDays}-day edit window. Ask the admin to change it.`);
  }

  const now = new Date().toISOString();
  let updatedCount = 0;

  db.exec('BEGIN');
  try {
    for (const item of entries) {
      // Rule M2: Check active learner assignment on that date
      const eligible = db
        .prepare(
          `SELECT 1 FROM learner_batches lb
           JOIN users u ON u.id = lb.learner_id
           WHERE lb.learner_id = ? AND lb.batch_id = ? AND u.is_active = 1
             AND lb.start_date <= ? AND (lb.end_date IS NULL OR lb.end_date >= ?)`
        )
        .get(item.learnerId, batchId, date, date);

      if (!eligible) {
        throw new ServiceError(400, `Learner ${item.learnerId} is not active in this batch on ${date}.`);
      }

      // Rule M5: Approved full-day leave is locked
      const approvedLeave = db
        .prepare(
          `SELECT id FROM leave_applications
           WHERE learner_id = ? AND batch_id = ? AND status = 'APPROVED' AND leave_type = 'FULL_DAY'
             AND from_date <= ? AND to_date >= ?`
        )
        .get(item.learnerId, batchId, date, date);

      if (approvedLeave) {
        throw new ServiceError(400, 'On leave · approved. Only an admin can revoke the leave first.');
      }

      const existing = db
        .prepare('SELECT id, status FROM attendance WHERE learner_id = ? AND batch_id = ? AND date = ?')
        .get(item.learnerId, batchId, date) as { id: number; status: AttendanceStatus } | undefined;

      if (existing?.status === 'ON_LEAVE') {
        throw new ServiceError(400, 'On leave · approved. Revoke the leave before changing this day.');
      }

      if (existing) {
        if (existing.status !== item.status) {
          if (actor.role === 'ADMIN' && (!reason || reason.trim().length < 3)) {
            throw new ServiceError(400, 'Admin corrections require a reason (at least 3 characters).');
          }
          db.prepare('UPDATE attendance SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(
            item.status,
            actor.id,
            now,
            existing.id
          );
          db.prepare(
            `INSERT INTO attendance_audit_log (attendance_id, learner_id, batch_id, date, old_status, new_status, changed_by, changed_at, reason)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            existing.id,
            item.learnerId,
            batchId,
            date,
            existing.status,
            item.status,
            actor.id,
            now,
            reason?.trim() || (actor.role === 'TRAINER' ? 'Trainer edit within edit window' : 'Admin correction')
          );

          if (actor.role === 'ADMIN') {
            // Rule 9: Learner notified of correction (sees change, NOT the reason!)
            notify(db, {
              userId: item.learnerId,
              kind: 'ATTENDANCE_CORRECTED',
              title: `Attendance updated for ${date}`,
              body: `Your status on ${date} was changed from ${existing.status.toLowerCase()} to ${item.status.toLowerCase()}.`,
              link: `/learner/calendar?month=${date.slice(0, 7)}`,
            });
          }
          updatedCount += 1;
        }
      } else {
        const res = db
          .prepare(
            `INSERT INTO attendance (learner_id, batch_id, date, status, marked_by, marked_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(item.learnerId, batchId, date, item.status, actor.id, now);
        db.prepare(
          `INSERT INTO attendance_audit_log (attendance_id, learner_id, batch_id, date, old_status, new_status, changed_by, changed_at, reason)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)`
        ).run(
          Number(res.lastInsertRowid),
          item.learnerId,
          batchId,
          date,
          item.status,
          actor.id,
          now,
          reason?.trim() || 'Initial marking'
        );
        updatedCount += 1;
      }
    }

    logActivity(
      db,
      actor.id,
      actor.role === 'ADMIN' ? 'CORRECTED' : 'MARKED',
      'BATCH',
      batch.code,
      `${actor.name} saved attendance for ${batch.name} (${date})`
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    saved: true,
    updatedCount,
    roster: getBatchDayRoster(db, batchId, date, actor),
  };
}
