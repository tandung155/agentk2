/**
 * Script test Supervisor LLM (Gemini 2.0 Pro): invoke với message mẫu, in action + reply_text + slots.
 * Chạy: node src/scripts/testSupervisor.js
 */
require('dotenv').config({ path: '.env.local' });
const supervisorService = require('../services/supervisorService');

async function main() {
  console.log('Test SupervisorService.invoke...\n');
  const message = 'Hãy viết giúp tôi một bài theo link này: https://example.com/article';
  const context = { lastMessages: [], replyToPostSummary: null };
  try {
    const out = await supervisorService.invoke(message, context);
    console.log('action:', out.action);
    console.log('reply_text:', out.reply_text);
    console.log('slots:', JSON.stringify(out.slots, null, 2));
  } catch (err) {
    console.error('Lỗi:', err);
    process.exit(1);
  }
}

main();
