import express from 'express';
import pool from '../db/pool.js';

const router = express.Router();

/**
 * GET /api/admin/results
 * Full dashboard data for all participants – intended for researchers/admins.
 * Returns all metrics per paper §3.3:
 *   - Functional correctness (tests passed)
 *   - LOC
 *   - Complexity classification & target attainment (Cases 1 & 2)
 *   - Debugging success + regression (Cases 3 & 4)
 *   - Task completion time
 *   - AI interaction count (AI tasks)
 *   - Variant assignment
 */
router.get('/results', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.id                          AS participant_id,
        p.name                        AS participant_name,
        p.variant                     AS variant,
        p.created_at                  AS experiment_date,
        ts.task_number,
        ts.case_id,
        ts.task_type,
        ts.has_ai,
        ts.started_at,
        ts.submitted_at,
        ROUND(ts.completion_time_minutes::numeric, 2)      AS completion_time_minutes,
        ts.is_timed_out,
        sub.tests_passed,
        sub.tests_total,
        ROUND(sub.task_completeness::numeric, 2)           AS task_completeness_percent,
        sub.bugs_fixed,
        sub.regression_passed,
        sub.loc,
        sub.complexity_classification,
        sub.complexity_target_met,
        COALESCE(ai_count.prompt_count, 0)                 AS ai_prompt_count
      FROM participants p
      JOIN task_sessions ts ON p.id = ts.participant_id
      LEFT JOIN task_submissions sub ON ts.id = sub.session_id
      LEFT JOIN (
        SELECT session_id, COUNT(*) AS prompt_count
        FROM ai_interactions
        GROUP BY session_id
      ) ai_count ON ts.id = ai_count.session_id
      ORDER BY p.created_at, ts.task_number
    `);

    // Group by participant
    const byParticipant = {};
    for (const row of result.rows) {
      if (!byParticipant[row.participant_id]) {
        byParticipant[row.participant_id] = {
          participantId: row.participant_id,
          participantName: row.participant_name,
          variant: row.variant,
          experimentDate: row.experiment_date,
          tasksCompleted: 0,
          tasks: {},
        };
      }
      const entry = byParticipant[row.participant_id];
      if (row.submitted_at) entry.tasksCompleted++;

      entry.tasks[`task${row.task_number}`] = {
        taskNumber: row.task_number,
        caseId: row.case_id,
        taskType: row.task_type,
        hasAI: row.has_ai,
        submittedAt: row.submitted_at,
        isTimeout: row.is_timed_out,
        completionTimeMinutes: row.completion_time_minutes,
        // Correctness
        testsPassed: row.tests_passed,
        testsTotal: row.tests_total,
        taskCompletenessPercent: row.task_completeness_percent,
        // Debugging
        bugsFixed: row.bugs_fixed,
        regressionPassed: row.regression_passed,
        // LOC
        loc: row.loc,
        // Complexity (coding only)
        complexityClassification: row.complexity_classification,
        complexityTargetMet: row.complexity_target_met,
        // AI
        aiPromptCount: row.ai_prompt_count,
      };
    }

    // Flat table for SPSS/Excel import
    const flatTable = result.rows.map(row => ({
      participant_id: row.participant_id,
      participant_name: row.participant_name,
      variant: row.variant,
      task_number: row.task_number,
      case_id: row.case_id,
      task_type: row.task_type,
      has_ai: row.has_ai ? 1 : 0,
      submitted: row.submitted_at ? 1 : 0,
      is_timed_out: row.is_timed_out ? 1 : 0,
      completion_time_minutes: row.completion_time_minutes,
      // Functional correctness
      tests_passed: row.tests_passed,
      tests_total: row.tests_total,
      task_completeness_percent: row.task_completeness_percent,
      // Debugging
      bugs_fixed: row.task_type === 'debugging' ? row.bugs_fixed : null,
      regression_passed: row.task_type === 'debugging' ? (row.regression_passed ? 1 : 0) : null,
      // LOC
      loc: row.loc,
      // Complexity (Cases 1 & 2)
      complexity_classification: row.task_type === 'coding' ? row.complexity_classification : null,
      complexity_target_met: row.task_type === 'coding' ? (row.complexity_target_met ? 1 : 0) : null,
      // AI
      ai_prompt_count: row.has_ai ? row.ai_prompt_count : null,
    }));

    return res.json({
      exportedAt: new Date().toISOString(),
      totalParticipants: Object.keys(byParticipant).length,
      totalRecords: result.rows.length,
      variantCounts: {
        A: Object.values(byParticipant).filter(p => p.variant === 'A').length,
        B: Object.values(byParticipant).filter(p => p.variant === 'B').length,
      },
      byParticipant: Object.values(byParticipant),
      flatTable,
    });
  } catch (error) {
    console.error('Error fetching admin results:', error);
    return res.status(500).json({ error: 'Failed to fetch results' });
  }
});

/**
 * GET /api/admin/participants
 * All participants with their variant and completion status
 */
router.get('/participants', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.id, p.name, p.variant, p.created_at,
        COUNT(DISTINCT ts.id) FILTER (WHERE ts.submitted_at IS NOT NULL) AS tasks_submitted,
        ARRAY_AGG(ts.task_number ORDER BY ts.task_number) FILTER (WHERE ts.submitted_at IS NOT NULL) AS submitted_tasks
      FROM participants p
      LEFT JOIN task_sessions ts ON p.id = ts.participant_id
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `);
    return res.json({ participants: result.rows });
  } catch (error) {
    console.error('Error fetching admin participants:', error);
    return res.status(500).json({ error: 'Failed to fetch participants' });
  }
});

