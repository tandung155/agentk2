/**
 * FormStorage – upload/get/delete form template file trong Supabase Storage (bucket form-templates).
 * Bucket phải được tạo trong Supabase Dashboard (Storage) tên "form-templates", private.
 */
const { adminSupabase } = require('../config/supabase');

const BUCKET = 'form-templates';

async function ensureBucket() {
  const { data: buckets } = await adminSupabase.storage.listBuckets();
  const exists = (buckets || []).some(b => b.name === BUCKET);
  if (!exists) {
    const { error } = await adminSupabase.storage.createBucket(BUCKET, { public: false });
    if (error) console.warn('FormStorage: createBucket failed (có thể đã tồn tại):', error.message);
  }
}

/**
 * @param {string} storageKey - vd {form_id}.docx
 * @param {Buffer} buffer
 */
async function uploadTemplate(storageKey, buffer) {
  await ensureBucket();
  const { data, error } = await adminSupabase.storage
    .from(BUCKET)
    .upload(storageKey, buffer, { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', upsert: true });
  if (error) throw error;
  return data;
}

/**
 * @param {string} storageKey
 * @returns {Promise<Buffer>}
 */
async function getTemplate(storageKey) {
  const { data, error } = await adminSupabase.storage
    .from(BUCKET)
    .download(storageKey);
  if (error) throw error;
  const ab = await data.arrayBuffer();
  return Buffer.from(ab);
}

/**
 * @param {string} storageKey
 */
async function deleteTemplate(storageKey) {
  const { error } = await adminSupabase.storage
    .from(BUCKET)
    .remove([storageKey]);
  if (error) throw error;
  return true;
}

module.exports = {
  ensureBucket,
  uploadTemplate,
  getTemplate,
  deleteTemplate,
};
