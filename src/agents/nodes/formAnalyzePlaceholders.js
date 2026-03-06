/**
 * Node: form_analyze_placeholders – phân tích nội dung form (extracted_content) và định nghĩa placeholders.
 * Dùng Content LLM (llmFactory.getChatModel).
 */
const { getChatModel } = require('../../config/llmFactory');

const PROMPT = `Bạn là trợ lý phân tích form. Nhiệm vụ: đọc nội dung form dưới đây (đã được OCR từ ảnh/PDF, có thể có tiếng Việt), xác định TẤT CẢ các trường thông tin cần người dùng điền vào (ô trống, chỗ cần ghi, mục cần điền, v.v.). Trả về ĐÚNG MỘT JSON, không giải thích thêm. Format: {"placeholders": ["tên_trường_1", "tên_trường_2", ...]}. Dùng tên trường ngắn gọn, không dấu hoặc thay dấu bằng gạch dưới (vd: ho_ten, ngay_sinh, dia_chi). Chỉ liệt kê các trường cần điền, không thêm trường không có trong form. Nếu không thấy trường nào cần điền thì trả {"placeholders": []}.

Nội dung form (sau OCR):
---
{{FORM_TEXT}}
---`;

/**
 * @param {Object} state - { extracted_content }
 * @param {Object} llm - Chat model từ llmFactory
 * @returns {Promise<{ placeholders: string[] }>}
 */
async function formAnalyzePlaceholdersNode(state, llm) {
  const formText = (state.extracted_content || '').trim() || '(trống)';
  const prompt = PROMPT.replace('{{FORM_TEXT}}', formText);
  const raw = await llm.invoke([{ role: 'user', content: prompt }]);
  let placeholders = [];
  try {
    const jsonMatch = (raw && typeof raw === 'string') ? raw.match(/\{[\s\S]*\}/) : null;
    if (jsonMatch) {
      const obj = JSON.parse(jsonMatch[0]);
      const list = obj.placeholders;
      if (Array.isArray(list)) {
        placeholders = list
          .map((x) => (typeof x === 'string' ? x.trim() : String(x)).replace(/\s+/g, '_'))
          .filter(Boolean);
      }
    }
  } catch (e) {
    console.warn('formAnalyzePlaceholders parse error:', e.message);
  }
  return { placeholders };
}

module.exports = { formAnalyzePlaceholdersNode };
