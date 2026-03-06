/**
 * Kiểm tra form trong DB theo id. Chạy: node src/scripts/checkForm.js <form_id>
 */
const path = require('path');
const fs = require('fs');
if (fs.existsSync(path.resolve(process.cwd(), '.env.local'))) {
  require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local') });
} else {
  require('dotenv').config();
}

const formId = process.argv[2] || '3de20315-65d3-4202-8583-8f876603a0f7';
const formRepository = require('../repositories/formRepository');

async function main() {
  console.log('=== Kiểm tra form id:', formId, '===\n');
  try {
    const form = await formRepository.getById(formId);
    if (!form) {
      console.log('Không tìm thấy form với id này.');
      return;
    }
    console.log('id:', form.id);
    console.log('name:', form.name);
    console.log('storage_key:', form.storage_key);
    console.log('placeholders:', JSON.stringify(form.placeholders, null, 2));
    console.log('created_by_telegram_user_id:', form.created_by_telegram_user_id);
    console.log('created_at:', form.created_at);
    console.log('updated_at:', form.updated_at);
    console.log('\n→ Lưu form đúng: có name, storage_key, placeholders (mảng key cần điền).');
    console.log('→ File template nằm trong Supabase Storage bucket form-templates, key =', form.storage_key);
  } catch (e) {
    console.error('Lỗi:', e.message);
    process.exit(1);
  }
}

main();
