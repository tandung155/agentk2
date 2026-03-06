/**
 * Node: optimize_content_prompt – tối ưu prompt nội dung từ sheetData + defaultConfig (LLM).
 */
const { invokeWithSystemUser } = require('../../config/llmFactory');

const SYSTEM_PROMPT = `Bạn là chuyên gia tạo prompt. Nhiệm vụ của bạn là tuân thủ các nguyên tắc chung sau và ưu tiên tuyệt đối các thiết lập do người dùng cung cấp (ngôn ngữ, độ dài, phong cách, cấu trúc). Nếu người dùng không cung cấp, hãy sử dụng cấu hình mặc định.`;

/**
 * @param {Object} state - { sheetData, defaultConfig }
 * @param {Object} llm - Chat model từ llmFactory
 * @returns {Promise<{ optimizedContentPrompt: string }>}
 */
async function optimizeContentPromptNode(state, llm) {
  const sheetData = state.sheetData || {};
  const defaultConfig = state.defaultConfig || {};
  const channel = sheetData.channel || 'linkedin';

  const contentConfig = defaultConfig.content || {};
  const promptInput = {
    topic: sheetData.topic || 'N/A',
    contentPrompt: sheetData.contentPrompt || '',
    userStyle: sheetData.style || '',
    defaultStyle: (contentConfig.style && contentConfig.style[channel]) || '',
    channel,
    language: sheetData.language || contentConfig.language || 'English (US)',
    wordCount: (contentConfig.wordCount && contentConfig.wordCount[channel]) || '300-500 words',
    structure: (contentConfig.structure && contentConfig.structure[channel]) || '',
    quality: contentConfig.quality || '',
  };

  const userPrompt = `
Hãy tạo prompt tối ưu để tạo nội dung ${promptInput.channel.toUpperCase()} dựa trên thông tin sau:

THÔNG TIN TỪ NGƯỜI DÙNG:
- Chủ đề: ${promptInput.topic}
- Yêu cầu nội dung: ${promptInput.contentPrompt}
- Phong cách yêu cầu: ${promptInput.userStyle}

CẤU HÌNH MẶC ĐỊNH:
- Kênh: ${promptInput.channel}
- Ngôn ngữ: ${promptInput.language}
- Độ dài: ${promptInput.wordCount}
- Phong cách mặc định: ${promptInput.defaultStyle}
- Cấu trúc: ${promptInput.structure}
- Tiêu chuẩn chất lượng: ${promptInput.quality}

Tạo một prompt hoàn chỉnh, chi tiết nhưng ngắn gọn, dễ hiểu để tạo nội dung. Prompt phải bao gồm cả format phản hồi JSON với các trường: title, content, summary, imagePrompt.
`;

  const optimizedContentPrompt = await invokeWithSystemUser(llm, SYSTEM_PROMPT, userPrompt);
  return { optimizedContentPrompt };
}

module.exports = { optimizeContentPromptNode };
