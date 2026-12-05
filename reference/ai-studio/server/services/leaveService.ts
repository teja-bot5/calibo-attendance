import { DB, getNextCode, getSettingInt } from '../db.ts';
import { AuthUser } from '../auth.ts';
import { getLeaveApproversMode } from '../config.ts';
import { addDays, formatShortDate, getIstToday, listDateRange } from '../../src/shared/date.ts';
import { BatchRow, getBatchHolidays, getBatchSchedules, getWorkingDatesInRange, resolveDayStatus } from './calendarService.ts';
import { ServiceError } from './attendanceService.ts';
import { logActivity, notify } from './notificationService.ts';

export interface ApplyLeaveInput {
  leaveType: 'FULL_DAY' | 'HALF_DAY';
  fromDate: string;
  toDate: string;
  reason: string;
  documentName?: string | null;
  documentMime?: string | null;
  documentData?: string | null;
  documentSize?: number | null;
}

export function applyForLeave(db: DB, learner: AuthUser, input: ApplyLeaveInput) {
  if (learner.role !== 'LEARNER') {
    throw new ServiceError(403, 'Only learners can apply for leave.');
  }
  const toDate = input.leaveType === 'HALF_DAY' ? input.fromDate : input.toDate;
  if (!input.fromDate || !toDate || input.fromDate > toDate) {
    throw new ServiceError(400, 'End date must be on or after start date.');
  }
  if (!input.reason || input.reason.trim().length < 5) {
    throw new ServiceError(400, 'Reason must be at least 5 characters.');
  }
  if (input.documentSize && input.documentSize > 2 * 1024 * 1024) {
    throw new ServiceError(400, 'Supporting document must be 2 MB or smaller.');
  }
  if (input.documentMime && !['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'].includes(input.documentMime)) {
    throw new ServiceError(400, 'Document must be a PDF or JPG/PNG image.');
  }

  // Rule L1: Active learner in an active batch
  const activeAssignment = db
    .prepare(
      `SELECT lb.batch_id, lb.start_date, b.name as batch_name, b.code as batch_code,
              b.start_date as batch_start, b.end_date as batch_end, b.status as batch_status
       FROM learner_batches lb
       JOIN batches b ON b.id = lb.batch_id
       WHERE lb.learner_id = ? AND lb.end_date IS NULL`
    )
    .get(learner.id) as
    | {
        batch_id: number;
        start_date: string;
        batch_name: string;
        batch_code: string;
        batch_start: string;
        batch_end: string;
        batch_status: string;
      }
    | undefined;

  if (!activeAssignment || activeAssignment.batch_status !== 'ACTIVE') {
    throw new ServiceError(400, 'You must be in an active batch to apply for leave.');
  }

  // Rule L3: Dates lie within the batch & assignment and include at least 1 working day
  if (input.fromDate < activeAssignment.batch_start || toDate > activeAssignment.batch_end) {
    throw new ServiceError(
      400,
      `Leave dates must fall inside your batch dates (${formatShortDate(activeAssignment.batch_start)} – ${formatShortDate(activeAssignment.batch_end)}).`
    );
  }
  if (input.fromDate < activeAssignment.start_date) {
    throw new ServiceError(400, `Leave cannot start before your batch join date (${formatShortDate(activeAssignment.start_date)}).`);
  }

  // Rule L4: Past dates allowed up to configurable window
  const today = getIstToday();
  const pastWindow = getSettingInt(db, 'past_leave_window_days', 2);
  const earliestAllowed = addDays(today, -pastWindow);
  if (input.fromDate < earliestAllowed) {
    throw new ServiceError(400, `Past-date leave can only be applied up to ${pastWindow} days back.`);
  }

  const workingDays = getWorkingDatesInRange(
    db,
    { id: activeAssignment.batch_id, start_date: activeAssignment.batch_start, end_date: activeAssignment.batch_end },
    input.fromDate,
    toDate,
    activeAssignment.start_date,
    null
  );
  if (workingDays.length === 0) {
    throw new ServiceError(400, 'Selected dates contain no working class days.');
  }

  const now = new Date().toISOString();
  let createdId = 0;
  let code = '';

  db.exec('BEGIN');
  try {
    // Rule L5: No overlap with learner's own PENDING or APPROVED leave
    const overlap = db
      .prepare(
        `SELECT code, from_date, to_date, status FROM leave_applications
         WHERE learner_id = ?
           AND status IN ('PENDING', 'APPROVED')
           AND from_date <= ?
           AND to_date >= ?`
      )
      .get(learner.id, toDate, input.fromDate) as
      | { code: string; from_date: string; to_date: string; status: string }
      | undefined;

    if (overlap) {
      throw new ServiceError(
        409,
        `You already have a ${overlap.status.toLowerCase()} leave (${overlap.code}) for ${formatShortDate(overlap.from_date)} – ${formatShortDate(overlap.to_date)}.`
      );
    }

    code = getNextCode(db, 'leave_applications', 'LEV');
    const res = db
      .prepare(
        `INSERT INTO leave_applications
          (code, learner_id, batch_id, leave_type, from_date, to_date, reason, document_name, document_mime, document_data, document_size, status, applied_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`
      )
      .run(
        code,
        learner.id,
        activeAssignment.batch_id,
        input.leaveType,
        input.fromDate,
        toDate,
        input.reason.trim(),
        input.documentName || null,
        input.documentMime || null,
        input.documentData || null,
        input.documentSize || null,
        now
      );
    createdId = Number(res.lastInsertRowid);

    // Notify batch trainers & admins
    const approversMode = getLeaveApproversMode();
    if (approversMode === 'both' || approversMode === 'trainer') {
      const trainers = db
        .prepare(
          `SELECT tb.trainer_id FROM trainer_batches tb
           JOIN users u ON u.id = tb.trainer_id
           WHERE tb.batch_id = ? AND u.is_active = 1`
        )
        .all(activeAssignment.batch_id) as Array<{ trainer_id: number }>;
      for (const t of trainers) {
        notify(db, {
          userId: t.trainer_id,
          kind: 'NEW_LEAVE',
          title: `New leave request from ${learner.name}`,
          body: `${workingDays.length} working day${workingDays.length > 1 ? 's' : ''} (${formatShortDate(input.fromDate)}) in ${activeAssignment.batch_name}`,
          link: `/trainer/leaves/${createdId}`,
        });
      }
    }
    if (approversMode === 'both' || approversMode === 'admin') {
      const admins = db.prepare("SELECT id FROM users WHERE role = 'ADMIN' AND is_active = 1").all() as Array<{ id: number }>;
      for (const a of admins) {
        notify(db, {
          userId: a.id,
          kind: 'NEW_LEAVE',
          title: `New leave request from ${learner.name}`,
          body: `${workingDays.length} working day${workingDays.length > 1 ? 's' : ''} (${formatShortDate(input.fromDate)}) in ${activeAssignment.batch_name}`,
          link: `/admin/leaves?id=${createdId}`,
        });
      }
    }

    logActivity(db, learner.id, 'APPLIED', 'LEAVE', code, `${learner.name} applied for leave (${code})`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { id: createdId, code, workingDaysCount: workingDays.length };
}

export function cancelLeave(db: DB, leaveId: number, learner: AuthUser) {
  const row = db
    .prepare('SELECT id, code, learner_id, status FROM leave_applications WHERE id = ?')
    .get(leaveId) as { id: number; code: string; learner_id: number; status: string } | undefined;

  if (!row || row.learner_id !== learner.id) {
    throw new ServiceError(404, 'Not found');
  }
  if (row.status !== 'PENDING') {
    throw new ServiceError(400, 'Only pending leave requests can be cancelled.');
  }

  db.prepare("UPDATE leave_applications SET status = 'CANCELLED' WHERE id = ?").run(leaveId);
  logActivity(db, learner.id, 'CANCELLED', 'LEAVE', row.code, `${learner.name} cancelled leave ${row.code}`);
  return { ok: true };
}

function assertCanApprove(db: DB, actor: AuthUser, batchId: number): void {
  const mode = getLeaveApproversMode();
  if (actor.role === 'LEARNER') throw new ServiceError(404, 'Not found');
  if (actor.role === 'ADMIN' && mode === 'trainer') {
    throw new ServiceError(403, 'Leave decisions are currently restricted to batch trainers.');
  }
  if (actor.role === 'TRAINER') {
    const assigned = db
      .prepare('SELECT 1 FROM trainer_batches WHERE trainer_id = ? AND batch_id = ?')
      .get(actor.id, batchId);
    if (!assigned) throw new ServiceError(404, 'Not found');
    if (mode === 'admin') {
      throw new ServiceError(403, 'Leave decisions are currently restricted to admins.');
    }
  }
}

export function decideLeave(
  db: DB,
  leaveId: number,
  decision: 'APPROVED' | 'REJECTED',
  remarks: string | undefined,
  actor: AuthUser
) {
  const leave = db
    .prepare(
      `SELECT l.*, b.start_date as batch_start, b.end_date as batch_end, b.status as batch_status, b.name as batch_name,
              u.name as learner_name, d.name as decided_by_name
       FROM leave_applications l
       JOIN batches b ON b.id = l.batch_id
       JOIN users u ON u.id = l.learner_id
       LEFT JOIN users d ON d.id = l.decided_by
       WHERE l.id = ?`
    )
    .get(leaveId) as
    | {
        id: number;
        code: string;
        learner_id: number;
        batch_id: number;
        leave_type: 'FULL_DAY' | 'HALF_DAY';
        from_date: string;
        to_date: string;
        status: string;
        decided_at: string | null;
        decided_by_name: string | null;
        batch_start: string;
        batch_end: string;
        batch_status: string;
        batch_name: string;
        learner_name: string;
      }
    | undefined;

  if (!leave) throw new ServiceError(404, 'Not found');
  assertCanApprove(db, actor, leave.batch_id);

  // Edge Case #10: Already decided by someone else
  if (leave.status !== 'PENDING') {
    throw new ServiceError(
      409,
      `Already ${leave.status.toLowerCase()} by ${leave.decided_by_name || 'another reviewer'}.`
    );
  }

  // Rule L13: Can't approve after batch is Completed
  if (leave.batch_status === 'COMPLETED' && decision === 'APPROVED') {
    throw new ServiceError(400, 'Cannot approve leave after the batch is Completed.');
  }

  // Rule L7: Rejection requires a remark
  if (decision === 'REJECTED' && (!remarks || remarks.trim().length < 2)) {
    throw new ServiceError(400, 'Please enter a remark explaining why this leave was rejected.');
  }

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    const upd = db
      .prepare(
        "UPDATE leave_applications SET status = ?, decided_by = ?, decided_at = ?, remarks = ? WHERE id = ? AND status = 'PENDING'"
      )
      .run(decision, actor.id, now, remarks?.trim() || null, leaveId);

    if (upd.changes === 0) {
      throw new ServiceError(409, 'Leave request was already decided.');
    }

    // Rule L9: Approving a FULL_DAY leave writes ON_LEAVE on every working day it covers, replacing any existing mark (logged)
    if (decision === 'APPROVED' && leave.leave_type === 'FULL_DAY') {
      const assignment = db
        .prepare('SELECT start_date, end_date FROM learner_batches WHERE learner_id = ? AND batch_id = ? ORDER BY start_date DESC LIMIT 1')
        .get(leave.learner_id, leave.batch_id) as { start_date: string; end_date: string | null } | undefined;

      const schedules = getBatchSchedules(db, leave.batch_id);
      const holidays = getBatchHolidays(db, leave.batch_id);
      const dates = listDateRange(leave.from_date, leave.to_date);

      for (const d of dates) {
        const dayCheck = resolveDayStatus(
          { start_date: leave.batch_start, end_date: leave.batch_end },
          schedules,
          holidays,
          d,
          assignment?.start_date,
          assignment?.end_date
        );
        if (!dayCheck.isWorking) continue;

        const existing = db
          .prepare('SELECT id, status FROM attendance WHERE learner_id = ? AND batch_id = ? AND date = ?')
          .get(leave.learner_id, leave.batch_id, d) as { id: number; status: string } | undefined;

        if (existing) {
          db.prepare('UPDATE attendance SET status = ?, updated_by = ?, updated_at = ?, leave_id = ? WHERE id = ?').run(
            'ON_LEAVE',
            actor.id,
            now,
            leaveId,
            existing.id
          );
          db.prepare(
            `INSERT INTO attendance_audit_log (attendance_id, learner_id, batch_id, date, old_status, new_status, changed_by, changed_at, reason)
             VALUES (?, ?, ?, ?, ?, 'ON_LEAVE', ?, ?, ?)`
          ).run(existing.id, leave.learner_id, leave.batch_id, d, existing.status, actor.id, now, `Approved leave ${leave.code}`);
        } else {
          const ins = db
            .prepare(
              `INSERT INTO attendance (learner_id, batch_id, date, status, marked_by, marked_at, leave_id)
               VALUES (?, ?, ?, 'ON_LEAVE', ?, ?, ?)`
            )
            .run(leave.learner_id, leave.batch_id, d, actor.id, now, leaveId);
          db.prepare(
            `INSERT INTO attendance_audit_log (attendance_id, learner_id, batch_id, date, old_status, new_status, changed_by, changed_at, reason)
             VALUES (?, ?, ?, ?, NULL, 'ON_LEAVE', ?, ?, ?)`
          ).run(Number(ins.lastInsertRowid), leave.learner_id, leave.batch_id, d, actor.id, now, `Approved leave ${leave.code}`);
        }
      }
    }

    notify(db, {
      userId: leave.learner_id,
      kind: decision === 'APPROVED' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
      title: `Leave ${decision === 'APPROVED' ? 'approved' : 'rejected'} by ${actor.name}`,
      body: remarks?.trim()
        ? `${leave.code}: ${remarks.trim()}`
        : `Your leave request ${leave.code} was ${decision.toLowerCase()}.`,
      link: `/learner/leaves/${leaveId}`,
    });

    logActivity(
      db,
      actor.id,
      decision,
      'LEAVE',
      leave.code,
      `${actor.name} ${decision.toLowerCase()} leave ${leave.code} for ${leave.learner_name}`
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { ok: true, status: decision };
}

/**
 * Rule L10: Admin-only revoke with reason; clears ON_LEAVE days back to "not marked" and logs audit entries.
 */
export function revokeLeave(db: DB, leaveId: number, reason: string, actor: AuthUser) {
  if (actor.role !== 'ADMIN') {
    throw new ServiceError(403, 'Only an admin can revoke an approved leave.');
  }
  if (!reason || reason.trim().length < 3) {
    throw new ServiceError(400, 'Please enter a reason to revoke this leave.');
  }

  const leave = db
    .prepare(
      `SELECT l.*, u.name as learner_name, b.name as batch_name
       FROM leave_applications l
       JOIN users u ON u.id = l.learner_id
       JOIN batches b ON b.id = l.batch_id
       WHERE l.id = ?`
    )
    .get(leaveId) as
    | {
        id: number;
        code: string;
        learner_id: number;
        batch_id: number;
        from_date: string;
        to_date: string;
        status: string;
        learner_name: string;
        batch_name: string;
      }
    | undefined;

  if (!leave) throw new ServiceError(404, 'Not found');
  if (leave.status !== 'APPROVED') {
    throw new ServiceError(400, 'Only approved leaves can be revoked.');
  }

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      "UPDATE leave_applications SET status = 'REVOKED', revoked_by = ?, revoked_at = ?, revoke_reason = ? WHERE id = ?"
    ).run(actor.id, now, reason.trim(), leaveId);

    // Clear ON_LEAVE attendance rows linked to this leave back to unmarked
    const rows = db
      .prepare(
        "SELECT id, date FROM attendance WHERE learner_id = ? AND batch_id = ? AND leave_id = ? AND status = 'ON_LEAVE'"
      )
      .all(leave.learner_id, leave.batch_id, leaveId) as Array<{ id: number; date: string }>;

    for (const r of rows) {
      db.prepare('DELETE FROM attendance WHERE id = ?').run(r.id);
      db.prepare(
        `INSERT INTO attendance_audit_log (attendance_id, learner_id, batch_id, date, old_status, new_status, changed_by, changed_at, reason)
         VALUES (NULL, ?, ?, ?, 'ON_LEAVE', 'UNMARKED', ?, ?, ?)`
      ).run(leave.learner_id, leave.batch_id, r.date, actor.id, now, `Leave ${leave.code} revoked: ${reason.trim()}`);
    }

    notify(db, {
      userId: leave.learner_id,
      kind: 'LEAVE_REVOKED',
      title: `Approved leave ${leave.code} was revoked`,
      body: `An admin revoked leave ${leave.code}. Those days are now unmarked.`,
      link: `/learner/leaves/${leaveId}`,
    });

    const trainers = db
      .prepare('SELECT trainer_id FROM trainer_batches WHERE batch_id = ?')
      .all(leave.batch_id) as Array<{ trainer_id: number }>;
    for (const t of trainers) {
      notify(db, {
        userId: t.trainer_id,
        kind: 'LEAVE_REVOKED',
        title: `Leave ${leave.code} revoked (${leave.learner_name})`,
        body: `${leave.batch_name}: days cleared back to unmarked.`,
        link: `/trainer/leaves/${leaveId}`,
      });
    }

    logActivity(db, actor.id, 'REVOKED', 'LEAVE', leave.code, `${actor.name} revoked leave ${leave.code}`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { ok: true };
}
