import express, { type NextFunction, type Request, type Response } from 'express';
import { DB } from './db.ts';
import { createAuthRouter } from './routes/authRoutes.ts';
import { createCommonRouter } from './routes/commonRoutes.ts';
import { createAdminBatchRouter } from './routes/adminBatchRoutes.ts';
import { createAdminPeopleRouter } from './routes/adminPeopleRoutes.ts';
import { createAdminAttendanceRouter } from './routes/adminAttendanceRoutes.ts';
import { createTrainerRouter } from './routes/trainerRoutes.ts';
import { createLearnerRouter } from './routes/learnerRoutes.ts';
import { ServiceError } from './services/attendanceService.ts';
import { runUnmarked11AmCheck } from './services/notificationService.ts';
import { getIstToday } from '../src/shared/date.ts';

export function createApp(db: DB) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, todayIst: getIstToday(), timestamp: new Date().toISOString() });
  });

  // Protected 11:00 AM IST cron endpoint
  app.post('/api/cron/unmarked-check', (req, res) => {
    const expected = process.env.CRON_SECRET?.trim();
    if (expected) {
      const auth = req.headers.authorization;
      if (auth !== `Bearer ${expected}`) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }
    }
    const result = runUnmarked11AmCheck(db);
    res.json(result);
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/common', createCommonRouter(db));
  app.use('/api/admin', createAdminBatchRouter(db));
  app.use('/api/admin', createAdminPeopleRouter(db));
  app.use('/api/admin', createAdminAttendanceRouter(db));
  app.use('/api/trainer', createTrainerRouter(db));
  app.use('/api/learner', createLearnerRouter(db));

  // Error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ServiceError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('[Calibo API Error]', err);
    res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  });

  return app;
}
