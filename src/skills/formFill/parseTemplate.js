/**
 * Đọc template .docx và trích danh sách placeholder dạng {{key}}.
 * Word thường tách {{key}} thành nhiều run (<w:t>{{</w:t><w:t>key</w:t><w:t>}}</w:t>),
 * nên cần nối toàn bộ nội dung <w:t> rồi mới chạy regex.
 */
const PizZip = require('pizzip');

const PLACEHOLDER_REGEX = /\{\{([^}]+)\}\}/g;
const WT_CONTENT_REGEX = /<w:t[^>]*>([\s\S]*?)<\/w:t>/gi;

/**
 * Lấy toàn bộ text trong document.xml bằng cách nối nội dung các thẻ <w:t>.
 */
function getFullTextFromDocumentXml(xml) {
  let out = '';
  let match;
  while ((match = WT_CONTENT_REGEX.exec(xml)) !== null) {
    const raw = match[1] || '';
    out += raw
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"');
  }
  return out;
}

/**
 * @param {Buffer} docxBuffer
 * @returns {string[]} Danh sách key (unique)
 */
function getPlaceholdersFromDocx(docxBuffer) {
  const zip = new PizZip(docxBuffer);
  const documentXml = zip.files['word/document.xml'];
  if (!documentXml) return [];
  const xmlStr = documentXml.asText();
  const text = getFullTextFromDocumentXml(xmlStr);
  const keys = new Set();
  let m;
  while ((m = PLACEHOLDER_REGEX.exec(text)) !== null) {
    keys.add(m[1].trim());
  }
  return Array.from(keys);
}

module.exports = {
  getPlaceholdersFromDocx,
  PLACEHOLDER_REGEX,
};
