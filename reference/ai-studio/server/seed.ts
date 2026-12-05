import crypto from 'node:crypto';
import { DB } from './db.ts';
import { addDays, getIstToday, getWeekday, listDateRange } from '../src/shared/date.ts';
import { getBatchHolidays, getBatchSchedules, resolveDayStatus } from './services/calendarService.ts';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function deterministicPick(seed: number): number {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/**
 * Seeds realistic Calibo AI Academy demo data if the database has no users yet.
 * Strictly marks attendance ONLY on each batch's valid working days (Rule C1, Fix F3).
 */
export function seedDatabaseIfEmpty(db: DB): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if ((countRow?.cnt ?? 0) > 0) return;

  const today = getIstToday();
  const nowIso = new Date().toISOString();
  const demoPassHash = hashPassword('Calibo@2026');

  db.exec('BEGIN');
  try {
    const insertUser = db.prepare(`
      INSERT INTO users (code, name, email, username, mobile, password_hash, role, is_active, must_change_password, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
    `);

    // 1 Admin
    const adminRes = insertUser.run(
      'ADM-001',
      'Ananya Rao',
      'ananya@calibo.edu',
      'ananya',
      '9845011223',
      demoPassHash,
      'ADMIN',
      nowIso
    );
    const adminId = Number(adminRes.lastInsertRowid);

    // 2 Trainers
    const raviRes = insertUser.run(
      'TRN-001',
      'Ravi Kumar',
      'ravi@calibo.edu',
      'ravi',
      '9845022334',
      demoPassHash,
      'TRAINER',
      nowIso
    );
    const raviId = Number(raviRes.lastInsertRowid);

    const meeraRes = insertUser.run(
      'TRN-002',
      'Meera Nair',
      'meera@calibo.edu',
      'meera',
      '9845033445',
      demoPassHash,
      'TRAINER',
      nowIso
    );
    const meeraId = Number(meeraRes.lastInsertRowid);

    // 4 Batches
    const insertBatch = db.prepare(`
      INSERT INTO batches (code, name, course, start_date, end_date, class_start_time, status, completed_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const b1Start = addDays(today, -38);
    const b1End = addDays(today, 52);
    const b1Id = Number(
      insertBatch.run('BAT-001', 'DIET Path-2 B1', 'Applied AI & Systems', b1Start, b1End, '09:30', 'ACTIVE', null, nowIso)
        .lastInsertRowid
    );

    const b2Start = addDays(today, -32);
    const b2End = addDays(today, 58);
    const b2Id = Number(
      insertBatch.run('BAT-002', 'AI Foundations B2', 'Foundations of ML', b2Start, b2End, '10:00', 'ACTIVE', null, nowIso)
        .lastInsertRowid
    );

    const b3Start = addDays(today, -28);
    const b3End = addDays(today, 62);
    const b3Id = Number(
      insertBatch.run('BAT-003', 'Data Eng B3', 'Data Engineering', b3Start, b3End, '14:00', 'ACTIVE', null, nowIso)
        .lastInsertRowid
    );

    const b4Start = addDays(today, -95);
    const b4End = addDays(today, -15);
    const b4Id = Number(
      insertBatch.run('BAT-004', 'Cloud Cohort A0', 'Cloud Fundamentals', b4Start, b4End, '09:30', 'COMPLETED', addDays(today, -14) + 'T18:00:00.000Z', nowIso)
        .lastInsertRowid
    );

    // Schedules (C2)
    const insertSchedule = db.prepare(`
      INSERT INTO batch_schedules (batch_id, weekdays, effective_from, created_by, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertSchedule.run(b1Id, '1,2,3,4,5,6', b1Start, adminId, nowIso);
    insertSchedule.run(b2Id, '1,2,3,4,5,6', b2Start, adminId, nowIso);
    insertSchedule.run(b3Id, '1,2,3,4,5', b3Start, adminId, nowIso);
    insertSchedule.run(b4Id, '1,2,3,4,5,6', b4Start, adminId, nowIso);

    // Trainer assignments (B5)
    const insertTrainerBatch = db.prepare(`
      INSERT INTO trainer_batches (trainer_id, batch_id, is_primary, assigned_at)
      VALUES (?, ?, ?, ?)
    `);
    insertTrainerBatch.run(raviId, b1Id, 1, nowIso);
    insertTrainerBatch.run(meeraId, b1Id, 0, nowIso);
    insertTrainerBatch.run(raviId, b2Id, 1, nowIso);
    insertTrainerBatch.run(meeraId, b3Id, 1, nowIso);
    insertTrainerBatch.run(meeraId, b4Id, 1, nowIso);

    // Holidays & 1 Extra class day (C3)
    const insertHoliday = db.prepare(`
      INSERT INTO holidays (batch_id, date, name, kind, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    // Find a recent weekday ~12 days ago for an academy-wide holiday
    let holidayDay = addDays(today, -12);
    while (getWeekday(holidayDay) === 0) holidayDay = addDays(holidayDay, -1);
    insertHoliday.run(null, holidayDay, 'Academy Foundation Day', 'OFF', adminId, nowIso);

    // Find a Sunday ~15 days ago for an extra class day on BAT-001
    let extraSunday = addDays(today, -15);
    while (getWeekday(extraSunday) !== 0) extraSunday = addDays(extraSunday, -1);
    if (extraSunday >= b1Start && extraSunday < today) {
      insertHoliday.run(b1Id, extraSunday, 'Sunday Hackathon Review', 'EXTRA_CLASS', adminId, nowIso);
    }

    // Learners
    const learnerSpecs = [
      // BAT-001 (8 learners)
      { code: 'LRN-001', name: 'Priya Sharma', email: 'priya@calibo.edu', username: 'priya', mobile: '9880110001', batch: b1Id, start: b1Start, profile: 'steady' },
      { code: 'LRN-002', name: 'Rohan Verma', email: 'rohan@calibo.edu', username: 'rohan', mobile: '9880110002', batch: b1Id, start: b1Start, profile: 'late' },
      { code: 'LRN-003', name: 'Kavya Reddy', email: 'kavya@calibo.edu', username: 'kavya', mobile: '9880110003', batch: b1Id, start: b1Start, profile: 'leave' },
      { code: 'LRN-004', name: 'Siddharth Joshi', email: 'siddharth@calibo.edu', username: 'siddharth', mobile: '9880110004', batch: b1Id, start: b1Start, profile: 'steady' },
      { code: 'LRN-005', name: 'Neha Kulkarni', email: 'neha@calibo.edu', username: 'neha', mobile: '9880110005', batch: b1Id, start: addDays(b1Start, 10), profile: 'steady' },
      { code: 'LRN-006', name: 'Aditya Menon', email: 'aditya@calibo.edu', username: 'aditya', mobile: '9880110006', batch: b1Id, start: b1Start, profile: 'irregular' },
      { code: 'LRN-007', name: 'Divya Krishnan', email: 'divya@calibo.edu', username: 'divya', mobile: '9880110007', batch: b1Id, start: b1Start, profile: 'steady' },
      { code: 'LRN-008', name: 'Vikram Singh', email: 'vikram@calibo.edu', username: 'vikram', mobile: '9880110008', batch: b1Id, start: b1Start, profile: 'steady' },

      // BAT-002 (5 learners)
      { code: 'LRN-009', name: 'Ishaan Gupta', email: 'ishaan@calibo.edu', username: 'ishaan', mobile: '9880110009', batch: b2Id, start: b2Start, profile: 'steady' },
      { code: 'LRN-010', name: 'Meghna Iyer', email: 'meghna@calibo.edu', username: 'meghna', mobile: '9880110010', batch: b2Id, start: b2Start, profile: 'late' },
      { code: 'LRN-011', name: 'Karthik Bhat', email: 'karthik@calibo.edu', username: 'karthik', mobile: '9880110011', batch: b2Id, start: b2Start, profile: 'steady' },
      { code: 'LRN-012', name: 'Sneha Deshmukh', email: 'sneha@calibo.edu', username: 'sneha', mobile: '9880110012', batch: b2Id, start: b2Start, profile: 'irregular' },
      { code: 'LRN-013', name: 'Tanvi Kapoor', email: 'tanvi@calibo.edu', username: 'tanvi', mobile: '9880110013', batch: b2Id, start: b2Start, profile: 'steady' },

      // BAT-003 (4 learners)
      { code: 'LRN-014', name: 'Harish Nambiar', email: 'harish@calibo.edu', username: 'harish', mobile: '9880110014', batch: b3Id, start: b3Start, profile: 'steady' },
      { code: 'LRN-015', name: 'Pooja Bansal', email: 'pooja@calibo.edu', username: 'pooja', mobile: '9880110015', batch: b3Id, start: b3Start, profile: 'steady' },
      { code: 'LRN-016', name: 'Nikhil Rao', email: 'nikhil@calibo.edu', username: 'nikhil', mobile: '9880110016', batch: b3Id, start: b3Start, profile: 'late' },
      { code: 'LRN-017', name: 'Riya Chatterjee', email: 'riya@calibo.edu', username: 'riya', mobile: '9880110017', batch: b3Id, start: b3Start, profile: 'steady' },

      // Unassigned learner (for testing assignment)
      { code: 'LRN-018', name: 'Arjun Patel', email: 'arjun@calibo.edu', username: 'arjun', mobile: '9880110018', batch: null, start: today, profile: 'steady' },
    ];

    const insertLearnerBatch = db.prepare(`
      INSERT INTO learner_batches (learner_id, batch_id, start_date, end_date, assigned_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const learnerIds: Record<string, number> = {};

    for (const spec of learnerSpecs) {
      const res = insertUser.run(
        spec.code,
        spec.name,
        spec.email,
        spec.username,
        spec.mobile,
        demoPassHash,
        'LEARNER',
        nowIso
      );
      const id = Number(res.lastInsertRowid);
      learnerIds[spec.code] = id;

      // Special transfer history for Vikram Singh (LRN-008): was in BAT-002 for first 14 days, then transferred to BAT-001
      if (spec.code === 'LRN-008') {
        const transferDate = addDays(b1Start, 18);
        insertLearnerBatch.run(id, b2Id, b2Start, addDays(transferDate, -1), nowIso, adminId);
        insertLearnerBatch.run(id, b1Id, transferDate, null, nowIso, adminId);
      } else if (spec.batch !== null) {
        insertLearnerBatch.run(id, spec.batch, spec.start, null, nowIso, adminId);
      }
    }

    // Also add 2 completed-batch historical assignments for Priya & Rohan on BAT-004? Wait: Rule B2 allows one active (end_date IS NULL), closed ones are allowed!
    insertLearnerBatch.run(learnerIds['LRN-001'], b4Id, b4Start, b4End, nowIso, adminId);
    insertLearnerBatch.run(learnerIds['LRN-002'], b4Id, b4Start, b4End, nowIso, adminId);

    // Leave applications
    const insertLeave = db.prepare(`
      INSERT INTO leave_applications (code, learner_id, batch_id, leave_type, from_date, to_date, reason, status, applied_at, decided_by, decided_at, remarks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // 1. Approved leave for Kavya (LRN-003) covering today (so Mark Attendance on BAT-001 shows locked On leave!)
    let kavyaFrom = today;
    if (getWeekday(today) === 0) {
      kavyaFrom = addDays(today, 1);
    }
    const kavyaTo = addDays(kavyaFrom, 1);
    const kavyaLeaveId = Number(
      insertLeave.run(
        'LEV-001',
        learnerIds['LRN-003'],
        b1Id,
        'FULL_DAY',
        kavyaFrom,
        kavyaTo,
        'Attending sister wedding in Mysuru with family.',
        'APPROVED',
        addDays(today, -3) + 'T09:15:00.000Z',
        raviId,
        addDays(today, -2) + 'T11:20:00.000Z',
        'Approved, share notes on return.'
      ).lastInsertRowid
    );

    // 2. Past approved leave for Priya (LRN-001) ~18 days ago
    let priyaLeaveDay = addDays(today, -18);
    while (getWeekday(priyaLeaveDay) === 0 || priyaLeaveDay === holidayDay) priyaLeaveDay = addDays(priyaLeaveDay, -1);
    const priyaLeaveId = Number(
      insertLeave.run(
        'LEV-002',
        learnerIds['LRN-001'],
        b1Id,
        'FULL_DAY',
        priyaLeaveDay,
        priyaLeaveDay,
        'Scheduled dental appointment in the morning.',
        'APPROVED',
        addDays(priyaLeaveDay, -2) + 'T14:00:00.000Z',
        raviId,
        addDays(priyaLeaveDay, -1) + 'T10:05:00.000Z',
        'Approved.'
      ).lastInsertRowid
    );

    // 3. Pending leave for Siddharth (LRN-004) covering tomorrow (shows Leave pending hint if today/tomorrow)
    const sidDate = addDays(today, 1);
    insertLeave.run(
      'LEV-003',
      learnerIds['LRN-004'],
      b1Id,
      'FULL_DAY',
      sidDate,
      addDays(sidDate, 1),
      'Passport renewal appointment at Koramangala PSK.',
      'PENDING',
      today + 'T08:30:00.000Z',
      null,
      null,
      null
    );

    // 4. Overdue pending leave for Aditya (LRN-006) starting today (shows red "Starts today" chip!)
    insertLeave.run(
      'LEV-004',
      learnerIds['LRN-006'],
      b1Id,
      'FULL_DAY',
      today,
      today,
      'High fever since last night, resting at home.',
      'PENDING',
      addDays(today, -1) + 'T21:15:00.000Z',
      null,
      null,
      null
    );

    // 5. Rejected leave for Rohan (LRN-002)
    let rohanRejDay = addDays(today, -8);
    while (getWeekday(rohanRejDay) === 0) rohanRejDay = addDays(rohanRejDay, -1);
    insertLeave.run(
      'LEV-005',
      learnerIds['LRN-002'],
      b1Id,
      'HALF_DAY',
      rohanRejDay,
      rohanRejDay,
      'Personal errand in the afternoon.',
      'REJECTED',
      addDays(rohanRejDay, -1) + 'T08:00:00.000Z',
      raviId,
      addDays(rohanRejDay, -1) + 'T10:00:00.000Z',
      'Lab assessment scheduled that afternoon; please reschedule.'
    );

    // 6. Pending leave on BAT-002 for Ishaan (LRN-009)
    insertLeave.run(
      'LEV-006',
      learnerIds['LRN-009'],
      b2Id,
      'FULL_DAY',
      addDays(today, 2),
      addDays(today, 2),
      'University convocation ceremony in Pune.',
      'PENDING',
      today + 'T07:45:00.000Z',
      null,
      null,
      null
    );

    // Populate attendance ONLY on valid working days!
    const insertAttendance = db.prepare(`
      INSERT INTO attendance (learner_id, batch_id, date, status, marked_by, marked_at, leave_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const batchList = [
      { id: b1Id, start: b1Start, end: b1End, trainer: raviId, leaveToday: false }, // Leave BAT-001 today unmarked (except Kavya's ON_LEAVE) so Trainer/Admin Needs-you has live work!
      { id: b2Id, start: b2Start, end: b2End, trainer: raviId, leaveToday: false }, // Leave BAT-002 today unmarked too!
      { id: b3Id, start: b3Start, end: b3End, trainer: meeraId, leaveToday: true }, // BAT-003 marked today!
      { id: b4Id, start: b4Start, end: b4End, trainer: meeraId, leaveToday: true },
    ];

    const assignments = db
      .prepare('SELECT learner_id, batch_id, start_date, end_date FROM learner_batches')
      .all() as Array<{ learner_id: number; batch_id: number; start_date: string; end_date: string | null }>;

    const profileMap = new Map<number, string>();
    for (const s of learnerSpecs) {
      profileMap.set(learnerIds[s.code], s.profile);
    }

    const yesterday = addDays(today, -1);

    for (const batch of batchList) {
      const schedules = getBatchSchedules(db, batch.id);
      const holidays = getBatchHolidays(db, batch.id);
      const maxDay = batch.end < today ? batch.end : batch.leaveToday ? today : yesterday;
      const days = listDateRange(batch.start, maxDay);

      for (const d of days) {
        const batchAssignments = assignments.filter(
          (a) => a.batch_id === batch.id && a.start_date <= d && (!a.end_date || a.end_date >= d)
        );
        for (const a of batchAssignments) {
          const dayStatus = resolveDayStatus(
            { start_date: batch.start, end_date: batch.end },
            schedules,
            holidays,
            d,
            a.start_date,
            a.end_date
          );
          if (!dayStatus.isWorking) continue;

          // Check approved leaves
          if (a.learner_id === learnerIds['LRN-001'] && batch.id === b1Id && d === priyaLeaveDay) {
            insertAttendance.run(a.learner_id, batch.id, d, 'ON_LEAVE', raviId, d + 'T09:42:00.000Z', priyaLeaveId);
            continue;
          }
          if (a.learner_id === learnerIds['LRN-003'] && batch.id === b1Id && d >= kavyaFrom && d <= kavyaTo) {
            insertAttendance.run(a.learner_id, batch.id, d, 'ON_LEAVE', raviId, d + 'T09:35:00.000Z', kavyaLeaveId);
            continue;
          }

          const prof = profileMap.get(a.learner_id) || 'steady';
          const r = deterministicPick(a.learner_id * 1000 + d.split('-').reduce((acc, v) => acc + Number(v), 0));
          let status: 'PRESENT' | 'LATE' | 'ABSENT' = 'PRESENT';
          if (prof === 'steady') {
            status = r < 0.86 ? 'PRESENT' : r < 0.92 ? 'LATE' : 'ABSENT';
          } else if (prof === 'late') {
            status = r < 0.56 ? 'PRESENT' : r < 0.86 ? 'LATE' : 'ABSENT';
          } else if (prof === 'leave') {
            status = r < 0.78 ? 'PRESENT' : r < 0.88 ? 'LATE' : 'ABSENT';
          } else {
            status = r < 0.65 ? 'PRESENT' : r < 0.78 ? 'LATE' : 'ABSENT';
          }

          insertAttendance.run(a.learner_id, batch.id, d, status, batch.trainer, d + 'T09:41:00.000Z', null);
        }
      }

      // Also write Kavya's approved ON_LEAVE row for today/tomorrow on BAT-001 if working day
      if (batch.id === b1Id) {
        const kDates = listDateRange(kavyaFrom, kavyaTo);
        for (const kd of kDates) {
          const st = resolveDayStatus({ start_date: b1Start, end_date: b1End }, schedules, holidays, kd);
          if (st.isWorking) {
            db.prepare(
              `INSERT OR IGNORE INTO attendance (learner_id, batch_id, date, status, marked_by, marked_at, leave_id)
               VALUES (?, ?, ?, 'ON_LEAVE', ?, ?, ?)`
            ).run(learnerIds['LRN-003'], b1Id, kd, raviId, nowIso, kavyaLeaveId);
          }
        }
      }
    }

    // Seed 2 audit log entries for corrections
    let corrDay = addDays(today, -4);
    while (getWeekday(corrDay) === 0 || corrDay === holidayDay) corrDay = addDays(corrDay, -1);
    const corrRow = db
      .prepare('SELECT id, status FROM attendance WHERE learner_id = ? AND batch_id = ? AND date = ?')
      .get(learnerIds['LRN-002'], b1Id, corrDay) as { id: number; status: string } | undefined;
    if (corrRow) {
      db.prepare('UPDATE attendance SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(
        'LATE',
        adminId,
        addDays(corrDay, 4) + 'T10:15:00.000Z',
        corrRow.id
      );
      db.prepare(
        `INSERT INTO attendance_audit_log (attendance_id, learner_id, batch_id, date, old_status, new_status, changed_by, changed_at, reason)
         VALUES (?, ?, ?, ?, ?, 'LATE', ?, ?, ?)`
      ).run(
        corrRow.id,
        learnerIds['LRN-002'],
        b1Id,
        corrDay,
        corrRow.status,
        adminId,
        addDays(corrDay, 4) + 'T10:15:00.000Z',
        'Learner arrived during lab setup; trainer requested correction past edit window.'
      );
    }

    // Seed an admin_request (OLD_DAY_MARK) from Ravi so Requests page & Needs-you have real content
    db.prepare(
      `INSERT INTO admin_requests (type, requested_by, target_user_id, batch_id, target_date, details_json, status, created_at)
       VALUES ('OLD_DAY_MARK', ?, NULL, ?, ?, ?, 'PENDING', ?)`
    ).run(
      raviId,
      b1Id,
      corrDay,
      JSON.stringify({ note: 'Missed updating Aditya Menon after afternoon session; past 3-day edit window.' }),
      addDays(today, -1) + 'T16:20:00.000Z'
    );

    // Seed activity log
    const insertActivity = db.prepare(
      'INSERT INTO activity_log (actor_id, verb, object_type, object_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertActivity.run(raviId, 'APPROVED', 'LEAVE', 'LEV-001', 'Ravi Kumar approved leave for Kavya Reddy (DIET Path-2 B1)', addDays(today, -2) + 'T11:20:00.000Z');
    insertActivity.run(adminId, 'CORRECTED', 'ATTENDANCE', String(learnerIds['LRN-002']), 'Ananya Rao corrected Rohan Verma attendance on ' + corrDay, addDays(today, -1) + 'T10:15:00.000Z');
    insertActivity.run(meeraId, 'MARKED', 'BATCH', 'BAT-003', 'Meera Nair submitted attendance for Data Eng B3', today + 'T14:12:00.000Z');

    // Seed notifications
    const insertNotif = db.prepare(
      'INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
    );
    insertNotif.run(
      raviId,
      'NEW_LEAVE',
      'New leave request from Aditya Menon',
      '1 working day starting today in DIET Path-2 B1',
      '/trainer/leaves',
      `seed-leave-4-ravi`,
      nowIso
    );
    insertNotif.run(
      adminId,
      'NEW_LEAVE',
      'New leave request from Aditya Menon',
      '1 working day starting today in DIET Path-2 B1',
      '/admin/leaves',
      `seed-leave-4-admin`,
      nowIso
    );
    insertNotif.run(
      learnerIds['LRN-003'],
      'LEAVE_APPROVED',
      'Leave approved by Ravi Kumar',
      'Your leave request LEV-001 was approved.',
      `/learner/leaves/${kavyaLeaveId}`,
      `seed-leave-1-kavya`,
      nowIso
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
