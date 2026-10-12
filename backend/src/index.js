import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import participantRoutes from './routes/participants.js';
import sessionRoutes from './routes/sessions.js';
import chatRoutes from './routes/chat.js';
import resultsRoutes from './routes/results.js';
import adminRoutes from './routes/admin.js';
import { adminAuth } from './middleware/adminAuth.js';
import pool from './db/pool.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// ── CORS ──────────────────────────────────────────────────────────────────────
// Allow multiple origins: local dev + Vercel production + any Vercel preview URLs
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
];

if (process.env.FRONTEND_URL) {
  allowedOrigins.push(process.env.FRONTEND_URL);
}
// Allow all Vercel preview deployment URLs for this project
if (process.env.VERCEL_PROJECT_NAME) {
  allowedOrigins.push(`https://${process.env.VERCEL_PROJECT_NAME}.vercel.app`);
}

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, server-to-server)
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      // Allow all *.vercel.app for preview deployments
      /^https:\/\/[a-z0-9-]+-[a-z0-9]+-[a-z0-9]+\.vercel\.app$/.test(origin) ||
      origin.endsWith('.vercel.app')
    ) {
      return callback(null, true);
    }
    console.warn(`CORS blocked origin: ${origin}`);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

app.use(express.json({ limit: '5mb' }));

// ── Security headers ──────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  }
  next();
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), env: process.env.NODE_ENV || 'development' });
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/participants', participantRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/results', resultsRoutes);
app.use('/api/admin', adminAuth, adminRoutes);

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.path} not found` });
});

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Auto-migrate on startup ───────────────────────────────────────────────────
const runMigrations = async () => {
  const client = await pool.connect();
  try {
    // participants
    await client.query(`
      CREATE TABLE IF NOT EXISTS participants (
        id UUID PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        variant CHAR(1) NOT NULL DEFAULT 'A' CHECK (variant IN ('A', 'B')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.query(`ALTER TABLE participants ADD COLUMN IF NOT EXISTS variant CHAR(1) NOT NULL DEFAULT 'A' CHECK (variant IN ('A', 'B'))`);

    // task_sessions
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_sessions (
        id UUID PRIMARY KEY,
        participant_id UUID REFERENCES participants(id) ON DELETE CASCADE,
        task_number INTEGER NOT NULL CHECK (task_number BETWEEN 1 AND 4),
        case_id INTEGER CHECK (case_id BETWEEN 1 AND 4),
        task_type VARCHAR(20) NOT NULL CHECK (task_type IN ('coding', 'debugging')),
        has_ai BOOLEAN NOT NULL DEFAULT FALSE,
        started_at TIMESTAMP,
        submitted_at TIMESTAMP,
        completion_time_minutes DECIMAL(6,2),
        is_timed_out BOOLEAN DEFAULT FALSE,
        UNIQUE(participant_id, task_number)
      )
    `);
    await client.query(`ALTER TABLE task_sessions ADD COLUMN IF NOT EXISTS case_id INTEGER CHECK (case_id BETWEEN 1 AND 4)`);

    // task_submissions
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_submissions (
        id UUID PRIMARY KEY,
        session_id UUID REFERENCES task_sessions(id) ON DELETE CASCADE,
        submitted_code TEXT NOT NULL,
        submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        test_results JSONB,
        tests_passed INTEGER DEFAULT 0,
        tests_total INTEGER DEFAULT 0,
        task_completeness DECIMAL(5,2) DEFAULT 0,
        bugs_fixed INTEGER DEFAULT 0,
        regression_passed BOOLEAN DEFAULT TRUE,
        loc INTEGER DEFAULT 0,
        complexity_classification VARCHAR(50),
        complexity_target_met BOOLEAN
      )
    `);
    await client.query(`ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS loc INTEGER DEFAULT 0`);
    await client.query(`ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS complexity_classification VARCHAR(50)`);
    await client.query(`ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS complexity_target_met BOOLEAN`);

    // ai_interactions
    await client.query(`
      CREATE TABLE IF NOT EXISTS ai_interactions (
        id UUID PRIMARY KEY,
        session_id UUID REFERENCES task_sessions(id) ON DELETE CASCADE,
        prompt_text TEXT NOT NULL,
        response_text TEXT,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        prompt_number INTEGER NOT NULL
      )
    `);

    console.log('✅ Database schema ready');
  } catch (err) {
    console.error('❌ Migration error:', err.message);
    // Non-fatal in production — log but don't crash
  } finally {
    client.release();
  }
};

app.listen(PORT, async () => {
  console.log(`🚀 Research backend running on port ${PORT}`);
  console.log(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔒 Allowed origins: ${allowedOrigins.join(', ')}`);
  await runMigrations();
});
