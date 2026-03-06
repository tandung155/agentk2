/**
 * PostRecordRepository – ghi post_records (Supabase), thay thế googleSheetsService.savePublishedPost.
 * Dùng adminSupabase (service role).
 */
const { adminSupabase } = require('../config/supabase');

const TABLE = 'post_records';

async function create(payload) {
  const row = {
    pending_post_id: payload.pending_post_id != null ? payload.pending_post_id : null,
    title: payload.title,
    channel: payload.channel,
    approved_by: payload.approved_by != null ? payload.approved_by : null,
    linkedin_post_url: payload.linkedin_post_url != null ? payload.linkedin_post_url : null,
    facebook_post_url: payload.facebook_post_url != null ? payload.facebook_post_url : null,
    reject_reason: payload.reject_reason != null ? payload.reject_reason : null,
    telegram_message_id: payload.telegram_message_id != null ? String(payload.telegram_message_id) : null,
  };
  const { data, error } = await adminSupabase.from(TABLE).insert(row).select().single();
  if (error) throw error;
  return data;
}

module.exports = {
  create,
};
