const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const os = require('os');
const fetch = require('node-fetch');
require('dotenv').config({ path: '.env.local' });

/**
 * Service để tương tác với LinkedIn API
 */
class LinkedinService {
  constructor() {
    this.baseUrl = 'https://api.linkedin.com/v2';
    this.accessToken = process.env.LINKEDIN_ACCESS_TOKEN || null;
    this.refreshToken = process.env.LINKEDIN_REFRESH_TOKEN || null;
  }

  /**
   * Cập nhật access token
   * @param {String} token - Access token mới
   */
  setAccessToken(token) {
    this.accessToken = token;
    console.log('Đã cập nhật LinkedIn access token');
  }

  /**
   * Lấy thông tin về tổ chức
   * @returns {Promise<Object>} - Thông tin tổ chức
   */
  async getOrganizationInfo() {
    try {
      if (!this.accessToken) {
        throw new Error('Chưa xác thực với LinkedIn');
      }

      const response = await axios.get(`${this.baseUrl}/organizationalEntityAcls?q=roleAssignee`, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
          'LinkedIn-Version': '202404'
        }
      });

      return response.data;
    } catch (error) {
      console.error('Lỗi khi lấy thông tin tổ chức từ LinkedIn:', error);
      throw error;
    }
  }

  /**
   * Đăng bài viết lên LinkedIn
   * @param {Object} article - Bài viết cần đăng
   * @param {String} organizationId - ID của tổ chức
   * @returns {Promise<Object>} - Kết quả đăng bài
   */
  async publishPost(article, organizationId) {
    try {
      if (!this.accessToken) {
        throw new Error('Chưa xác thực với LinkedIn');
      }

      console.log(`Đăng bài "${article.title}" lên LinkedIn cho tổ chức ${organizationId}`);

      // Cấu trúc dữ liệu Posts API mới theo tài liệu LinkedIn
      const postData = {
        author: `urn:li:organization:${organizationId}`,
        lifecycleState: "PUBLISHED",
        specificContent: {
          "com.linkedin.ugc.ShareContent": {
            shareCommentary: {
              text: article.content
            },
            shareMediaCategory: "NONE"
          }
        },
        visibility: {
          "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
        }
      };
      
      // Nếu có hình ảnh (đơn hoặc nhiều), xử lý upload và đính kèm
      const imageUrls = Array.isArray(article.imageUrls)
        ? article.imageUrls
        : article.imageUrl
          ? [article.imageUrl]
          : [];
      if (imageUrls.length > 0) {
        try {
          console.log('Đang xử lý hình ảnh cho bài đăng...');
          const assetIds = [];
          for (const url of imageUrls) {
            const assetId = await this.uploadImage(url, organizationId);
            if (assetId) assetIds.push(assetId);
          }
          if (assetIds.length > 0) {
            console.log('Đã tải lên hình ảnh thành công, assetIds:', assetIds);
            postData.specificContent["com.linkedin.ugc.ShareContent"].shareMediaCategory = "IMAGE";
            postData.specificContent["com.linkedin.ugc.ShareContent"].media = assetIds.map(id => ({
              status: "READY",
              description: { text: article.title },
              media: id,
              title: { text: article.title }
            }));
          } else {
            console.warn('Không thể tải hình ảnh, đăng bài không có hình ảnh');
          }
        } catch (imageError) {
          console.warn('Không thể xử lý hình ảnh, đăng bài không có hình ảnh:', imageError.message);
        }
      }
      
      // Gọi API LinkedIn để đăng bài
      const response = await axios.post(
        `${this.baseUrl}/ugcPosts`,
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
   * Tải hình ảnh lên LinkedIn Assets API
   * @param {String} imageUrl - URL hình ảnh cần tải lên
   * @param {String} organizationId - ID của tổ chức
   * @returns {Promise<String>} - ID của asset trên LinkedIn
   */
  async uploadImage(imageUrl, organizationId) {
    let imagePath = null;
    try {
      if (!this.accessToken) {
        throw new Error('Chưa xác thực với LinkedIn');
      }
      
      console.log(`Bắt đầu tải hình ảnh từ ${imageUrl} lên LinkedIn`);
      
      // Chuẩn bị buffer hình ảnh: nếu imageUrl là Buffer, dùng trực tiếp, ngược lại tải từ URL
      let imageBuffer;
      if (Buffer.isBuffer(imageUrl)) {
        console.log('Sử dụng buffer hình ảnh đã có');
        imageBuffer = imageUrl;
      } else {
        // 1. Tải hình ảnh từ URL gốc bằng axios
        console.log('1. Đang tải hình ảnh từ URL...');
        const imageResponse = await axios({
          method: 'get',
          url: imageUrl,
          responseType: 'arraybuffer',
          timeout: 30000 // 30 giây timeout
        }).catch(error => {
          console.error('Lỗi khi tải hình ảnh từ URL:', error.message);
          if (error.response) {
            console.error('Mã lỗi:', error.response.status);
            console.error('Headers:', JSON.stringify(error.response.headers));
          }
          throw error;
        });
        
        console.log('Đã tải hình ảnh từ URL thành công, kích thước:', imageResponse.data.length, 'bytes');
        imageBuffer = Buffer.from(imageResponse.data);
      }
      
      // Tạo thư mục tạm để lưu hình ảnh
      const tmpDir = path.join(os.tmpdir(), 'linkedin_images');
      if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
      }
      
      // Tạo tên file ngẫu nhiên
      const imageFileName = `${uuidv4()}.jpg`;
      imagePath = path.join(tmpDir, imageFileName);
      
      // Xử lý hình ảnh với sharp để đảm bảo đúng định dạng
      await sharp(imageBuffer)
        .jpeg({ quality: 90 })
        .toFile(imagePath)
        .catch(error => {
          console.error('Lỗi khi xử lý hình ảnh:', error.message);
          throw error;
        });
      
      // Kiểm tra file đã được tạo và có kích thước > 0
      const fileStats = fs.statSync(imagePath);
      console.log(`Đã lưu hình ảnh tạm thời tại: ${imagePath}, kích thước: ${fileStats.size} bytes`);
      
      if (fileStats.size === 0) {
        throw new Error('File hình ảnh rỗng sau khi xử lý');
      }
      
      // 2. Đăng ký quá trình tải lên với LinkedIn API
      console.log('2. Đăng ký upload với LinkedIn API...');
      const registerUploadResponse = await axios.post(
        `${this.baseUrl}/assets?action=registerUpload`,
        {
          registerUploadRequest: {
            recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
            owner: `urn:li:organization:${organizationId}`,
            serviceRelationships: [
              {
                relationshipType: "OWNER",
                identifier: "urn:li:userGeneratedContent"
              }
            ]
          }
        },
        {
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
            'X-Restli-Protocol-Version': '2.0.0',
            'LinkedIn-Version': '202404'
          }
        }
      ).catch(error => {
        console.error('Lỗi khi đăng ký upload:', error.message);
        if (error.response) {
          console.error('Mã lỗi:', error.response.status);
          console.error('Dữ liệu lỗi:', error.response.data);
        }
        throw error;
      });
      
      // Lấy thông tin upload từ response
      const uploadData = registerUploadResponse.data.value;
      if (!uploadData || !uploadData.uploadMechanism || !uploadData.uploadMechanism["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]) {
        console.error('Dữ liệu phản hồi không đúng định dạng:', JSON.stringify(registerUploadResponse.data));
        throw new Error('Không nhận được thông tin upload hợp lệ từ LinkedIn API');
      }
      
      const uploadUrl = uploadData.uploadMechanism["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"].uploadUrl;
      const assetId = uploadData.asset;
      
      console.log(`Đã đăng ký upload thành công, nhận được uploadUrl và assetId: ${assetId}`);
      
      // 3. Tải hình ảnh lên URL đã được cung cấp
      console.log('3. Đang tải hình ảnh lên LinkedIn...');
      
      // Đọc file hình ảnh
      const fileData = fs.readFileSync(imagePath);
      console.log('Kích thước file để upload:', fileData.length, 'bytes');
      
      // Sử dụng axios thay vì fetch để tải lên hình ảnh
      const uploadResponse = await axios({
        method: 'put',
        url: uploadUrl,
        data: fileData,
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/octet-stream'
        },
        maxContentLength: Infinity,
        maxBodyLength: Infinity
      });
      
      console.log('Đã tải hình ảnh lên thành công!');
      console.log('Mã phản hồi:', uploadResponse.status);
      
      // 4. Trả về asset ID để sử dụng trong bài đăng
      return assetId;
    } catch (error) {
      console.error('Lỗi khi tải hình ảnh lên LinkedIn:', error);
      return null; // Trả về null để publishPost có thể tiếp tục mà không có hình ảnh
    } finally {
      // Xóa file tạm sau khi tải lên (ngay cả khi có lỗi)
      if (imagePath && fs.existsSync(imagePath)) {
        try {
          fs.unlinkSync(imagePath);
          console.log(`Đã xóa file tạm: ${imagePath}`);
        } catch (cleanupError) {
          console.warn(`Không thể xóa file tạm: ${cleanupError.message}`);
        }
      }
    }
  }

  /**
   * Xác thực với LinkedIn bằng OAuth
   * @param {String} code - Authorization code từ OAuth
   * @returns {Promise<String>} - Access token
   */
  async authenticate(code) {
    try {
      console.log(`Xác thực với LinkedIn bằng code: ${code}`);

      // Trao đổi authorization code để lấy access token
      const tokenResponse = await axios.post('https://www.linkedin.com/oauth/v2/accessToken', null, {
        params: {
          grant_type: 'authorization_code',
          code: code,
          redirect_uri: process.env.LINKEDIN_REDIRECT_URI,
          client_id: process.env.LINKEDIN_CLIENT_ID,
          client_secret: process.env.LINKEDIN_CLIENT_SECRET
        },
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      });
      
      // Lấy access token từ response
      const { access_token, expires_in, refresh_token, refresh_token_expires_in } = tokenResponse.data;
      this.setAccessToken(access_token);
      
      // Lưu thời hạn token để biết khi nào cần làm mới
      const expireTime = new Date();
      expireTime.setSeconds(expireTime.getSeconds() + expires_in);
      console.log(`Token sẽ hết hạn vào: ${expireTime.toLocaleString()}`);
      
      // Lưu thông tin refresh token nếu có
      if (refresh_token) {
        console.log('Đã nhận refresh token');
        // Có thể lưu refresh token vào biến instance hoặc cơ sở dữ liệu
        this.refreshToken = refresh_token;
        
        if (refresh_token_expires_in) {
          const refreshExpireTime = new Date();
          refreshExpireTime.setSeconds(refreshExpireTime.getSeconds() + refresh_token_expires_in);
          console.log(`Refresh token sẽ hết hạn vào: ${refreshExpireTime.toLocaleString()}`);
        }
      }
      
      return access_token;
    } catch (error) {
      console.error('Lỗi khi xác thực với LinkedIn:', error);
      throw error;
    }
  }

  /**
   * Tạo URL xác thực OAuth cho LinkedIn
   * @returns {String} - URL xác thực
   */
  getAuthorizationUrl() {
    const scopes = 'r_organization_social,w_organization_social,r_organization_admin,rw_organization_admin';
    const state = Math.random().toString(36).substring(2);
    
    return `https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=${process.env.LINKEDIN_CLIENT_ID}&redirect_uri=${encodeURIComponent(process.env.LINKEDIN_REDIRECT_URI)}&state=${state}&scope=${encodeURIComponent(scopes)}`;
  }

  /**
   * Kiểm tra token có hợp lệ không
   * @returns {Promise<boolean>} - Token có hợp lệ không
   */
  async isTokenValid() {
    try {
      if (!this.accessToken) {
        console.log('Không có access token');
        return false;
      }
      
      // Sử dụng URL tuyệt đối thay vì baseUrl
      const url = 'https://api.linkedin.com/v2/organizationalEntityAcls?q=roleAssignee';
      
      console.log('Đang kiểm tra token với URL:', url);
      
      // Sử dụng API organizationalEntityAcls để kiểm tra token tổ chức
      // Sử dụng cách gọi giống hệt như trong testLinkedin.js đã hoạt động
      const response = await axios.get(url, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0',
          'LinkedIn-Version': '202404'
        }
      });
      
      console.log('Phản hồi API:', response.status);
      return response.status === 200;
    } catch (error) {
      console.error('Token không hợp lệ hoặc hết hạn:', error.message);
      if (error.response) {
        console.error('Chi tiết lỗi:', {
          status: error.response.status,
          data: error.response.data
        });
      }
      return false;
    }
  }

  /**
   * Làm mới access token sử dụng refresh token (nếu được hỗ trợ)
   * @returns {Promise<String>} - Access token mới
   */
  async refreshAccessToken() {
    try {
      if (!this.refreshToken) {
        throw new Error('Không có refresh token');
      }

      console.log('Đang làm mới access token...');

      // Gọi API để làm mới token
      const tokenResponse = await axios.post('https://www.linkedin.com/oauth/v2/accessToken', null, {
        params: {
          grant_type: 'refresh_token',
          refresh_token: this.refreshToken,
          client_id: process.env.LINKEDIN_CLIENT_ID,
          client_secret: process.env.LINKEDIN_CLIENT_SECRET
        },
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      });
      
      // Lấy access token mới từ response
      const { access_token, expires_in, refresh_token, refresh_token_expires_in } = tokenResponse.data;
      this.setAccessToken(access_token);
      
      // Cập nhật thời hạn token
      const expireTime = new Date();
      expireTime.setSeconds(expireTime.getSeconds() + expires_in);
      console.log(`Token mới sẽ hết hạn vào: ${expireTime.toLocaleString()}`);
      
      // Cập nhật refresh token nếu có
      if (refresh_token) {
        this.refreshToken = refresh_token;
        
        if (refresh_token_expires_in) {
          const refreshExpireTime = new Date();
          refreshExpireTime.setSeconds(refreshExpireTime.getSeconds() + refresh_token_expires_in);
          console.log(`Refresh token mới sẽ hết hạn vào: ${refreshExpireTime.toLocaleString()}`);
        }
      }
      
      return access_token;
    } catch (error) {
      console.error('Lỗi khi làm mới access token LinkedIn:', error);
      throw error;
    }
  }
}

module.exports = new LinkedinService(); 