/**
 * GET /api/admin/participant/:id
 * Detailed results for one participant including submitted code and AI interactions
 */
router.get('/participant/:id', async (req, res) => {
  const { id } = req.params;
  try {
    // Participant info
    const pResult = await pool.query('SELECT * FROM participants WHERE id = $1', [id]);
    if (pResult.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const participant = pResult.rows[0];

    // Sessions + submissions
    const sessResult = await pool.query(`
      SELECT
        ts.*,
        sub.id AS submission_id, sub.submitted_code, sub.submitted_at AS sub_submitted_at,
        sub.test_results, sub.tests_passed, sub.tests_total,
        sub.task_completeness, sub.bugs_fixed, sub.regression_passed,
        sub.loc, sub.complexity_classification, sub.complexity_target_met,
        COALESCE(ai_count.prompt_count, 0) AS ai_prompt_count
      FROM task_sessions ts
      LEFT JOIN task_submissions sub ON ts.id = sub.session_id
      LEFT JOIN (
        SELECT session_id, COUNT(*) AS prompt_count FROM ai_interactions GROUP BY session_id
      ) ai_count ON ts.id = ai_count.session_id
      WHERE ts.participant_id = $1
      ORDER BY ts.task_number
    `, [id]);

    // AI interactions per session
    const aiResult = await pool.query(`
      SELECT ai.*, ts.task_number
      FROM ai_interactions ai
      JOIN task_sessions ts ON ai.session_id = ts.id
      WHERE ts.participant_id = $1
      ORDER BY ts.task_number, ai.prompt_number
    `, [id]);

    return res.json({
      participant,
      sessions: sessResult.rows,
      aiInteractions: aiResult.rows,
    });
  } catch (error) {
    console.error('Error fetching participant detail:', error);
    return res.status(500).json({ error: 'Failed to fetch participant details' });
  }
});

/**
 * GET /api/admin/summary
 * Aggregate statistics grouped by case_id × has_ai
 */
router.get('/summary', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        ts.case_id,
        ts.task_type,
        ts.has_ai,
        COUNT(*) AS n,
        ROUND(AVG(ts.completion_time_minutes)::numeric, 2)  AS mean_completion_time,
        ROUND(STDDEV(ts.completion_time_minutes)::numeric, 2) AS sd_completion_time,
        ROUND(AVG(sub.task_completeness)::numeric, 2)        AS mean_completeness,
        ROUND(AVG(sub.bugs_fixed)::numeric, 2)               AS mean_bugs_fixed,
        ROUND(AVG(sub.loc)::numeric, 1)                      AS mean_loc,
        COUNT(*) FILTER (WHERE sub.complexity_target_met = TRUE)  AS complexity_met_count,
        COALESCE(ROUND(AVG(ai_count.prompt_count)::numeric, 2), 0) AS mean_ai_prompts
      FROM task_sessions ts
      LEFT JOIN task_submissions sub ON ts.id = sub.session_id
      LEFT JOIN (
        SELECT session_id, COUNT(*) AS prompt_count FROM ai_interactions GROUP BY session_id
      ) ai_count ON ts.id = ai_count.session_id
      WHERE ts.submitted_at IS NOT NULL
      GROUP BY ts.case_id, ts.task_type, ts.has_ai
      ORDER BY ts.case_id
    `);
    return res.json({ summary: result.rows });
  } catch (error) {
    console.error('Error fetching summary:', error);
    return res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

export default router;
