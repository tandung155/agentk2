/**
 * Script kiểm tra dữ liệu Supabase: conversations, messages, pending_posts, post_records.
 * Chạy: node src/scripts/checkDb.js
 * Cần .env.local có SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (hoặc SUPABASE_ANON_KEY).
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const envLocal = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocal)) {
  dotenv.config({ path: envLocal });
} else {
  dotenv.config();
}

const { adminSupabase } = require('../config/supabase');

async function main() {
  console.log('=== Kiểm tra DB Supabase (Sprint 02 tables) ===\n');

  try {
    // 1. telegram_conversations
    const { data: convs, error: e1 } = await adminSupabase
      .from('telegram_conversations')
      .select('id, telegram_user_id, telegram_chat_id, status, last_intent, created_at')
      .order('created_at', { ascending: false })
      .limit(20);
    if (e1) {
      console.log('telegram_conversations:', e1.message || e1);
    } else {
      console.log('telegram_conversations (mới nhất trước):', convs.length, 'dòng');
      convs.forEach((c, i) => {
        console.log(`  ${i + 1}. id=${c.id} user=${c.telegram_user_id} chat=${c.telegram_chat_id} status=${c.status} created=${c.created_at}`);
      });
    }

    // 2. telegram_messages (theo conversation gần nhất)
    let convId = convs && convs.length && convs[0] && convs[0].id;
    if (convId) {
      const { data: msgs, error: e2 } = await adminSupabase
        .from('telegram_messages')
        .select('id, role, content, telegram_message_id, created_at')
        .eq('conversation_id', convId)
        .order('created_at', { ascending: true })
        .limit(30);
      if (e2) {
        console.log('\ntelegram_messages (lỗi):', e2.message || e2);
      } else {
        console.log('\ntelegram_messages (conversation', convId, '):', msgs.length, 'dòng');
        msgs.forEach((m, i) => {
          const preview = (m.content || '').substring(0, 60);
          console.log(`  ${i + 1}. [${m.role}] ${preview}${m.content && m.content.length > 60 ? '...' : ''} (msg_id=${m.telegram_message_id})`);
        });
      }
    }

    // 3. pending_posts
    const { data: pending, error: e3 } = await adminSupabase
      .from('pending_posts')
      .select('id, telegram_chat_id, telegram_message_id, title, status, created_at')
      .order('created_at', { ascending: false })
      .limit(10);
    if (e3) {
      console.log('\npending_posts:', e3.message || e3);
    } else {
      console.log('\npending_posts:', pending.length, 'dòng');
      pending.forEach((p, i) => {
        console.log(`  ${i + 1}. id=${p.id} chat=${p.telegram_chat_id} msg=${p.telegram_message_id} title=${(p.title || '').substring(0, 40)} status=${p.status}`);
      });
    }

    // 4. post_records
    const { data: records, error: e4 } = await adminSupabase
      .from('post_records')
      .select('id, title, channel, approved_by, linkedin_post_url, facebook_post_url, reject_reason, created_at')
      .order('created_at', { ascending: false })
      .limit(10);
    if (e4) {
      console.log('\npost_records:', e4.message || e4);
    } else {
      console.log('\npost_records:', records.length, 'dòng');
      records.forEach((r, i) => {
        console.log(`  ${i + 1}. channel=${r.channel} approved_by=${r.approved_by} title=${(r.title || '').substring(0, 40)}`);
      });
    }

    console.log('\n=== Kết thúc kiểm tra DB ===');
  } catch (err) {
    console.error('Lỗi:', err.message);
    process.exit(1);
  }
}

main();
