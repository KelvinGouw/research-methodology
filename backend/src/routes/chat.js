import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import pool from '../db/pool.js';
import { sendChatMessage } from '../services/geminiService.js';

const router = express.Router();

/**
 * POST /api/chat
 * Send a message to the AI and record it (M5: prompt count)
 */
router.post('/', async (req, res) => {
  const { sessionId, participantId, taskNumber, message, history } = req.body;

  if (!sessionId || !message) {
    return res.status(400).json({ error: 'sessionId and message are required' });
  }

  try {
    // Get current prompt count for this session
    const countResult = await pool.query(
      'SELECT COUNT(*) as count FROM ai_interactions WHERE session_id = $1',
      [sessionId]
    );
    const promptNumber = parseInt(countResult.rows[0].count) + 1;

    // Get AI response
    const aiResponse = await sendChatMessage(history || [], message, taskNumber);

    // Record the interaction (M5)
    const interactionId = uuidv4();
    await pool.query(`
      INSERT INTO ai_interactions (id, session_id, prompt_text, response_text, prompt_number)
      VALUES ($1, $2, $3, $4, $5)
    `, [interactionId, sessionId, message, aiResponse, promptNumber]);

    return res.json({
      response: aiResponse,
      promptNumber, // M5
    });
  } catch (error) {
    console.error('Error in chat:', error);
    const rawMsg = error?.message || '';
    let userMsg = 'AI service unavailable. Please try again.';
    if (rawMsg.includes('GEMINI_API_KEY')) {
      userMsg = rawMsg;
    } else if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('API key not valid')) {
      userMsg = 'API Key Gemini tidak valid. Harap periksa kembali GEMINI_API_KEY di backend/.env atau settings hosting.';
    } else if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('quota')) {
      userMsg = 'Quota API Gemini telah tercapai (rate limit). Silakan coba beberapa saat lagi.';
    }
    return res.status(500).json({ error: userMsg });
  }
});

export default router;
