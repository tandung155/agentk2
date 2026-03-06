const googleSheetsService = require('../services/googleSheetsService');

async function testFullFlow() {
  // 1. Khởi tạo Google Sheets service, tạo sheet và header nếu cần
  await googleSheetsService.init();

  // 2. Thêm prompt mẫu nếu chưa có prompt nào
  let next = await googleSheetsService.getNextUnprocessedPrompt();
  if (!next) {
    console.log('Chưa có prompt nào, thêm prompt mẫu vào sheet...');
    const rowData = {
      'Date': new Date().toISOString().split('T')[0],
      'Topic': 'Test Topic',
      'ContentPrompt': 'Viết một bài đăng về quy trình test full flow.',
      'Style': 'informative',
      'Channel': 'linkedin',
      'Language': 'Vietnamese',
      'ImageCount': '1',
      'ImageStyle': 'test image style',
      'Status': ''
    };
    await googleSheetsService.sheet.addRow(rowData);
    console.log('Đã thêm prompt mẫu.');
    next = await googleSheetsService.getNextUnprocessedPrompt();
  }

  // 3. Lấy prompt chưa xử lý
  console.log('Prompt chưa xử lý:', next);

  // 4. Gán PromptID
  const promptId = Date.now().toString();
  await googleSheetsService.assignPromptId(next._rowIndex, promptId);
  console.log('Đã gán PromptID:', promptId);

  // 5. Mô phỏng xử lý: đăng bài và cập nhật kết quả
  console.log('Mô phỏng đăng bài...');
  const linkedinUrl = 'https://linkedin.com/example';
  const facebookUrl = 'https://facebook.com/example';
  await googleSheetsService.updateResultByPromptId(promptId, {
    linkedin_post_url: linkedinUrl,
    facebook_post_url: facebookUrl,
    reject_reason: ''
  });
  console.log('Đã cập nhật kết quả thành công.');

  // 6. Kết thúc
  console.log('Test full flow hoàn thành. Vui lòng kiểm tra Google Sheet.');
}

testFullFlow().catch(console.error); 