/**
 * ConversationService – session và lịch sử chat cho Supervisor.
 * Gọi ConversationRepository + MessageRepository; trả về object phù hợp cho Supervisor (messages array).
 */
const conversationRepository = require('../repositories/conversationRepository');
const messageRepository = require('../repositories/messageRepository');

async function getOrCreateSession(telegram_user_id, chat_id) {
  return await conversationRepository.createOrGetConversation(telegram_user_id, chat_id);
}

async function addUserMessage(conversation_id, content, telegram_message_id = null) {
  return await messageRepository.appendMessage(conversation_id, 'user', content, telegram_message_id);
}

async function addAssistantMessage(conversation_id, content) {
  return await messageRepository.appendMessage(conversation_id, 'assistant', content);
}

async function getContextForSupervisor(conversation_id, lastN = 10) {
  const messages = await messageRepository.getLastMessages(conversation_id, lastN);
  return messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));
}

module.exports = {
  getOrCreateSession,
  addUserMessage,
  addAssistantMessage,
  getContextForSupervisor,
};
