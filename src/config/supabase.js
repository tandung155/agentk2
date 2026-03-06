const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const fs = require('fs');

// Load env: Docker truyền qua process.env; local ưu tiên .env.local
if (!process.env.SUPABASE_URL) {
  const envLocal = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envLocal)) require('dotenv').config({ path: envLocal });
  else require('dotenv').config();
}

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Client với anonymous key cho các thao tác thông thường
const supabase = createClient(supabaseUrl, supabaseKey);

// Client với service role key cho các thao tác admin
const adminSupabase = createClient(supabaseUrl, serviceRoleKey);

// Kiểm tra kết nối (ưu tiên bảng users; nếu không tồn tại — vd Supabase local — thử telegram_conversations hoặc coi như OK)
const testConnection = async () => {
  try {
    const { error } = await supabase.from('users').select('id').limit(1);
    if (error) {
      const msg = (error.message || '').toLowerCase();
      if (msg.indexOf('relation') !== -1 && msg.indexOf('does not exist') !== -1) {
        const { error: err2 } = await supabase.from('telegram_conversations').select('id').limit(1);
        if (err2) {
          const msg2 = (err2.message || '').toLowerCase();
          if (msg2.indexOf('does not exist') !== -1) {
            console.log('Supabase kết nối OK (chưa có bảng users/telegram_conversations, chạy migration nếu cần).');
            return true;
          }
          throw err2;
        }
        console.log('Kết nối đến Supabase thành công (bảng telegram_conversations).');
        return true;
      }
      throw error;
    }
    console.log('Kết nối đến Supabase thành công.');
    return true;
  } catch (error) {
    console.error('Không thể kết nối đến Supabase:', error);
    return false;
  }
};

module.exports = {
  supabase,
  adminSupabase,
  testConnection
}; 