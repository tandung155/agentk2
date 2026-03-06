/**
 * Cập nhật lại cột placeholders cho form đã lưu (đọc template từ Storage, parse placeholder, update DB).
 * Chạy: node src/scripts/repairFormPlaceholders.js <form_id>
 * Ví dụ: node src/scripts/repairFormPlaceholders.js 3de20315-65d3-4202-8583-8f876603a0f7
 */
const path = require('path');
const fs = require('fs');
if (fs.existsSync(path.resolve(process.cwd(), '.env.local'))) {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local') });
} else {
  require('dotenv').config();
}

const formId = process.argv[2];
if (!formId) {
  console.log('Usage: node src/scripts/repairFormPlaceholders.js <form_id>');
  process.exit(1);
}

const formRepository = require('../repositories/formRepository');
const formStorage = require('../services/formStorage');
const { getPlaceholdersFromDocx } = require('../skills/formFill/parseTemplate');
const { adminSupabase } = require('../config/supabase');

async function main() {
  const form = await formRepository.getById(formId);
  if (!form) {
    console.log('Không tìm thấy form id:', formId);
    process.exit(1);
  }
  console.log('Form:', form.name, 'storage_key:', form.storage_key);
  const templateBuffer = await formStorage.getTemplate(form.storage_key);
  const placeholders = getPlaceholdersFromDocx(templateBuffer);
  console.log('Placeholders tìm thấy:', placeholders);
  if (placeholders.length === 0) {
    console.log('Không tìm thấy {{key}} nào trong template. Kiểm tra file Word có đúng định dạng {{tên_trường}} không.');
    process.exit(1);
  }
  const { error } = await adminSupabase
    .from('forms')
    .update({ placeholders })
    .eq('id', formId);
  if (error) {
    console.error('Lỗi cập nhật:', error.message);
    process.exit(1);
  }
  console.log('Đã cập nhật placeholders cho form', formId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
