import express from 'express';
import pool from '../db/pool.js';

const router = express.Router();

/**
 * GET /api/results/export
 * Export all research data as JSON (for SPSS/Python analysis)
 * Returns all metrics M1-M5 for all participants
 */
router.get('/export', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        p.id as participant_id,
        p.name as participant_name,
        p.created_at as experiment_date,
        ts.task_number,
        ts.task_type,
        ts.has_ai,
        ts.started_at,
        ts.submitted_at,
        ROUND(ts.completion_time_minutes::numeric, 2) as completion_time_minutes,
        ts.is_timed_out,
        sub.tests_passed,
        sub.tests_total,
        ROUND(sub.task_completeness::numeric, 2) as task_completeness_percent,
        sub.bugs_fixed,
        sub.regression_passed,
        COALESCE(ai_count.prompt_count, 0) as ai_prompt_count
      FROM participants p
      JOIN task_sessions ts ON p.id = ts.participant_id
      LEFT JOIN task_submissions sub ON ts.id = sub.session_id
      LEFT JOIN (
        SELECT session_id, COUNT(*) as prompt_count
        FROM ai_interactions
        GROUP BY session_id
      ) ai_count ON ts.id = ai_count.session_id
      WHERE ts.submitted_at IS NOT NULL
      ORDER BY p.created_at, ts.task_number
    `);

    // Organize by participant for easier analysis
    const byParticipant = {};
    for (const row of result.rows) {
      if (!byParticipant[row.participant_id]) {
        byParticipant[row.participant_id] = {
          participantId: row.participant_id,
          participantName: row.participant_name,
          experimentDate: row.experiment_date,
          tasks: {},
        };
      }

      byParticipant[row.participant_id].tasks[`task${row.task_number}`] = {
        taskNumber: row.task_number,
        taskType: row.task_type,
        hasAI: row.has_ai,
        // M1/M4: Completion time
        completionTimeMinutes: row.completion_time_minutes,
        isTimeout: row.is_timed_out,
        // M2: Task Completeness (coding tasks)
        taskCompletenessPercent: row.task_completeness_percent,
        testsPassed: row.tests_passed,
        testsTotal: row.tests_total,
        // M3: Bugs Fixed (debugging tasks)
        bugsFixed: row.bugs_fixed,
        regressionPassed: row.regression_passed,
        // M5: AI prompt count (AI tasks only)
        aiPromptCount: row.ai_prompt_count,
      };
    }

    // Flat table format for SPSS
    const flatTable = result.rows.map(row => ({
      participant_id: row.participant_id,
      participant_name: row.participant_name,
      task_number: row.task_number,
      task_type: row.task_type,
      has_ai: row.has_ai ? 1 : 0,
      // M1: Task Completion Time (coding tasks)
      m1_completion_time: row.task_type === 'coding' ? row.completion_time_minutes : null,
      // M2: Task Completeness (coding tasks)
      m2_task_completeness: row.task_type === 'coding' ? row.task_completeness_percent : null,
      // M3: Bugs Fixed (debugging tasks)
      m3_bugs_fixed: row.task_type === 'debugging' ? row.bugs_fixed : null,
      // M4: Time to Fix (debugging tasks)
      m4_time_to_fix: row.task_type === 'debugging' ? row.completion_time_minutes : null,
      // M5: AI Prompts (AI tasks only)
      m5_ai_prompts: row.has_ai ? row.ai_prompt_count : null,
    }));

    return res.json({
      exportedAt: new Date().toISOString(),
      totalParticipants: Object.keys(byParticipant).length,
      totalRecords: result.rows.length,
      byParticipant: Object.values(byParticipant),
      flatTable, // Ready for SPSS import
    });
  } catch (error) {
    console.error('Error exporting results:', error);
    return res.status(500).json({ error: 'Failed to export results' });
  }
});

/**
 * GET /api/results/summary
 * Get summary statistics for all metrics
 */
router.get('/summary', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        ts.task_number,
        ts.has_ai,
        COUNT(*) as n,
        ROUND(AVG(ts.completion_time_minutes)::numeric, 2) as mean_completion_time,
        ROUND(STDDEV(ts.completion_time_minutes)::numeric, 2) as sd_completion_time,
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ts.completion_time_minutes) as median_completion_time,
        ROUND(AVG(sub.task_completeness)::numeric, 2) as mean_completeness,
        ROUND(AVG(sub.bugs_fixed)::numeric, 2) as mean_bugs_fixed,
        COALESCE(ROUND(AVG(ai_count.prompt_count)::numeric, 2), 0) as mean_ai_prompts
      FROM task_sessions ts
      LEFT JOIN task_submissions sub ON ts.id = sub.session_id
      LEFT JOIN (
        SELECT session_id, COUNT(*) as prompt_count
        FROM ai_interactions
        GROUP BY session_id
      ) ai_count ON ts.id = ai_count.session_id
      WHERE ts.submitted_at IS NOT NULL
      GROUP BY ts.task_number, ts.has_ai
      ORDER BY ts.task_number
    `);

    return res.json({ summary: result.rows });
  } catch (error) {
    console.error('Error fetching summary:', error);
    return res.status(500).json({ error: 'Failed to fetch summary' });
  }
});

export default router;
