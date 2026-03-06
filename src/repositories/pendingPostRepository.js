/**
 * PendingPostRepository – CRUD cho pending_posts (Supabase).
 * Dùng adminSupabase (service role).
 */
const { adminSupabase } = require('../config/supabase');

const TABLE = 'pending_posts';

async function create(payload) {
  const row = {
    conversation_id: payload.conversation_id != null ? payload.conversation_id : null,
    telegram_user_id: payload.telegram_user_id,
    telegram_chat_id: payload.telegram_chat_id,
    telegram_message_id: payload.telegram_message_id != null ? payload.telegram_message_id : null,
    title: payload.title,
    content: payload.content,
    summary: payload.summary != null ? payload.summary : null,
    image_urls: Array.isArray(payload.image_urls) ? payload.image_urls : (payload.image_urls ? [payload.image_urls] : []),
    image_prompt: payload.image_prompt != null ? payload.image_prompt : null,
    source_data: payload.source_data != null ? payload.source_data : {},
    status: payload.status || 'awaiting_approval',
  };
  const { data, error } = await adminSupabase.from(TABLE).insert(row).select().single();
  if (error) throw error;
  return data;
}

async function getByTelegramMessageId(chat_id, message_id) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('*')
    .eq('telegram_chat_id', chat_id)
    .eq('telegram_message_id', message_id)
    .eq('status', 'awaiting_approval')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();
  if (error && error.code !== 'PGRST116') throw error;
  return data;
}

async function getByConversationId(conversation_id) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('*')
    .eq('conversation_id', conversation_id)
    .eq('status', 'awaiting_approval')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function getById(id) {
  const { data, error } = await adminSupabase.from(TABLE).select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

async function updateStatus(id, status) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .update({ status })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

module.exports = {
  create,
  getByTelegramMessageId,
  getByConversationId,
  getById,
  updateStatus,
};
