// Đảm bảo đọc biến môi trường từ .env.local trước
const path = require('path');
const dotenv = require('dotenv');
const fs = require('fs');

// Đọc biến môi trường từ .env.local
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  console.log('Đang đọc biến môi trường từ .env.local');
  dotenv.config({ path: envLocalPath });
} else {
  console.log('Không tìm thấy file .env.local, đang sử dụng .env mặc định');
  dotenv.config();
}

// Import service sau khi đã đọc biến môi trường
const googleSheetsService = require('./services/googleSheetsService');

// Hiển thị các biến môi trường đã được đọc (chỉ hiển thị tên, không hiển thị giá trị để bảo mật)
console.log('Các biến môi trường đã đọc:');
console.log('GOOGLE_SHEET_ID:', process.env.GOOGLE_SHEET_ID ? '✅ Đã cấu hình' : '❌ Thiếu');
console.log('GOOGLE_SERVICE_ACCOUNT_EMAIL:', process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ? '✅ Đã cấu hình' : '❌ Thiếu');
console.log('GOOGLE_PRIVATE_KEY:', process.env.GOOGLE_PRIVATE_KEY ? '✅ Đã cấu hình' : '❌ Thiếu');

// Hàm mô phỏng việc lưu bài post mới với các kênh truyền thông khác nhau
async function testSavePost() {
  // Kiểm tra khởi tạo kết nối
  await googleSheetsService.init();
  
  // Các kênh truyền thông cần test
  const channels = ['LinkedIn', 'Facebook', 'YouTube', 'TikTok', 'Instagram', 'Twitter'];
  
  console.log('Bắt đầu test lưu bài viết vào Google Sheets...');
  
  // Lưu bài viết mẫu cho mỗi kênh
  for (const channel of channels) {
    // Tạo dữ liệu test dựa trên kênh
    const testPost = {
      title: `Bài test ${channel} - ${new Date().toLocaleTimeString()}`,
      channel: channel,
      approved_by: 'test_user'
    };
    
    // Thêm URLs tương ứng với kênh
    if (channel === 'LinkedIn') {
      testPost.linkedin_post_url = `https://linkedin.com/post/test-${Date.now()}`;
    } else if (channel === 'Facebook') {
      testPost.facebook_post_url = `https://facebook.com/post/test-${Date.now()}`;
    } else {
      // Với các kênh khác, giả định link duy nhất
      testPost.linkedin_post_url = `https://${channel.toLowerCase()}.com/post/test-${Date.now()}`;
    }
    
    console.log(`Đang lưu bài viết ${channel}...`);
    const result = await googleSheetsService.savePublishedPost(testPost);
    
    if (result.success) {
      console.log(`✅ Lưu bài viết ${channel} thành công!`);
    } else {
      console.error(`❌ Lỗi khi lưu bài viết ${channel}:`, result.error);
    }
  }
  
  // Test trường hợp bài viết với cả LinkedIn và Facebook
  const combinedPost = {
    title: `Bài test LinkedIn+Facebook - ${new Date().toLocaleTimeString()}`,
    channel: 'LinkedIn, Facebook',
    approved_by: 'test_user',
    linkedin_post_url: `https://linkedin.com/post/test-combined-${Date.now()}`,
    facebook_post_url: `https://facebook.com/post/test-combined-${Date.now()}`
  };
  
  console.log(`Đang lưu bài viết kết hợp LinkedIn+Facebook...`);
  const combinedResult = await googleSheetsService.savePublishedPost(combinedPost);
  
  if (combinedResult.success) {
    console.log(`✅ Lưu bài viết kết hợp LinkedIn+Facebook thành công!`);
  } else {
    console.error(`❌ Lỗi khi lưu bài viết kết hợp:`, combinedResult.error);
  }
  
  console.log('Hoàn thành test!');
}

// Chạy test
testSavePost().catch(error => {
  console.error('Lỗi khi chạy test:', error);
}); 