import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import authRoutes from './routes/auth';
import groupRoutes from './routes/groups';
import expenseRoutes from './routes/expenses';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(
  cors({
    origin: process.env.CLIENT_URL?.split(',') ?? true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// --- API routes ---
app.use('/api/auth', authRoutes);
app.use('/api/groups', groupRoutes);
// Expenses are nested under groups: /api/groups/:id/expenses
app.use('/api/groups', expenseRoutes);

// --- Health check ---
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'splitly-api',
    env: process.env.NODE_ENV ?? 'development',
    time: new Date().toISOString(),
  });
});

// --- Serve built frontend in production ---
if (isProd) {
  const clientDist = path.resolve(__dirname, '../client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[Splitly] server listening on http://0.0.0.0:${PORT} (${process.env.NODE_ENV ?? 'development'})`
  );
});
