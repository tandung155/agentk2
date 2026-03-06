/**
 * SupervisorService – gọi Gemini 2.0 Pro với message + context, trả về { action, reply_text, slots }.
 */
const { getSupervisorModel } = require('../config/llmFactory');
const { parseSupervisorOutput } = require('../supervisor/schema');
const { SYSTEM_PROMPT, buildUserPrompt } = require('../supervisor/prompts');

/**
 * @param {string} message - Tin nhắn mới từ user
 * @param {Object} context - { conversationId?, lastMessages[], replyToMessageId?, replyToPostSummary? }
 * @returns {Promise<{ action: string, reply_text: string, slots: Object }>}
 */
async function invoke(message, context) {
  context = context || {};
  const lastMessages = context.lastMessages || [];
  const replyToPostSummary = context.replyToPostSummary || null;

  const userContent = buildUserPrompt(lastMessages, message, replyToPostSummary);
  const model = getSupervisorModel();
  const fullMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: userContent },
  ];

  let raw;
  try {
    raw = await model.invoke(fullMessages);
  } catch (err) {
    console.error('Supervisor LLM error:', err);
    return {
      action: 'reply_only',
      reply_text: 'Đang lỗi xử lý, bạn thử lại sau nhé.',
      slots: {},
    };
  }

  return parseSupervisorOutput(raw);
}

module.exports = {
  invoke,
};
