/**
 * Node: form_validate_placeholders – kiểm tra tính chính xác: placeholders có phù hợp với nội dung form không.
 * LLM đối chiếu extracted_content với danh sách placeholders, có thể đề xuất bổ sung nếu thiếu.
 */
const { getChatModel } = require('../../config/llmFactory');

const VALIDATE_PROMPT = `Bạn là người kiểm tra form. Nhiệm vụ: đối chiếu nội dung form (đã OCR) với danh sách placeholders (các trường cần điền) đã được đề xuất. Trả về ĐÚNG MỘT JSON:
- "valid": true nếu danh sách placeholders phù hợp với form (đủ và đúng các trường cần điền).
- "valid": false nếu thiếu trường hoặc có trường không đúng. Khi đó điền "suggested_placeholders": mảng tên trường đúng (thay thế hoàn toàn danh sách cũ).

Chỉ trả JSON, không giải thích.

Nội dung form:
---
{{FORM_TEXT}}
---

Placeholders hiện tại: {{PLACEHOLDERS}}`;

/**
 * @param {Object} state - { extracted_content, placeholders }
 * @param {Object} llm - Chat model từ llmFactory
 * @returns {Promise<{ placeholders: string[], validation_ok: boolean }>}
 */
async function formValidatePlaceholdersNode(state, llm) {
  const extracted = (state.extracted_content || '').trim();
  const placeholders = Array.isArray(state.placeholders) ? state.placeholders : [];
  if (!extracted) {
    return { placeholders, validation_ok: false };
  }
  const prompt = VALIDATE_PROMPT
    .replace('{{FORM_TEXT}}', extracted)
    .replace('{{PLACEHOLDERS}}', JSON.stringify(placeholders));
  let validation_ok = true;
  let finalPlaceholders = placeholders;
  try {
    const raw = await llm.invoke([{ role: 'user', content: prompt }]);
    const jsonMatch = (raw && typeof raw === 'string') ? raw.match(/\{[\s\S]*\}/) : null;
    if (jsonMatch) {
      const obj = JSON.parse(jsonMatch[0]);
      if (obj.valid === false && Array.isArray(obj.suggested_placeholders) && obj.suggested_placeholders.length > 0) {
        finalPlaceholders = obj.suggested_placeholders.map((x) => (typeof x === 'string' ? x.trim() : String(x)).replace(/\s+/g, '_')).filter(Boolean);
      }
      validation_ok = obj.valid !== false;
    }
  } catch (e) {
    console.warn('formValidatePlaceholders error:', e.message);
    validation_ok = placeholders.length > 0;
  }
  return { placeholders: finalPlaceholders, validation_ok };
}

module.exports = { formValidatePlaceholdersNode };
