/**
 * Test form-fill: parseTemplate (placeholder từ .docx) và fillTemplate (điền values).
 * Chạy: node src/scripts/testFormFillWorker.js <path-to-template.docx>
 * Template cần có placeholder dạng {{key}}. Tạo file mẫu có {{name}}, {{date}} rồi test.
 */
const path = require('path');
const fs = require('fs');
const { getPlaceholdersFromDocx } = require('../skills/formFill/parseTemplate');
const { fillTemplate } = require('../skills/formFill/fillTemplate');

async function main() {
  const templatePath = process.argv[2];
  if (!templatePath || !fs.existsSync(templatePath)) {
    console.log('Usage: node src/scripts/testFormFillWorker.js <path-to-template.docx>');
    process.exit(1);
  }
  const buffer = fs.readFileSync(templatePath);
  const placeholders = getPlaceholdersFromDocx(buffer);
  console.log('Placeholders found:', placeholders);

  const values = {};
  placeholders.forEach((k, i) => { values[k] = 'Giá trị mẫu ' + (i + 1); });
  const out = fillTemplate(buffer, values);
  const outPath = path.join(path.dirname(templatePath), 'form-filled-test.docx');
  fs.writeFileSync(outPath, out);
  console.log('Written:', outPath);
}

main().catch(e => { console.error(e); process.exit(1); });
