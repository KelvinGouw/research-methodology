import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import pool from '../db/pool.js';

const router = express.Router();

/**
 * POST /api/participants
 * Register a new participant – randomly assigns variant A or B (gacha)
 */
router.post('/', async (req, res) => {
  const { name } = req.body;

  if (!name || typeof name !== 'string' || name.trim().length === 0) {
    return res.status(400).json({ error: 'Name is required' });
  }

  try {
    // Gacha: balance variants so roughly half get A, half get B
    // Count existing participants per variant and assign the minority variant
    const countResult = await pool.query(
      `SELECT variant, COUNT(*) as cnt FROM participants GROUP BY variant`
    );
    const counts = { A: 0, B: 0 };
    for (const row of countResult.rows) {
      counts[row.variant] = parseInt(row.cnt);
    }
    // Assign variant that has fewer participants; break ties randomly
    let variant;
    if (counts.A < counts.B) variant = 'A';
    else if (counts.B < counts.A) variant = 'B';
    else variant = Math.random() < 0.5 ? 'A' : 'B';

    const id = uuidv4();
    const result = await pool.query(
      'INSERT INTO participants (id, name, variant) VALUES ($1, $2, $3) RETURNING *',
      [id, name.trim(), variant]
    );

    return res.status(201).json({
      participant: result.rows[0],
      variant,
    });
  } catch (error) {
    console.error('Error creating participant:', error);
    return res.status(500).json({ error: 'Failed to create participant' });
  }
});

/**
 * GET /api/participants
 * Get all participants (for research export)
 */
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        p.*,
        COUNT(DISTINCT ts.id) as tasks_completed
      FROM participants p
      LEFT JOIN task_sessions ts ON p.id = ts.participant_id AND ts.submitted_at IS NOT NULL
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `);
    return res.json({ participants: result.rows });
  } catch (error) {
    console.error('Error fetching participants:', error);
    return res.status(500).json({ error: 'Failed to fetch participants' });
  }
});

/**
 * GET /api/participants/:id
 * Get a single participant (with variant info)
 */
router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM participants WHERE id = $1',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Participant not found' });
    }
    return res.json({ participant: result.rows[0] });
  } catch (error) {
    console.error('Error fetching participant:', error);
    return res.status(500).json({ error: 'Failed to fetch participant' });
  }
});

export default router;
