/**
 * Content workflow: optimize content prompt → generate article → optimize image prompt → generate images.
 * Chạy tuần tự (graph-like); LLM từ llmFactory, image từ imageProvider.
 * Ghi chú: LangGraph (StateGraph) không dùng tại runtime do ESM/CommonJS; có thể chuyển sang StateGraph khi project dùng ESM.
 */
const { getChatModel } = require('../config/llmFactory');
const { optimizeContentPromptNode } = require('./nodes/optimizeContentPrompt');
const { generateArticleNode } = require('./nodes/generateArticle');
const { optimizeImagePromptNode } = require('./nodes/optimizeImagePrompt');
const { generateImagesNode } = require('./nodes/generateImages');

/**
 * Chạy toàn bộ luồng tạo nội dung từ sheetData + defaultConfig.
 * @param {Object} inputState - { sheetData, defaultConfig }
 * @returns {Promise<Object>} State cuối: { ...inputState, optimizedContentPrompt, generatedContent, optimizedImagePrompt, imageUrls }
 */
async function invokeContentGraph(inputState) {
  const llm = getChatModel();
  let state = { ...inputState };

  state = { ...state, ...(await optimizeContentPromptNode(state, llm)) };
  state = { ...state, ...(await generateArticleNode(state, llm)) };
  state = { ...state, ...(await optimizeImagePromptNode(state, llm)) };
  state = { ...state, ...(await generateImagesNode(state)) };

  return state;
}

module.exports = { invokeContentGraph };
