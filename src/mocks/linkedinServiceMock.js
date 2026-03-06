const axios = require('axios');

/**
 * Mock service cho LinkedIn API (dùng cho testing)
 */
class LinkedinServiceMock {
  constructor() {
    this.baseUrl = 'https://api.linkedin.com/rest';
    this.accessToken = process.env.LINKEDIN_ACCESS_TOKEN || 'MOCK_TOKEN_FOR_TEST';
    console.log('Đã khởi tạo LinkedIn Mock Service');
  }

  /**
   * Lấy thông tin về tổ chức (mock)
   */
  async getOrganizationInfo() {
    console.log('[MOCK] Lấy thông tin tổ chức từ LinkedIn');
    
    // Trả về dữ liệu giả lập
    return {
      elements: [
        {
          organization: 'urn:li:organization:mock-org-id',
          role: 'ADMINISTRATOR'
        }
      ]
    };
  }

  /**
   * Đăng bài viết lên LinkedIn (mock)
   */
  async publishPost(article, organizationId) {
    try {
      if (!this.accessToken) {
        throw new Error('Chưa xác thực với LinkedIn');
      }

      console.log(`Đăng bài "${article.title}" lên LinkedIn cho tổ chức ${organizationId}`);

      // Cấu trúc dữ liệu Posts API mới
      const postData = {
        author: `urn:li:organization:${organizationId}`,
        commentary: article.content,
        visibility: "PUBLIC",
        distribution: {
          feedDistribution: "MAIN_FEED",
          targetEntities: [],
          thirdPartyDistributionChannels: []
        },
        lifecycleState: "PUBLISHED",
        isReshareDisabledByAuthor: false
      };
      
      // Nếu có hình ảnh
      if (article.imageUrl) {
        postData.content = {
          media: {
            id: article.imageUrl,
            title: article.title
          }
        };
      }
      
      // Gọi API LinkedIn để đăng bài
      const response = await axios.post(
        `${this.baseUrl}/posts`,
        postData,
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
            'X-Restli-Protocol-Version': '2.0.0',
            'LinkedIn-Version': '202404'
          }
        }
      );
      
      // Xử lý response - ID bài viết sẽ được trả về trong header x-restli-id
      const postId = response.headers['x-restli-id'] || 'urn:li:share:unknown';
      
      const result = {
        id: postId,
        url: `https://www.linkedin.com/feed/update/${postId}`,
        timestamp: new Date()
      };

      return result;
    } catch (error) {
      console.error('Lỗi khi đăng bài lên LinkedIn:', error);
      throw error;
    }
  }

  /**
   * Xác thực với LinkedIn (mock)
   */
  async authenticate(code) {
    console.log(`[MOCK] Xác thực với LinkedIn bằng code: ${code}`);
    
    // Trả về access token giả lập
    return this.accessToken;
  }

  /**
   * Cập nhật access token (mock)
   */
  setAccessToken(token) {
    console.log(`[MOCK] Cập nhật access token: ${token}`);
    this.accessToken = token;
  }
}

module.exports = new LinkedinServiceMock(); 