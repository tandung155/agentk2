/**
 * ConversationRepository – CRUD cho telegram_conversations (Supabase).
 * Dùng adminSupabase (service role).
 */
const { adminSupabase } = require('../config/supabase');

const TABLE = 'telegram_conversations';

async function createOrGetConversation(telegram_user_id, telegram_chat_id) {
  const { data: existing, error: findErr } = await adminSupabase
    .from(TABLE)
    .select('*')
    .eq('telegram_user_id', telegram_user_id)
    .eq('telegram_chat_id', telegram_chat_id)
    .limit(1)
    .maybeSingle();

  if (findErr) throw findErr;
  if (existing) return existing;

  const { data: inserted, error } = await adminSupabase
    .from(TABLE)
    .insert({
      telegram_user_id,
      telegram_chat_id,
      status: 'active',
    })
    .select()
    .single();

  if (error) throw error;
  return inserted;
}

async function getConversation(id) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('*')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data;
}

async function updateConversation(id, payload) {
  const allowed = ['status', 'last_intent', 'metadata'];
  const updates = {};
  for (const k of allowed) {
    if (payload[k] !== undefined) updates[k] = payload[k];
  }
  if (Object.keys(updates).length === 0) return await getConversation(id);

  const { data, error } = await adminSupabase
    .from(TABLE)
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

module.exports = {
  createOrGetConversation,
  getConversation,
  updateConversation,
};
