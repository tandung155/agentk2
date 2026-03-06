/**
 * Node: form_extract_content – trích xuất toàn bộ text từ file form bằng Vision OCR.
 * Input: formFileBuffer, formFileMimeType
 * Output: extracted_content (string)
 */
const formTemplateExtractionService = require('../../services/formTemplateExtractionService');

/**
 * @param {Object} state - { formFileBuffer, formFileMimeType }
 * @returns {Promise<{ extracted_content: string }>}
 */
async function formExtractContentNode(state) {
  const buffer = state.formFileBuffer;
  const mimeType = state.formFileMimeType || '';
  const extracted_content = await formTemplateExtractionService.extractFormTextWithVisionOnly(buffer, mimeType);
  return { extracted_content: extracted_content || '' };
}

module.exports = { formExtractContentNode };
