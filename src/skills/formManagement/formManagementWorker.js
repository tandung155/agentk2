/**
 * Form Management Worker – skill: trích xuất chính xác nội dung form, định nghĩa placeholders, kiểm tra tính chính xác.
 * Luồng chạy qua form graph (LangGraph-style): OCR → phân tích → validate.
 * Supervisor gọi worker này khi user thêm form mới; worker trả về placeholders + extracted_content để lưu DB.
 */
const { invokeFormGraph } = require('../../agents/formGraph');

/**
 * Chạy luồng xử lý form (form graph): OCR → LLM phân tích placeholders → LLM kiểm tra tính chính xác.
 * @param {Object} input - { formFileBuffer, formFileMimeType?, formFileName?, formName? }
 * @returns {Promise<{ success: boolean, placeholders: string[], extracted_content: string, validation_ok?: boolean, error?: string }>}
 */
async function run(input) {
  const { formFileBuffer, formFileMimeType = '', formFileName = '', formName = '' } = input || {};
  if (!formFileBuffer || !Buffer.isBuffer(formFileBuffer)) {
    return { success: false, placeholders: [], extracted_content: '', error: 'Thiếu file form.' };
  }
  try {
    const state = await invokeFormGraph({
      formFileBuffer,
      formFileMimeType,
      formFileName,
      formName,
    });
    const extracted_content = (state.extracted_content || '').trim();
    if (!extracted_content) {
      return {
        success: false,
        placeholders: [],
        extracted_content: '',
        error: 'Không trích xuất được nội dung form (kiểm tra Vision API hoặc thử file ảnh/PDF/.docx khác). Với .docx cần cài LibreOffice trên server.',
      };
    }
    const placeholders = Array.isArray(state.placeholders) ? state.placeholders : [];
    return {
      success: true,
      placeholders,
      extracted_content,
      validation_ok: state.validation_ok !== false,
    };
  } catch (err) {
    console.error('formManagementWorker.run error:', err);
    return {
      success: false,
      placeholders: [],
      extracted_content: '',
      error: err.message || String(err),
    };
  }
}

module.exports = {
  run,
};
