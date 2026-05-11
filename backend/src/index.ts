import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { config } from './config';
import { requireAuth } from './auth';
import authRouter from './routes/auth';
import chatRouter from './routes/chat';
import statusRouter from './routes/status';
import specialistsRouter from './routes/specialists';
import { startTelegramBot } from './telegram';
import { userExists, createUser, getUserByUsername } from './db';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const app = express();

// --- Middleware ---
app.use(express.json({ limit: '1mb' }));
app.use(
  cors({
    origin: config.nodeEnv === 'production' ? false : '*',
    credentials: true,
  }),
);

// Rate limiting — stricter for auth, looser for chat
app.use(
  '/api/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  }),
);

app.use(
  '/api/',
  rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

// --- Routes ---
app.use('/api/auth', authRouter);
app.use('/api', chatRouter);
app.use('/api', specialistsRouter);
app.use('/api/status', statusRouter);

// Protect /api/auth/me with auth middleware
app.get('/api/auth/me', requireAuth, (_req, res) => {
  res.json({ userId: _req.user!.userId, username: _req.user!.username });
});

// Serve the built frontend in production
if (config.nodeEnv === 'production') {
  const frontendDist = path.resolve(__dirname, '../../frontend/dist');
  app.use(express.static(frontendDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

// --- Auto-create admin user if none exist ---
async function ensureAdminUser() {
  if (!userExists()) {
    const hash = await bcrypt.hash(config.adminPassword, 12);
    createUser(uuidv4(), config.adminUsername, hash);
    console.log(`[MedFusion] Created admin user: ${config.adminUsername}`);
  }
}

// --- Start server ---
async function main() {
  await ensureAdminUser();

  app.listen(config.port, () => {
    console.log(`[MedFusion] Server running on http://0.0.0.0:${config.port}`);
    console.log(`[MedFusion] Ollama model: ${config.ollamaModel} @ ${config.ollamaBaseUrl}`);
    console.log(`[MedFusion] Environment: ${config.nodeEnv}`);
  });

  startTelegramBot();
}

main().catch((err) => {
  console.error('[MedFusion] Fatal error:', err);
  process.exit(1);
});
