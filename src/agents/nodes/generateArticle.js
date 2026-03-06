/**
 * Node: generate_article – tạo bài viết từ optimizedContentPrompt (LLM), parse JSON.
 */
const { invokeWithSystemUser } = require('../../config/llmFactory');

const SYSTEM_PROMPT = 'Bạn là chuyên gia viết nội dung cho mạng xã hội. Trước khi tạo bài, hãy tìm kiếm trên web các số liệu mới nhất và trích dẫn nguồn chính xác. Tuân thủ chặt chẽ các yêu cầu trong prompt và trả về JSON hợp lệ.';

/**
 * @param {Object} state - { optimizedContentPrompt, sheetData }
 * @param {Object} llm - Chat model từ llmFactory
 * @returns {Promise<{ generatedContent: { title, content, summary, imagePrompt } }>}
 */
async function generateArticleNode(state, llm) {
  const prompt = state.optimizedContentPrompt || '';
  const raw = await invokeWithSystemUser(llm, SYSTEM_PROMPT, prompt);

  let generatedContent;
  try {
    generatedContent = JSON.parse(raw);
  } catch (e) {
    console.warn('Parse JSON bài viết thất bại, dùng cấu trúc mặc định:', e.message);
    const sheetData = state.sheetData || {};
    generatedContent = {
      title: `Bài viết về ${sheetData.topic || 'chủ đề'}`,
      content: raw,
      summary: raw.substring(0, 100) + '...',
      imagePrompt: `Hình ảnh phù hợp với bài viết: ${sheetData.topic || ''}`,
    };
  }

  if (!generatedContent.title) generatedContent.title = 'Bài viết';
  if (!generatedContent.content) generatedContent.content = '';
  if (!generatedContent.summary) generatedContent.summary = (generatedContent.content && generatedContent.content.substring(0, 100) + '...') || '';
  if (!generatedContent.imagePrompt) generatedContent.imagePrompt = 'Hình minh họa chuyên nghiệp';

  return { generatedContent };
}

module.exports = { generateArticleNode };
