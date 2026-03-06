/**
 * Node: optimize_image_prompt – tối ưu prompt hình ảnh từ sheetData + defaultConfig + generatedContent (LLM).
 */
const { invokeWithSystemUser } = require('../../config/llmFactory');

const SYSTEM_PROMPT = `Bạn là chuyên gia tạo prompt hình ảnh. Nhiệm vụ của bạn là tuân thủ các nguyên tắc chung và ưu tiên tuyệt đối các thiết lập do người dùng cung cấp (số lượng hình ảnh, kích thước, phong cách). Nếu người dùng không cung cấp, hãy sử dụng cấu hình mặc định.`;

/**
 * @param {Object} state - { sheetData, defaultConfig, generatedContent }
 * @param {Object} llm - Chat model từ llmFactory
 * @returns {Promise<{ optimizedImagePrompt: string }>}
 */
async function optimizeImagePromptNode(state, llm) {
  const sheetData = state.sheetData || {};
  const defaultConfig = state.defaultConfig || {};
  const content = state.generatedContent || {};
  const channel = sheetData.channel || 'linkedin';

  const imageConfig = defaultConfig.image || {};
  const promptInput = {
    topic: sheetData.topic || 'N/A',
    imageStyle: sheetData.imageStyle || '',
    imageCount: sheetData.imageCount || imageConfig.count || 1,
    defaultStyle: imageConfig.style || '',
    size: (imageConfig.size && imageConfig.size[channel]) || '1024x1024',
    quality: imageConfig.quality || '',
    colors: imageConfig.brandColors || '',
    contentTitle: content.title || '',
    contentSummary: content.summary || '',
    generatedImagePrompt: content.imagePrompt || '',
  };

  const userPrompt = `
Hãy tạo prompt tối ưu để tạo hình ảnh cho ${channel.toUpperCase()} dựa trên thông tin sau:

THÔNG TIN CHÍNH:
- Chủ đề: ${promptInput.topic}
- Phong cách hình ảnh yêu cầu: ${promptInput.imageStyle}
- Số lượng hình ảnh: ${promptInput.imageCount}

THÔNG TIN BÀI VIẾT:
- Tiêu đề: ${promptInput.contentTitle}
- Tóm tắt: ${promptInput.contentSummary}
- Mô tả hình ảnh từ nội dung: ${promptInput.generatedImagePrompt}

CẤU HÌNH MẶC ĐỊNH:
- Kênh: ${channel}
- Kích thước: ${promptInput.size}
- Phong cách mặc định: ${promptInput.defaultStyle}
- Chất lượng: ${promptInput.quality}
- Màu sắc thương hiệu: ${promptInput.colors}

HƯỚNG DẪN: Tạo một prompt hoàn chỉnh, chi tiết và sáng tạo để tạo hình ảnh đẹp và phù hợp. Kết hợp phong cách yêu cầu với phong cách mặc định. Đảm bảo hình ảnh phản ánh đúng thông điệp bài viết.
`;

  const optimizedImagePrompt = await invokeWithSystemUser(llm, SYSTEM_PROMPT, userPrompt);
  return { optimizedImagePrompt };
}

module.exports = { optimizeImagePromptNode };
