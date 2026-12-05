import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { createDatabase } from './server/db.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import { createApp } from './server/app.ts';
import { runUnmarked11AmCheck } from './server/services/notificationService.ts';

async function startServer() {
  const db = createDatabase();
  seedDatabaseIfEmpty(db);

  // Run initial 11 AM check on boot (deduped)
  runUnmarked11AmCheck(db);

  const app = createApp(db);
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Calibo Attendance server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Calibo Attendance server:', err);
  process.exit(1);
});
