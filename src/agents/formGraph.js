/**
 * Form workflow: extract content (Vision OCR) → analyze placeholders (LLM) → validate placeholders (LLM).
 * Chạy tuần tự (graph-like), tương tự contentGraph. Supervisor gọi Form Management Worker → worker gọi graph này.
 *
 * @typedef FormGraphState
 * @property {Buffer} formFileBuffer
 * @property {string} [formFileMimeType]
 * @property {string} [formFileName]
 * @property {string} [formName]
 * @property {string} [extracted_content]
 * @property {string[]} [placeholders]
 * @property {boolean} [validation_ok]
 */
const { getChatModel } = require('../config/llmFactory');
const { formExtractContentNode } = require('./nodes/formExtractContent');
const { formAnalyzePlaceholdersNode } = require('./nodes/formAnalyzePlaceholders');
const { formValidatePlaceholdersNode } = require('./nodes/formValidatePlaceholders');

/**
 * Chạy toàn bộ luồng xử lý form: OCR → phân tích placeholders → kiểm tra tính chính xác.
 * @param {FormGraphState} inputState - { formFileBuffer, formFileMimeType, formFileName?, formName? }
 * @returns {Promise<FormGraphState>} State cuối: { ...inputState, extracted_content, placeholders, validation_ok }
 */
async function invokeFormGraph(inputState) {
  const llm = getChatModel();
  let state = { ...inputState };

  state = { ...state, ...(await formExtractContentNode(state)) };
  state = { ...state, ...(await formAnalyzePlaceholdersNode(state, llm)) };
  state = { ...state, ...(await formValidatePlaceholdersNode(state, llm)) };

  return state;
}

module.exports = { invokeFormGraph };
