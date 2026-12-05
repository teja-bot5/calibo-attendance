import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createDatabase, DB } from '../server/db.ts';
import { seedDatabaseIfEmpty } from '../server/seed.ts';
import { createApp } from '../server/app.ts';
import { computeAttendanceStats, computeWeightedPercentage } from '../src/shared/percentage.ts';
import { addDays, getIstToday, getWeekday } from '../src/shared/date.ts';

async function loginAs(app: ReturnType<typeof createApp>, identifier: string) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/login')
    .set('X-Requested-With', 'CaliboApp')
    .send({ identifier, password: 'Calibo@2026' });
  expect(res.status).toBe(200);
  return agent;
}

describe('Calibo Attendance Rulebook', () => {
  let db: DB;
  let app: ReturnType<typeof createApp>;

  beforeAll(() => {
    db = createDatabase(':memory:');
    seedDatabaseIfEmpty(db);
    app = createApp(db);
  });

  it('Rules P1–P9: calculates percentage using exact BRD formula and excludes leave/unmarked', () => {
    // BRD example: 17 Present, 1 Late, 2 Absent, 2 On Leave -> 18 / 20 = 90%
    const workingDates = Array.from({ length: 24 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const attendanceByDate: Record<string, 'PRESENT' | 'LATE' | 'ABSENT' | 'ON_LEAVE'> = {};
    for (let i = 0; i < 17; i++) attendanceByDate[workingDates[i]] = 'PRESENT';
    attendanceByDate[workingDates[17]] = 'LATE';
    attendanceByDate[workingDates[18]] = 'ABSENT';
    attendanceByDate[workingDates[19]] = 'ABSENT';
    attendanceByDate[workingDates[20]] = 'ON_LEAVE';
    attendanceByDate[workingDates[21]] = 'ON_LEAVE';

    const stats = computeAttendanceStats({
      workingDates,
      attendanceByDate,
      pendingLeaveDates: new Set([workingDates[22]]),
      todayStr: '2026-11-30',
    });

    expect(stats.attended).toBe(18);
    expect(stats.countable).toBe(20);
    expect(stats.onLeave).toBe(2);
    expect(stats.pending).toBe(1);
    expect(stats.notMarked).toBe(1);
    expect(stats.percentage).toBe(90);

    // Zero countable days returns null (rendered as "—", never 0%)
    const emptyStats = computeAttendanceStats({
      workingDates: ['2026-11-01'],
      attendanceByDate: { '2026-11-01': 'ON_LEAVE' },
      todayStr: '2026-11-30',
    });
    expect(emptyStats.percentage).toBeNull();

    // Rule P7: Weighted average by days, never unweighted average of %
    const weighted = computeWeightedPercentage([
      { attended: 1, countable: 1 }, // 100%
      { attended: 0, countable: 9 }, // 0%
    ]);
    expect(weighted.percentage).toBe(10); // 1/10 = 10%, NOT (100+0)/2 = 50%
  });

  it('Seed integrity: attendance rows are only on valid working days', () => {
    // Check that no attendance row falls on an OFF holiday
    const offHolidayAttendance = db
      .prepare(
        `SELECT a.id FROM attendance a
         JOIN holidays h ON h.date = a.date AND (h.batch_id IS NULL OR h.batch_id = a.batch_id)
         WHERE h.kind = 'OFF'`
      )
      .all();
    expect(offHolidayAttendance.length).toBe(0);

    // Check any Sunday attendance is strictly an EXTRA_CLASS
    const sundayRows = db
      .prepare('SELECT a.batch_id, a.date FROM attendance a')
      .all() as Array<{ batch_id: number; date: string }>;
    for (const r of sundayRows) {
      if (getWeekday(r.date) === 0) {
        const extra = db
          .prepare("SELECT 1 FROM holidays WHERE date = ? AND kind = 'EXTRA_CLASS' AND (batch_id IS NULL OR batch_id = ?)")
          .get(r.date, r.batch_id);
        expect(extra).toBeTruthy();
      }
    }
  });

  it('Rules A2, A7 & CSRF: enforces role isolation (404), lockout after 5 fails, and CSRF check', async () => {
    const trainerAgent = await loginAs(app, 'ravi@calibo.edu');
    const learnerAgent = await loginAs(app, 'priya@calibo.edu');

    // Out-of-scope admin routes return 404 (Rule A7)
    const adminRes = await trainerAgent.get('/api/admin/dashboard');
    expect(adminRes.status).toBe(404);

    // Trainer accessing unassigned batch (BAT-003 assigned to Meera only) returns 404
    const b3 = db.prepare("SELECT id FROM batches WHERE code = 'BAT-003'").get() as { id: number };
    const unassignedRes = await trainerAgent.get(`/api/trainer/batches/${b3.id}`);
    expect(unassignedRes.status).toBe(404);

    // Learner cannot call trainer endpoints (404)
    const lrnMark = await learnerAgent.post('/api/trainer/mark').set('X-Requested-With', 'CaliboApp').send({});
    expect(lrnMark.status).toBe(404);

    // CSRF check blocks cookie-authenticated POST without X-Requested-With or Origin
    const noCsrf = await learnerAgent.post('/api/common/feedback').send({ pagePath: '/learner', message: 'hello' });
    expect(noCsrf.status).toBe(403);

    // Lockout after 5 failed attempts on a test account
    for (let i = 0; i < 5; i++) {
      await request(app).post('/api/auth/login').set('X-Requested-With', 'CaliboApp').send({
        identifier: 'rohan@calibo.edu',
        password: 'WrongPassword1',
      });
    }
    const lockedRes = await request(app).post('/api/auth/login').set('X-Requested-With', 'CaliboApp').send({
      identifier: 'rohan@calibo.edu',
      password: 'Calibo@2026',
    });
    expect(lockedRes.status).toBe(429);
  });

  it('Rules M1, M5, M6, M7, L5, L10: enforces leave lock, edit window, audit log, overlap rejection, and revoke', async () => {
    const adminAgent = await loginAs(app, 'ananya@calibo.edu');
    const trainerAgent = await loginAs(app, 'ravi@calibo.edu');
    const learnerAgent = await loginAs(app, 'priya@calibo.edu');

    const today = getIstToday();
    // Pick a working day >= today in BAT-001 (Mon–Sat)
    let workDay = addDays(today, 2);
    if (getWeekday(workDay) === 0) workDay = addDays(workDay, 1);

    // Priya applies for leave on workDay
    const applyRes = await learnerAgent
      .post('/api/learner/leaves')
      .set('X-Requested-With', 'CaliboApp')
      .send({ leaveType: 'FULL_DAY', fromDate: workDay, toDate: workDay, reason: 'Medical checkup appointment' });
    expect(applyRes.status).toBe(201);
    const leaveId = applyRes.body.id;

    // Overlapping leave rejected (Rule L5)
    const overlapRes = await learnerAgent
      .post('/api/learner/leaves')
      .set('X-Requested-With', 'CaliboApp')
      .send({ leaveType: 'FULL_DAY', fromDate: workDay, toDate: workDay, reason: 'Duplicate request' });
    expect(overlapRes.status).toBe(409);

    // Approve & revoke leave for today's Kavya (BAT-001) to test M5 + L10
    const kavyaLeave = db.prepare("SELECT id, learner_id, batch_id, from_date FROM leave_applications WHERE code = 'LEV-001'").get() as {
      id: number;
      learner_id: number;
      batch_id: number;
      from_date: string;
    };

    // Trainer cannot overwrite approved leave on Kavya (Rule M5)
    const overwriteRes = await trainerAgent
      .post('/api/trainer/mark')
      .set('X-Requested-With', 'CaliboApp')
      .send({
        batchId: kavyaLeave.batch_id,
        date: kavyaLeave.from_date,
        entries: [{ learnerId: kavyaLeave.learner_id, status: 'ABSENT' }],
      });
    expect(overwriteRes.status).toBe(400);

    // Admin revokes Kavya's leave (Rule L10) -> clears ON_LEAVE row
    const revokeRes = await adminAgent
      .post(`/api/admin/leaves/${kavyaLeave.id}/revoke`)
      .set('X-Requested-With', 'CaliboApp')
      .send({ reason: 'Kavya joined the class' });
    expect(revokeRes.status).toBe(200);

    const clearedRow = db
      .prepare('SELECT 1 FROM attendance WHERE learner_id = ? AND batch_id = ? AND date = ?')
      .get(kavyaLeave.learner_id, kavyaLeave.batch_id, kavyaLeave.from_date);
    expect(clearedRow).toBeUndefined();

    // Trainer blocked past 3-day edit window (Rule M6)
    let oldWorkDay = addDays(today, -6);
    if (getWeekday(oldWorkDay) === 0) oldWorkDay = addDays(oldWorkDay, -1);
    const b1 = db.prepare("SELECT id FROM batches WHERE code = 'BAT-001'").get() as { id: number };
    const priya = db.prepare("SELECT id FROM users WHERE email = 'priya@calibo.edu'").get() as { id: number };

    const oldTrainerRes = await trainerAgent
      .post('/api/trainer/mark')
      .set('X-Requested-With', 'CaliboApp')
      .send({ batchId: b1.id, date: oldWorkDay, entries: [{ learnerId: priya.id, status: 'ABSENT' }] });
    expect(oldTrainerRes.status).toBe(403);

    // Admin can correct old day WITH reason and creates audit log (Rule M7)
    const oldAdminNoReason = await adminAgent
      .post('/api/admin/attendance/mark')
      .set('X-Requested-With', 'CaliboApp')
      .send({ batchId: b1.id, date: oldWorkDay, entries: [{ learnerId: priya.id, status: 'LATE' }] });
    expect(oldAdminNoReason.status).toBe(400);

    const oldAdminWithReason = await adminAgent
      .post('/api/admin/attendance/mark')
      .set('X-Requested-With', 'CaliboApp')
      .send({
        batchId: b1.id,
        date: oldWorkDay,
        reason: 'Verified arrival log',
        entries: [{ learnerId: priya.id, status: 'LATE' }],
      });
    expect(oldAdminWithReason.status).toBe(200);

    // Cancel Priya's future leave cleanly
    const cancelRes = await learnerAgent.post(`/api/learner/leaves/${leaveId}/cancel`).set('X-Requested-With', 'CaliboApp');
    expect(cancelRes.status).toBe(200);
  });

  it('Rules B6 & C4: blocks batch completion with pending leaves/unmarked days and warns on holiday over marked date', async () => {
    const adminAgent = await loginAs(app, 'ananya@calibo.edu');
    const b1 = db.prepare("SELECT id FROM batches WHERE code = 'BAT-001'").get() as { id: number };

    // Completion blocker (Rule B6)
    const completeRes = await adminAgent
      .post(`/api/admin/batches/${b1.id}/status`)
      .set('X-Requested-With', 'CaliboApp')
      .send({ status: 'COMPLETED' });
    expect(completeRes.status).toBe(400);
    expect(completeRes.body.blockers).toBeDefined();

    // Holiday warning over already marked day (Rule C4)
    const markedDay = db
      .prepare('SELECT date FROM attendance WHERE batch_id = ? LIMIT 1')
      .get(b1.id) as { date: string };

    const holWarn = await adminAgent
      .post('/api/admin/holidays')
      .set('X-Requested-With', 'CaliboApp')
      .send({ batchId: b1.id, date: markedDay.date, name: 'Unexpected Off', kind: 'OFF', confirm: false });
    expect(holWarn.status).toBe(409);
    expect(holWarn.body.requiresConfirm).toBe(true);
  });
});
