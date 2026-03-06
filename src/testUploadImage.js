require('dotenv').config({ path: '.env.local' });
const linkedinService = require('./services/linkedinService');

async function testImageUpload() {
  try {
    console.log('Bắt đầu thử nghiệm tải hình ảnh lên LinkedIn');

    // Sử dụng URL hình ảnh từ dịch vụ ổn định - unsplash
    const testImageUrl = 'https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=800&h=600&auto=format&fit=crop';
    const organizationId = process.env.LINKEDIN_ORGANIZATION_ID;

    console.log(`Organization ID: ${organizationId}`);
    console.log(`URL hình ảnh test: ${testImageUrl}`);

    // Thử tải hình ảnh
    const assetId = await linkedinService.uploadImage(testImageUrl, organizationId);
    
    if (assetId) {
      console.log('Tải hình ảnh thành công!');
      console.log('Asset ID:', assetId);
      
      // Thử đăng bài với hình ảnh
      const testPost = {
        title: 'Bài viết thử nghiệm với hình ảnh',
        content: 'Đây là bài viết để kiểm tra việc tải lên hình ảnh và đăng bài với hình ảnh. ' + new Date().toISOString(),
        imageUrl: testImageUrl
      };
      
      console.log('Đang thử đăng bài với hình ảnh...');
      const result = await linkedinService.publishPost(testPost, organizationId);
      console.log('Đăng bài thành công:', result);
    } else {
      console.error('Tải hình ảnh thất bại!');
    }
  } catch (error) {
    console.error('Lỗi khi thử nghiệm tải hình ảnh:', error);
  }
}

testImageUpload(); 