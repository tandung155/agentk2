/**
 * State schema cho content workflow graph.
 * Dùng object chuẩn (không bắt buộc LangGraph Annotation) để dễ tích hợp CommonJS.
 *
 * @typedef {Object} ContentState
 * @property {Object} sheetData - Dữ liệu từ sheet (topic, contentPrompt, style, channel, language, imageCount, imageStyle, _rowIndex...)
 * @property {Object} defaultConfig - promptDefaults (content + image)
 * @property {string} [optimizedContentPrompt]
 * @property {Object} [generatedContent] - { title, content, summary, imagePrompt }
 * @property {string} [optimizedImagePrompt]
 * @property {Array<string|Buffer>} [imageUrls]
 */

module.exports = {};
