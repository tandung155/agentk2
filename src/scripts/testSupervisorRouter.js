/**
 * Script test SupervisorRouter: execute create_post_from_url với slots (mock telegramService nếu cần).
 * Chạy: node src/scripts/testSupervisorRouter.js
 * Lưu ý: Cần TELEGRAM_BOT_TOKEN và telegramService thật để gửi; có thể mock deps.telegramService để chỉ in log.
 */
require('dotenv').config({ path: '.env.local' });
const supervisorRouter = require('../services/supervisorRouter');

const mockTelegramService = {
  processUrlContent: async (url, ctx) => {
    console.log('[MOCK] processUrlContent called with url:', url);
    if (ctx && ctx.reply) await ctx.reply('(Mock) Đang xử lý URL: ' + url);
  },
  processTextContent: async (brief, ctx) => {
    console.log('[MOCK] processTextContent called with brief length:', brief ? brief.length : 0);
    if (ctx && ctx.reply) await ctx.reply('(Mock) Đang xử lý brief.');
  },
};

async function main() {
  console.log('Test SupervisorRouter.execute create_post_from_url...\n');
  const action = 'create_post_from_url';
  const slots = { url: 'https://example.com/test' };
  const context = { ctx: { reply: async () => {} }, chat_id: 123, username: 'test' };
  const deps = { telegramService: mockTelegramService };
  try {
    const result = await supervisorRouter.execute(action, slots, context, deps);
    console.log('success:', result.success);
    console.log('messageForUser:', result.messageForUser);
  } catch (err) {
    console.error('Lỗi:', err);
    process.exit(1);
  }
}

main();
