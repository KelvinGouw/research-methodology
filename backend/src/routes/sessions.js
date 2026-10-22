import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import pool from '../db/pool.js';
import { caseDefinitions, buildTasksForVariant } from '../tasks/taskDefinitions.js';
import { runCodingTestCases, runDebuggingTestCases } from '../services/codeExecutor.js';
import { countLOC, classifyComplexity } from '../services/codeAnalysis.js';

const router = express.Router();

/**
 * Helper: get the task object for a given participant + task slot.
 * Looks up the participant's variant then builds the task map.
 */
async function getParticipantTask(participantId, taskNumber) {
  const result = await pool.query(
    'SELECT variant FROM participants WHERE id = $1',
    [participantId]
  );
  if (result.rows.length === 0) return null;
  const variant = result.rows[0].variant || 'A';
  const tasks = buildTasksForVariant(variant);
  return { task: tasks[taskNumber], variant };
}

// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/sessions/start
 * Start a task session (records start time)
 */
router.post('/start', async (req, res) => {
  const { participantId, taskNumber } = req.body;

  if (!participantId || !taskNumber) {
    return res.status(400).json({ error: 'participantId and taskNumber are required' });
  }

  try {
    // Check participant exists and get their variant
    const taskData = await getParticipantTask(participantId, taskNumber);
    if (!taskData) return res.status(404).json({ error: 'Participant not found' });
    const { task, variant } = taskData;

    if (!task) {
      return res.status(400).json({ error: `Invalid task number: ${taskNumber}` });
    }

    // Upsert session (allow restart if not yet submitted)
    const sessionId = uuidv4();
    await pool.query(`
      INSERT INTO task_sessions (id, participant_id, task_number, case_id, task_type, has_ai, started_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW())
      ON CONFLICT (participant_id, task_number)
      DO UPDATE SET submitted_at = NULL
      RETURNING *
    `, [sessionId, participantId, taskNumber, task.caseId, task.type, task.hasAI]);

    // Set started_at as late as possible — right before sending response —
    // so the frontend timer starts as close to "task visible" as possible.
    const startedAt = new Date();
    const updateResult = await pool.query(`
      UPDATE task_sessions
      SET started_at = $1
      WHERE participant_id = $2 AND task_number = $3
      RETURNING *
    `, [startedAt, participantId, taskNumber]);

    return res.status(201).json({
      session: updateResult.rows[0],
      variant,
      caseId: task.caseId,
      caseTitle: task.title,
      problem: task.problem,
      pdfUrl: task.pdfUrl || null,
      starterCode: task.starterCode,
      taskType: task.type,
      hasAI: task.hasAI,
      timeLimit: task.timeLimit,
      language: task.language,
    });
  } catch (error) {
    console.error('Error starting session:', error);
    return res.status(500).json({ error: 'Failed to start session' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /api/sessions/submit
 * Submit code for a task – runs test cases, computes metrics, records everything
 */
router.post('/submit', async (req, res) => {
  const { participantId, taskNumber, code, isTimeout } = req.body;

  if (!participantId || !taskNumber || code === undefined) {
    return res.status(400).json({ error: 'participantId, taskNumber, and code are required' });
  }

  try {
    // Get task definition from participant's variant
    const taskData = await getParticipantTask(participantId, taskNumber);
    if (!taskData) return res.status(404).json({ error: 'Participant not found' });
    const { task } = taskData;

    if (!task) {
      return res.status(400).json({ error: `Invalid task number: ${taskNumber}` });
    }

    // Get session
    const sessionResult = await pool.query(
      'SELECT * FROM task_sessions WHERE participant_id = $1 AND task_number = $2',
      [participantId, taskNumber]
    );

    if (sessionResult.rows.length === 0) {
      return res.status(404).json({ error: 'Session not found. Please start the task first.' });
    }

    const session = sessionResult.rows[0];
    const startedAt = new Date(session.started_at);
    const now = new Date();
    const elapsedMinutes = (now - startedAt) / 1000 / 60;

    // Completion time
    const completionTime = isTimeout ? task.timeLimit : Math.min(elapsedMinutes, task.timeLimit);

    // ── LOC metric (all cases) ─────────────────────────────────────────────
    const loc = countLOC(code);

    // ── Complexity metric (coding / sorting cases) ─────────────────────────
    let complexityClassification = null;
    let complexityTargetMet = null;
    let complexityRationale = null;

    let testResults = null;
    let testsPassed = 0;
    let testsTotal = 0;
    let taskCompleteness = 0;
    let bugsFixed = 0;
    let regressionPassed = true;

    if (task.type === 'coding') {
      // Run functional tests
      const results = await runCodingTestCases(code, task.testCases);
      testResults = results.results;
      testsPassed = results.passed;
      testsTotal = results.total;
      taskCompleteness = results.completeness;

      // Complexity analysis for sorting cases (Cases 1 & 2)
      const complexityResult = classifyComplexity(code);
      complexityClassification = complexityResult.classification;
      complexityTargetMet = complexityResult.targetMet;
      complexityRationale = complexityResult.rationale;
    } else if (task.type === 'debugging') {
      const results = await runDebuggingTestCases(
        code,
        task.bugTestCases,
        task.regressionTestCases
      );
      testResults = { bugResults: results.bugResults, regressionResults: results.regressionResults };
      bugsFixed = results.bugsFixed;
      regressionPassed = results.regressionPassed;
      testsTotal = task.bugTestCases.length;
      testsPassed = bugsFixed;
      taskCompleteness = (bugsFixed / testsTotal) * 100;
    }

    // Update session with submission time
    await pool.query(`
      UPDATE task_sessions
      SET submitted_at = NOW(),
          completion_time_minutes = $1,
          is_timed_out = $2
      WHERE participant_id = $3 AND task_number = $4
    `, [completionTime, !!isTimeout, participantId, taskNumber]);

    // Record submission with all metrics
    const submissionId = uuidv4();
    await pool.query(`
      INSERT INTO task_submissions
        (id, session_id, submitted_code, test_results, tests_passed, tests_total,
         task_completeness, bugs_fixed, regression_passed,
         loc, complexity_classification, complexity_target_met)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    `, [
      submissionId,
      session.id,
      code,
      JSON.stringify(testResults),
      testsPassed,
      testsTotal,
      taskCompleteness,
      bugsFixed,
      regressionPassed,
      loc,
      complexityClassification,
      complexityTargetMet,
    ]);

    return res.json({
      success: true,
      metrics: {
        completionTime,
        taskCompleteness,
        bugsFixed,
        regressionPassed,
        isTimeout: !!isTimeout,
        loc,
        complexityClassification,
        complexityTargetMet,
        complexityRationale,
      },
      testResults: task.type === 'coding' ? testResults : testResults,
      testsPassed,
      testsTotal,
      taskType: task.type,
    });
  } catch (error) {
    console.error('Error submitting task:', error);
    return res.status(500).json({ error: 'Failed to submit task' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/sessions/info/:participantId
 * Returns the participant's variant assignment and task schedule
 * Must be defined BEFORE /:participantId to avoid wildcard capture
 */
router.get('/info/:participantId', async (req, res) => {
  const { participantId } = req.params;

  try {
    const pResult = await pool.query(
      'SELECT * FROM participants WHERE id = $1',
      [participantId]
    );
    if (pResult.rows.length === 0) {
      return res.status(404).json({ error: 'Participant not found' });
    }
    const participant = pResult.rows[0];
    const variant = participant.variant || 'A';
    const tasks = buildTasksForVariant(variant);

    const schedule = Object.values(tasks).map(t => ({
      slot: t.id,
      caseId: t.caseId,
      type: t.type,
      hasAI: t.hasAI,
      title: t.title,
      timeLimit: t.timeLimit,
    }));

    return res.json({ participant, variant, schedule });
  } catch (error) {
    console.error('Error fetching session info:', error);
    return res.status(500).json({ error: 'Failed to fetch session info' });
  }
});

// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/sessions/:participantId
 * Get all sessions for a participant
 * NOTE: Must be defined AFTER /info/:participantId
 */
router.get('/:participantId', async (req, res) => {
  const { participantId } = req.params;

  try {
    const result = await pool.query(`
      SELECT ts.*, sub.tests_passed, sub.tests_total, sub.task_completeness,
             sub.bugs_fixed, sub.loc, sub.complexity_classification, sub.complexity_target_met
      FROM task_sessions ts
      LEFT JOIN task_submissions sub ON ts.id = sub.session_id
      WHERE ts.participant_id = $1
      ORDER BY ts.task_number
    `, [participantId]);

    return res.json({ sessions: result.rows });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    return res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

export default router;
