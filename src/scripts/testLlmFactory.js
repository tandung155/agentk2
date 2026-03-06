/**
 * Script kiểm tra llmFactory (content worker): getChatModel() dùng CONTENT_LLM_* hoặc LLM_*/GEMINI_*/OPENAI_*.
 * Chạy: node src/scripts/testLlmFactory.js
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

const { getChatModel, invokeWithSystemUser } = require('../config/llmFactory');

async function main() {
  const provider = process.env.CONTENT_LLM_PROVIDER || process.env.LLM_PROVIDER || 'gemini';
  console.log('Content worker provider:', provider);

  try {
    const llm = getChatModel();
    const systemContent = 'Bạn là trợ lý. Trả lời ngắn gọn bằng một câu.';
    const userContent = 'Nói "Hello" bằng tiếng Việt.';
    const response = await invokeWithSystemUser(llm, systemContent, userContent);
    console.log('Response:', response);
    console.log('OK – swap provider hoạt động.');
  } catch (err) {
    console.error('Lỗi:', err.message);
    process.exit(1);
  }
}

main();
