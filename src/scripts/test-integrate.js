// File test tích hợp để kiểm tra luồng hoạt động từ đầu đến cuối
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

// Đọc biến môi trường từ .env.local (ưu tiên)
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

// Import các service cần thiết
const telegramService = require('../services/telegramService');
const linkedinService = require('../services/linkedinService');
const facebookService = require('../services/facebookService');
const googleSheetsService = require('../services/googleSheetsService');

/**
 * Hàm kiểm tra luồng hoạt động đầy đủ
 */
async function testIntegration() {
  console.log('=== KIỂM TRA TÍCH HỢP TOÀN BỘ HỆ THỐNG ===');
  
  try {
    // 1. Kiểm tra kết nối với Google Sheets
    console.log('\n=== 1. Kiểm tra kết nối với Google Sheets ===');
    const sheetsInitResult = await googleSheetsService.init();
    console.log('Kết nối Google Sheets:', sheetsInitResult ? 'Thành công' : 'Thất bại');
    
    // 2. Kiểm tra kết nối với Facebook
    console.log('\n=== 2. Kiểm tra kết nối với Facebook ===');
    try {
      const pageInfo = await facebookService.getPageInfo();
      console.log('Thông tin Facebook Page:');
      console.log('- Tên:', pageInfo.name);
      console.log('- Lượt thích:', pageInfo.fan_count);
      console.log('- Thể loại:', pageInfo.category);
    } catch (fbError) {
      console.error('Không thể kết nối với Facebook:', fbError.message);
    }
    
    // 3. Tạo bài viết mẫu để kiểm tra
    const testPost = {
      title: 'Bài viết kiểm tra tích hợp đa nền tảng',
      content: 'Đây là bài viết kiểm tra khả năng tích hợp đa nền tảng. Hệ thống sẽ đăng bài này lên LinkedIn và Facebook tự động khi được duyệt qua Telegram.',
      imageUrl: 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97',
      sourceData: {
        topic: {
          id: 'test-topic',
          name: 'Kiểm tra'
        },
        scrapedData: [
          {
            content: 'Dữ liệu kiểm tra'
          }
        ]
      }
    };
    
    // 4. Mô phỏng luồng xử lý khi duyệt bài (bỏ qua gửi Telegram)
    console.log('\n=== 3. Kiểm tra mô phỏng luồng xử lý bài đã duyệt ===');
    
    const readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout
    });
    
    readline.question('Bạn có muốn thử đăng bài lên LinkedIn và Facebook không? (y/n) ', async (answer) => {
      if (answer.toLowerCase() === 'y') {
        console.log('Đang thử nghiệm đăng bài...');
        
        try {
          // Đăng bài lên LinkedIn
          console.log('\n- Đăng bài lên LinkedIn...');
          const organizationId = process.env.LINKEDIN_ORGANIZATION_ID || 'default_org_id';
          const linkedinResult = await linkedinService.publishPost(testPost, organizationId);
          console.log('Kết quả LinkedIn:', linkedinResult);
          
          // Đăng bài lên Facebook
          console.log('\n- Đăng bài lên Facebook...');
          const facebookResult = await facebookService.publishPost(testPost);
          console.log('Kết quả Facebook:', facebookResult);
          
          // Lưu vào Google Sheets
          console.log('\n- Lưu bài đăng vào Google Sheets...');
          const publishedPostData = {
            title: testPost.title,
            channel: 'LinkedIn, Facebook',
            approved_by: 'test_user',
            linkedin_post_url: linkedinResult.url,
            facebook_post_url: facebookResult.url
          };
          
          const saveResult = await googleSheetsService.savePublishedPost(publishedPostData);
          console.log('Kết quả lưu vào Google Sheets:', saveResult);
          
          console.log('\n=== KIỂM TRA HOÀN TẤT ===');
          console.log('Đã đăng bài thành công lên cả LinkedIn và Facebook!');
          console.log('LinkedIn:', linkedinResult.url);
          console.log('Facebook:', facebookResult.url);
        } catch (error) {
          console.error('Lỗi khi kiểm tra tích hợp:', error);
        }
      } else {
        console.log('Đã hủy việc kiểm tra đăng bài.');
      }
      
      readline.close();
      
      // Dừng Telegram Bot (nếu đã chạy)
      telegramService.stopBot();
      process.exit(0);
    });
    
  } catch (error) {
    console.error('Lỗi trong quá trình kiểm tra tích hợp:', error);
    process.exit(1);
  }
}

// Chạy kiểm tra
testIntegration(); 