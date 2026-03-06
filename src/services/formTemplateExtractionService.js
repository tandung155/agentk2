/**
 * Trích xuất toàn bộ text từ file form (ảnh, PDF, .docx) CHỈ bằng Google Cloud Vision OCR.
 * Luồng: file → (nếu PDF/docx: chuyển từng trang thành ảnh) → Vision OCR từng ảnh → nối text.
 * Không dùng PizZip, pdf-parse hay thư viện đọc file khác để lấy nội dung.
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const visionOcrService = require('./visionOcrService');

const envLocal = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocal)) require('dotenv').config({ path: envLocal });
else require('dotenv').config();

/**
 * Chuyển PDF buffer thành mảng buffer ảnh (từng trang). Dùng pdf-to-img (ESM).
 * @param {Buffer} pdfBuffer
 * @returns {Promise<Buffer[]>}
 */
async function pdfToImageBuffers(pdfBuffer) {
  const pdf = (await import('pdf-to-img')).default;
  const doc = await pdf(pdfBuffer, { scale: 2 });
  const pages = [];
  for (let i = 1; i <= doc.length; i++) {
    const pageBuffer = await doc.getPage(i);
    pages.push(pageBuffer);
  }
  return pages;
}

/**
 * Chuyển .docx buffer thành PDF buffer (cần LibreOffice). Trả null nếu lỗi.
 * @param {Buffer} docxBuffer
 * @returns {Promise<Buffer|null>}
 */
function docxToPdfBuffer(docxBuffer) {
  return new Promise((resolve) => {
    try {
      const libre = require('libreoffice-convert');
      libre.convert(docxBuffer, '.pdf', undefined, (err, pdfBuffer) => {
        if (err) {
          console.warn('formTemplateExtraction: LibreOffice convert failed (cần cài LibreOffice):', err.message);
          resolve(null);
          return;
        }
        resolve(pdfBuffer);
      });
    } catch (e) {
      console.warn('formTemplateExtraction: libreoffice-convert not available:', e.message);
      resolve(null);
    }
  });
}

/**
 * Trích toàn bộ text từ file form CHỈ bằng Vision OCR.
 * - Ảnh (image/*): gửi trực tiếp Vision.
 * - PDF: chuyển từng trang thành ảnh (pdf-to-img), Vision từng ảnh, nối.
 * - .docx: chuyển thành PDF (LibreOffice) rồi xử lý như PDF. Nếu không có LibreOffice thì trả '' và log.
 * @param {Buffer} buffer
 * @param {string} [mimeType]
 * @returns {Promise<string>}
 */
async function extractFormTextWithVisionOnly(buffer, mimeType) {
  if (!buffer || !Buffer.isBuffer(buffer)) return '';
  const mime = (mimeType || '').toLowerCase();

  if (mime.indexOf('image') !== -1 || (mime === '' && !isPdf(buffer) && !isDocx(buffer))) {
    return visionOcrService.extractFromImage(buffer);
  }

  if (mime.indexOf('pdf') !== -1 || isPdf(buffer)) {
    const pageBuffers = await pdfToImageBuffers(buffer);
    let fullText = '';
    for (let i = 0; i < pageBuffers.length; i++) {
      const text = await visionOcrService.extractFromImage(pageBuffers[i]);
      fullText += (fullText ? '\n\n' : '') + (text || '');
    }
    return fullText;
  }

  if (mime.indexOf('wordprocessingml') !== -1 || mime.indexOf('document') !== -1 || isDocx(buffer)) {
    const pdfBuffer = await docxToPdfBuffer(buffer);
    if (!pdfBuffer) return '';
    return extractFormTextWithVisionOnly(pdfBuffer, 'application/pdf');
  }

  return '';
}

function isPdf(buf) {
  return buf.length >= 4 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
}

function isDocx(buf) {
  return buf.length >= 2 && buf[0] === 0x50 && buf[1] === 0x4B;
}

module.exports = {
  extractFormTextWithVisionOnly,
  pdfToImageBuffers,
  docxToPdfBuffer,
};
