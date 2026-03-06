/**
 * Vision OCR – trích xuất text từ ảnh (Google Cloud Vision API) và PDF (pdf-parse).
 * Dùng cho: form template (placeholder), file user upload (điền form).
 * Env: GOOGLE_CLOUD_VISION_API_KEY hoặc GEMINI_API_KEY (cùng project).
 */
const path = require('path');
const fs = require('fs');
const fetch = require('node-fetch');

const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  require('dotenv').config({ path: envLocalPath });
} else {
  require('dotenv').config();
}

const API_KEY = process.env.GOOGLE_CLOUD_VISION_API_KEY || process.env.GEMINI_API_KEY;

/**
 * Gọi Google Cloud Vision API (DOCUMENT_TEXT_DETECTION) với ảnh base64.
 * @param {Buffer} imageBuffer
 * @returns {Promise<string>} fullTextAnnotation.text hoặc ''
 */
async function extractFromImage(imageBuffer) {
  if (!API_KEY) {
    throw new Error('GOOGLE_CLOUD_VISION_API_KEY hoặc GEMINI_API_KEY cần thiết cho Vision OCR');
  }
  const base64 = imageBuffer.toString('base64');
  const url = `https://vision.googleapis.com/v1/images:annotate?key=${API_KEY}`;
  const body = {
    requests: [
      {
        image: { content: base64 },
        features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
      },
    ],
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error('Vision API error: ' + res.status + ' ' + errText);
  }
  const data = await res.json();
  const fullText = (data.responses && data.responses[0] && data.responses[0].fullTextAnnotation && data.responses[0].fullTextAnnotation.text)
    ? data.responses[0].fullTextAnnotation.text
    : '';
  return fullText;
}

/**
 * Trích xuất text từ PDF buffer (pdf-parse, không OCR).
 * @param {Buffer} pdfBuffer
 * @returns {Promise<string>}
 */
async function extractFromPdf(pdfBuffer) {
  const pdfParse = require('pdf-parse');
  const data = await pdfParse(pdfBuffer);
  return (data && data.text) ? data.text : '';
}

/**
 * Trích xuất text từ buffer: tự nhận dạng loại (image/pdf) và gọi hàm tương ứng.
 * @param {Buffer} buffer
 * @param {string} mimeType - optional, vd 'application/pdf', 'image/png'
 * @returns {Promise<string>}
 */
async function extractText(buffer, mimeType) {
  if (!buffer || !Buffer.isBuffer(buffer)) return '';
  const mime = (mimeType || '').toLowerCase();
  if (mime.indexOf('pdf') !== -1 || (buffer.length > 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46)) {
    return extractFromPdf(buffer);
  }
  if (mime.indexOf('text/plain') !== -1) {
    return buffer.toString('utf8');
  }
  if (mime.indexOf('image') !== -1 || mime === '') {
    return extractFromImage(buffer);
  }
  return '';
}

module.exports = {
  extractFromImage,
  extractFromPdf,
  extractText,
};
