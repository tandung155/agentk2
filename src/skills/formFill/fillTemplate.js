/**
 * Điền template .docx: thay thế {{key}} bằng giá trị; không sửa layout.
 * Nội dung dài: giá trị có thể chứa \n để xuống dòng (docxtemplater giữ nguyên).
 */
const PizZip = require('pizzip');
const Docxtemplater = require('docxtemplater');

const OPTIONS = {
  delimiters: { start: '{{', end: '}}' },
  paragraphLoop: true,
  linebreaks: true,
};

/**
 * @param {Buffer} templateBuffer
 * @param {Record<string, string>} values - { placeholderKey: value }
 * @returns {Buffer} .docx đã điền
 */
function fillTemplate(templateBuffer, values) {
  const zip = new PizZip(templateBuffer);
  const doc = new Docxtemplater(zip, OPTIONS);
  const safeValues = {};
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined && v !== null) {
      const str = String(v);
      safeValues[k] = str.replace(/\r\n/g, '\n');
    } else {
      safeValues[k] = '';
    }
  }
  doc.render(safeValues);
  return doc.getZip().generate({ type: 'nodebuffer' });
}

module.exports = {
  fillTemplate,
};
