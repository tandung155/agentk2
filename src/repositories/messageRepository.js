/**
 * MessageRepository – ghi/đọc telegram_messages (Supabase).
 * Dùng adminSupabase (service role).
 */
const { adminSupabase } = require('../config/supabase');

const TABLE = 'telegram_messages';

async function appendMessage(conversation_id, role, content, telegram_message_id = null) {
  const row = {
    conversation_id,
    role,
    content,
    telegram_message_id: telegram_message_id != null ? telegram_message_id : null,
  };
  const { data, error } = await adminSupabase.from(TABLE).insert(row).select().single();
  if (error) throw error;
  return data;
}

async function getLastMessages(conversation_id, limit = 10) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('id, role, content, telegram_message_id, created_at')
    .eq('conversation_id', conversation_id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data || []).reverse();
}

module.exports = {
  appendMessage,
  getLastMessages,
};
