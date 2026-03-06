require('dotenv').config({ path: '.env.local' });
const axios = require('axios');
const linkedinService = require('./services/linkedinService');

async function testLinkedIn() {
  try {
    // Kiểm tra và so sánh token
    const envToken = process.env.LINKEDIN_ACCESS_TOKEN || 'không có';
    const serviceToken = linkedinService.accessToken || 'không có';
    
    console.log('So sánh token:');
    console.log('- Token từ env (20 ký tự đầu):', envToken.substring(0, 20) + '...');
    console.log('- Token trong service (20 ký tự đầu):', serviceToken.substring(0, 20) + '...');
    console.log('- Token giống nhau:', envToken === serviceToken);
    
    // Đảm bảo linkedinService sử dụng token hiện tại
    if (envToken !== serviceToken) {
      console.log('Token không khớp, cập nhật token trong service...');
      linkedinService.setAccessToken(envToken);
    }
    
    // Kiểm tra token bằng cách gọi trực tiếp API
    console.log('\nKiểm tra token bằng axios trực tiếp:');
    try {
      const response = await axios.get('https://api.linkedin.com/v2/organizationalEntityAcls?q=roleAssignee', {
        headers: {
          'Authorization': `Bearer ${linkedinService.accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
          'LinkedIn-Version': '202404'
        }
      });
      console.log('Kết quả kiểm tra trực tiếp:', response.status, JSON.stringify(response.data, null, 2));
    } catch (error) {
      console.error('Lỗi khi kiểm tra token trực tiếp:', error.response ? {
        status: error.response.status,
        data: error.response.data
      } : error.message);
    }

    // Kiểm tra token bằng service
    console.log('\nKiểm tra token bằng linkedinService:');
    const isValid = await linkedinService.isTokenValid();
    console.log('Token hợp lệ:', isValid);
    
    if (isValid) {
      // Lấy thông tin tổ chức
      const orgInfo = await linkedinService.getOrganizationInfo();
      console.log('Thông tin tổ chức:', JSON.stringify(orgInfo, null, 2));
      
      // Thử đăng một bài viết test
      const testArticle = {
        title: 'Bài viết test',
        content: 'Đây là bài viết test từ API LinkedIn thật. ' + new Date().toISOString(),
        imageUrl: null
      };
      
      const orgId = process.env.LINKEDIN_ORGANIZATION_ID;
      console.log(`Đang đăng bài cho tổ chức ${orgId}`);
      
      const result = await linkedinService.publishPost(testArticle, orgId);
      console.log('Kết quả đăng bài:', result);
    }
  } catch (error) {
    console.error('Lỗi khi test LinkedIn:', error);
  }
}

testLinkedIn(); 