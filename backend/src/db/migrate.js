import pool from './pool.js';

const migrate = async () => {
  const client = await pool.connect();
  try {
    console.log('Running database migrations...');

    // ── participants ──────────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS participants (
        id UUID PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        variant CHAR(1) NOT NULL DEFAULT 'A' CHECK (variant IN ('A', 'B')),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Add variant column to existing participants table if missing
    await client.query(`
      ALTER TABLE participants ADD COLUMN IF NOT EXISTS variant CHAR(1) NOT NULL DEFAULT 'A' CHECK (variant IN ('A', 'B'));
    `);

    // ── task_sessions ─────────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS task_sessions (
        id UUID PRIMARY KEY,
        participant_id UUID REFERENCES participants(id) ON DELETE CASCADE,
        task_number INTEGER NOT NULL CHECK (task_number BETWEEN 1 AND 4),
        case_id INTEGER NOT NULL CHECK (case_id BETWEEN 1 AND 4),
        task_type VARCHAR(20) NOT NULL CHECK (task_type IN ('coding', 'debugging')),
        has_ai BOOLEAN NOT NULL DEFAULT FALSE,
        started_at TIMESTAMP,
        submitted_at TIMESTAMP,
        completion_time_minutes DECIMAL(6,2),
        is_timed_out BOOLEAN DEFAULT FALSE,
        UNIQUE(participant_id, task_number)
      );
    `);

    // Add case_id to existing table if missing
    await client.query(`
      ALTER TABLE task_sessions ADD COLUMN IF NOT EXISTS case_id INTEGER CHECK (case_id BETWEEN 1 AND 4);
    `);

    // ── task_submissions ──────────────────────────────────────────────────────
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
        -- LOC metric (paper §3.3: non-blank, non-comment-only lines)
        loc INTEGER DEFAULT 0,
        -- Complexity metrics (Cases 1 & 2 only)
        complexity_classification VARCHAR(50),
        complexity_target_met BOOLEAN
      );
    `);

    // Add LOC + complexity columns to existing table if missing
    await client.query(`ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS loc INTEGER DEFAULT 0;`);
    await client.query(`ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS complexity_classification VARCHAR(50);`);
    await client.query(`ALTER TABLE task_submissions ADD COLUMN IF NOT EXISTS complexity_target_met BOOLEAN;`);

    // ── ai_interactions ───────────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS ai_interactions (
        id UUID PRIMARY KEY,
        session_id UUID REFERENCES task_sessions(id) ON DELETE CASCADE,
        prompt_text TEXT NOT NULL,
        response_text TEXT,
        sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        prompt_number INTEGER NOT NULL
      );
    `);

    console.log('✅ Database migrations completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
};

migrate().catch(console.error);
