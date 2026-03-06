/**
 * Trích xuất text thuần từ file .docx (đọc word/document.xml, bỏ thẻ XML).
 */
const PizZip = require('pizzip');

function stripXmlTags(xml) {
  return xml
    .replace(/<w:p[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {Buffer} docxBuffer
 * @returns {string}
 */
function extractTextFromDocx(docxBuffer) {
  const zip = PizZip.load(docxBuffer);
  const documentXml = zip.files['word/document.xml'];
  if (!documentXml) return '';
  return stripXmlTags(documentXml.asText());
}

module.exports = { extractTextFromDocx };
