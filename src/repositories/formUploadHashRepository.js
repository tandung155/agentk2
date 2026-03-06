/**
 * FormUploadHashRepository – kiểm tra trùng file (hash) và ghi hash sau khi xử lý.
 */
const { adminSupabase } = require('../config/supabase');

const TABLE = 'form_upload_hashes';

async function findByHash(fileHash) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('*')
    .eq('file_hash', fileHash)
    .order('processed_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function create(fileHash, conversationId = null) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .insert({ file_hash: fileHash, conversation_id: conversationId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

module.exports = {
  findByHash,
  create,
};
