import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';

dotenv.config();
const SYSTEM_INSTRUCTION = `You are an AI programming assistant helping a student with a C programming task in an academic research experiment. 

Your role:
- Help the student understand programming concepts
- Provide hints and guidance for C programming
- Help debug C code when asked
- Explain errors and how to fix them

Important guidelines:
- Keep responses concise and focused
- Use simple, clear language
- When showing code examples, use proper C syntax
- Do NOT write the complete solution for the student; instead guide them step by step
- If asked about the answer directly, provide hints instead
- Be encouraging and supportive`;

/**
 * Send a message to Gemini AI and get a response
 * @param {Array} history - Chat history [{role: 'user'|'model', parts: [{text: string}]}]
 * @param {string} newMessage - New user message
 * @param {number} taskId - Current task ID for context
 * @returns {Promise<string>} - AI response text
 */
export const sendChatMessage = async (history, newMessage, taskId) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di Environment Variables backend.');
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const modelsToTry = ['gemini-3.5-flash-lite'];
  let lastError = null;

  for (const modelName of modelsToTry) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: SYSTEM_INSTRUCTION,
      });

      const chat = model.startChat({
        history: history || [],
        generationConfig: {
          maxOutputTokens: 1024,
          temperature: 0.7,
        },
      });

      const result = await chat.sendMessage(newMessage);
      const response = await result.response;
      return response.text();
    } catch (error) {
      console.warn(`Gemini model ${modelName} failed:`, error.message);
      lastError = error;
    }
  }

  throw new Error(`AI service error: ${lastError?.message || 'No response from AI'}`);
};

export default { sendChatMessage };
