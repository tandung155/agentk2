/**
 * Form-fill worker: nhận form_id + file user buffer → trích xuất text, map vào placeholder, điền template, trả buffer + missingFields.
 * Không lưu output.
 */
const formRepository = require('../../repositories/formRepository');
const formStorage = require('../../services/formStorage');
const visionOcrService = require('../../services/visionOcrService');
const { getPlaceholdersFromDocx } = require('./parseTemplate');
const { fillTemplate } = require('./fillTemplate');
const { extractTextFromDocx } = require('./extractDocxText');
const llmFactory = require('../../config/llmFactory');

/**
 * Trích toàn bộ text từ file user (PDF, ảnh, hoặc .docx).
 * @param {Buffer} buffer
 * @param {string} mimeType
 * @returns {Promise<string>}
 */
async function extractTextFromUserFile(buffer, mimeType) {
  const mime = (mimeType || '').toLowerCase();
  if (mime.indexOf('wordprocessingml') !== -1 || mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || (buffer[0] === 0x50 && buffer[1] === 0x4B)) {
    return extractTextFromDocx(buffer);
  }
  if (mime.indexOf('text/plain') !== -1) {
    return buffer.toString('utf8');
  }
  return visionOcrService.extractText(buffer, mimeType);
}

/**
 * Dùng LLM map đoạn text trích xuất vào các key placeholder. Trả object { key: value }.
 * @param {string[]} placeholders
 * @param {string} extractedText
 * @returns {Promise<Record<string, string>>}
 */
async function mapTextToPlaceholders(placeholders, extractedText) {
  if (!placeholders || placeholders.length === 0) return {};
  const model = llmFactory.getChatModel();
  const keyList = placeholders.join(', ');
  const prompt = `Nhiệm vụ: từ nội dung văn bản bên dưới, điền vào từng trường (key) bằng giá trị phù hợp. Chỉ trả về JSON duy nhất, không giải thích. Format: {"key1":"giá trị 1","key2":"giá trị 2"}. Các key cần điền: ${keyList}. Nếu không tìm thấy thông tin cho key nào thì để giá trị rỗng "".

Nội dung văn bản:
---
${extractedText || '(trống)'}
---`;
  try {
    const raw = await model.invoke([{ role: 'user', content: prompt }]);
    const jsonMatch = (raw && typeof raw === 'string') ? raw.match(/\{[\s\S]*\}/) : null;
    if (!jsonMatch) return {};
    const obj = JSON.parse(jsonMatch[0]);
    const result = {};
    for (const k of placeholders) {
      result[k] = (obj[k] != null && typeof obj[k] === 'string') ? obj[k].trim() : '';
    }
    return result;
  } catch (e) {
    console.warn('formFillWorker mapTextToPlaceholders LLM error:', e.message);
    return {};
  }
}

/**
 * @param {string} formId - UUID form
 * @param {Buffer} userFileBuffer - file user (Word/PDF/ảnh)
 * @param {string} [mimeType]
 * @param {Record<string, string>} [supplementValues] - giá trị bổ sung từ user (trường thiếu)
 * @returns {Promise<{ success: boolean, outputBuffer?: Buffer, missingFields: string[], values: Record<string, string> }>}
 */
async function run(formId, userFileBuffer, mimeType, supplementValues = {}) {
  const form = await formRepository.getById(formId);
  if (!form) {
    return { success: false, missingFields: [], values: {} };
  }
  const templateBuffer = await formStorage.getTemplate(form.storage_key);
  const placeholders = Array.isArray(form.placeholders) ? form.placeholders : [];
  if (placeholders.length === 0) {
    return { success: false, missingFields: [], values: {} };
  }

  let values = { ...supplementValues };
  if (userFileBuffer && userFileBuffer.length > 0) {
    const extractedText = await extractTextFromUserFile(userFileBuffer, mimeType);
    const mapped = await mapTextToPlaceholders(placeholders, extractedText);
    values = { ...mapped, ...supplementValues };
  }

  const missingFields = placeholders.filter(k => !values[k] || String(values[k]).trim() === '');
  const outputBuffer = fillTemplate(templateBuffer, values);
  return {
    success: missingFields.length === 0,
    outputBuffer,
    missingFields,
    values,
  };
}

module.exports = {
  run,
  extractTextFromUserFile,
  mapTextToPlaceholders,
};
