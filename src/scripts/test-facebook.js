// Đảm bảo đọc biến môi trường từ .env.local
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

const facebookService = require('../services/facebookService');

async function testFacebookAPI() {
  try {
    console.log('=== BẮT ĐẦU KIỂM TRA FACEBOOK API ===');
    console.log('Thông tin cấu hình:');
    console.log('- API URL:', facebookService.apiUrl);
    console.log('- Page ID:', facebookService.pageId);
    console.log('- Access Token (đã ẩn):', facebookService.accessToken?.substring(0, 10) + '...');
    
    // Kiểm tra thông tin Page
    console.log('\n1. Đang lấy thông tin Page...');
    const pageInfo = await facebookService.getPageInfo();
    console.log('Facebook Page Info:', pageInfo);
    
    // Hỏi người dùng có muốn đăng bài test không
    const readline = require('readline').createInterface({
      input: process.stdin,
      output: process.stdout
    });
    
    readline.question('\nBạn có muốn đăng bài test lên Facebook Page không? (y/n) ', async (answer) => {
      if (answer.toLowerCase() === 'y') {
        // Thử nghiệm đăng bài đơn giản
        console.log('\n2. Đang thử đăng bài test...');
        const testPost = {
          title: 'Bài đăng thử nghiệm',
          content: 'Đây là bài đăng thử nghiệm từ ứng dụng tự động đăng bài. Nếu bạn thấy bài này, có nghĩa là tích hợp Facebook đã hoạt động!',
          imageUrl: 'https://images.unsplash.com/photo-1481349518771-20055b2a7b24' // URL hình ảnh mẫu
        };
        
        const result = await facebookService.publishPost(testPost);
        console.log('Kết quả đăng bài:', result);
        console.log('Link bài đăng:', result.url);
      } else {
        console.log('Đã hủy việc đăng bài thử nghiệm.');
      }
      
      console.log('\n=== KẾT THÚC KIỂM TRA FACEBOOK API ===');
      readline.close();
    });
    
  } catch (error) {
    console.error('Test thất bại:', error);
  }
}

testFacebookAPI(); 