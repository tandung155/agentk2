/**
 * Script test content graph: invoke với sheetData + defaultConfig mẫu, in state cuối.
 * Chạy: node src/scripts/testContentGraph.js
 * Cần LLM_PROVIDER + GEMINI_API_KEY hoặc OPENAI_API_KEY; IMAGE_PROVIDER=openai cần OPENAI_API_KEY.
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

const promptDefaults = require('../config/promptDefaults');
const { invokeContentGraph } = require('../agents/contentGraph');

const mockSheetData = {
  topic: 'Test topic từ script',
  contentPrompt: 'Viết 2 câu giới thiệu ngắn.',
  style: 'professional',
  channel: 'linkedin',
  language: 'VN',
  imageCount: 1,
  imageStyle: 'minimal',
};

async function main() {
  console.log('Input sheetData:', mockSheetData);
  try {
    const finalState = await invokeContentGraph({
      sheetData: mockSheetData,
      defaultConfig: promptDefaults,
    });
    console.log('\n--- State cuối ---');
    console.log('optimizedContentPrompt (đoạn đầu):', (finalState.optimizedContentPrompt || '').substring(0, 200));
    console.log('generatedContent:', finalState.generatedContent ? {
      title: finalState.generatedContent.title,
      contentLength: finalState.generatedContent.content?.length,
      summaryLength: finalState.generatedContent.summary?.length,
    } : null);
    console.log('imageUrls count:', (finalState.imageUrls || []).length);
    console.log('OK – content graph chạy xong.');
  } catch (err) {
    console.error('Lỗi:', err);
    process.exit(1);
  }
}

main();
