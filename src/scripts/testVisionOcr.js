/**
 * Test Vision OCR: gọi visionOcrService với file ảnh hoặc PDF (đường dẫn từ tham số).
 * Cần GOOGLE_CLOUD_VISION_API_KEY hoặc GEMINI_API_KEY trong .env.local
 * Chạy: node src/scripts/testVisionOcr.js [path-to-image-or-pdf]
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local') });
const visionOcrService = require('../services/visionOcrService');

async function main() {
  const filePath = process.argv[2];
  if (!filePath || !fs.existsSync(filePath)) {
    console.log('Usage: node src/scripts/testVisionOcr.js <path-to-image-or-pdf>');
    process.exit(1);
  }
  const buffer = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.pdf' ? 'application/pdf' : (ext === '.png' ? 'image/png' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : '');
  console.log('File size:', buffer.length, 'bytes, mime:', mime);
  try {
    const text = await visionOcrService.extractText(buffer, mime);
    console.log('Extracted text length:', text.length);
    console.log('--- Text (first 1000 chars) ---');
    console.log(text.substring(0, 1000));
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}

main();
