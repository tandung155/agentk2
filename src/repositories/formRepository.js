/**
 * FormRepository – CRUD bảng forms (Supabase).
 */
const { adminSupabase } = require('../config/supabase');

const TABLE = 'forms';

async function create(form) {
  const row = {
    name: form.name,
    storage_key: form.storage_key,
    placeholders: form.placeholders || [],
    created_by_telegram_user_id: form.created_by_telegram_user_id != null ? form.created_by_telegram_user_id : null,
  };
  if (form.extracted_content != null) row.extracted_content = form.extracted_content;
  const { data, error } = await adminSupabase
    .from(TABLE)
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function getById(id) {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function listAll() {
  const { data, error } = await adminSupabase
    .from(TABLE)
    .select('id, name, storage_key, placeholders, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}

async function deleteById(id) {
  const { error } = await adminSupabase
    .from(TABLE)
    .delete()
    .eq('id', id);
  if (error) throw error;
  return true;
}

module.exports = {
  create,
  getById,
  listAll,
  deleteById,
};
