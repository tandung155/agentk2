/**
 * LLM phân tích nội dung form (text đã trích bằng Vision OCR) và trả về danh sách placeholders (các trường cần điền).
 * Dùng Content LLM (llmFactory.getChatModel).
 */
const llmFactory = require('../config/llmFactory');

const PROMPT = `Bạn là trợ lý phân tích form. Nhiệm vụ: đọc nội dung form dưới đây (đã được OCR từ ảnh/PDF, có thể có tiếng Việt), xác định TẤT CẢ các trường thông tin cần người dùng điền vào (ô trống, chỗ cần ghi, mục cần điền, v.v.). Trả về ĐÚNG MỘT JSON, không giải thích thêm. Format: {"placeholders": ["tên_trường_1", "tên_trường_2", ...]}. Dùng tên trường ngắn gọn, không dấu hoặc thay dấu bằng gạch dưới (vd: ho_ten, ngay_sinh, dia_chi). Chỉ liệt kê các trường cần điền, không thêm trường không có trong form. Nếu không thấy trường nào cần điền thì trả {"placeholders": []}.

Nội dung form (sau OCR):
---
{{FORM_TEXT}}
---`;

/**
 * @param {string} formText - Toàn bộ text đã trích từ form (Vision OCR).
 * @returns {Promise<string[]>} Mảng tên placeholder (key dùng khi điền form).
 */
async function analyzeFormTextToPlaceholders(formText) {
  const model = llmFactory.getChatModel();
  const prompt = PROMPT.replace('{{FORM_TEXT}}', (formText || '').trim() || '(trống)');
  try {
    const raw = await model.invoke([{ role: 'user', content: prompt }]);
    const jsonMatch = (raw && typeof raw === 'string') ? raw.match(/\{[\s\S]*\}/) : null;
    if (!jsonMatch) return [];
    const obj = JSON.parse(jsonMatch[0]);
    const list = obj.placeholders;
    if (!Array.isArray(list)) return [];
    return list.map((x) => (typeof x === 'string' ? x.trim() : String(x)).replace(/\s+/g, '_')).filter(Boolean);
  } catch (e) {
    console.warn('formPlaceholderLLM error:', e.message);
    return [];
  }
}

module.exports = {
  analyzeFormTextToPlaceholders,
};
