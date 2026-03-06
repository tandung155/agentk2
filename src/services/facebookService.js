const axios = require('axios');
const fs = require('fs');
const path = require('path');
const os = require('os');
const fetch = require('node-fetch');
const FormData = require('form-data');
const sharp = require('sharp');

/**
 * Service để tương tác với Facebook Graph API
 */
class FacebookService {
  constructor() {
    this.apiUrl = 'https://graph.facebook.com/v19.0';
    this.accessToken = process.env.FACEBOOK_ACCESS_TOKEN;
    this.pageId = process.env.FACEBOOK_PAGE_ID;

    // Khởi tạo axios instance
    this.axiosInstance = axios.create({
      baseURL: this.apiUrl
    });
  }

  /**
   * Đăng bài viết lên Facebook Page
   * @param {Object} postData - Dữ liệu bài viết
   * @returns {Promise<Object>} - Kết quả đăng bài
   */
  async publishPost(postData) {
    try {
      console.log('Bắt đầu đăng bài viết lên Facebook Page...');
      
      // Chuẩn bị nội dung bài viết
      const message = `${postData.title}\n\n${postData.content}`;
      let postId = null;
      
      // Kiểm tra quyền của token
      console.log('Kiểm tra quyền của token Page...');
      try {
        const debugTokenUrl = `${this.apiUrl}/debug_token`;
        const params = new URLSearchParams();
        params.append('input_token', this.accessToken);
        params.append('access_token', this.accessToken);
        
        const debugResponse = await fetch(`${debugTokenUrl}?${params.toString()}`);
        const debugResult = await debugResponse.json();
        console.log('Token debug info:', JSON.stringify(debugResult, null, 2));
      } catch (debugError) {
        console.warn('Không thể debug token:', debugError.message);
      }
      
      // Đối với bài đăng có hình ảnh (đơn hoặc nhiều), upload và đính kèm
      const imageUrls = Array.isArray(postData.imageUrls)
        ? postData.imageUrls
        : postData.imageUrl
          ? [postData.imageUrl]
          : [];
      if (imageUrls.length > 0) {
        console.log('Đang tải hình ảnh và đính kèm vào bài viết...');
        try {
          const media = [];
          for (const url of imageUrls) {
            const photoId = await this.uploadImage(url);
            console.log('Đã upload ảnh, photoId:', photoId);
            media.push({ media_fbid: photoId });
          }

          // Tạo bài viết kèm ảnh đã upload
          const params = new URLSearchParams();
          params.append('message', message);
          params.append('attached_media', JSON.stringify(media));
          params.append('access_token', this.accessToken);

          const feedUrl = `${this.apiUrl}/${this.pageId}/feed`;
          const response = await fetch(feedUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
          });

          const result = await response.json();
          if (result.error) {
            console.error('Lỗi khi đăng bài với ảnh:', result.error);
            throw new Error(`Lỗi khi đăng bài: ${JSON.stringify(result.error)}`);
          }
          postId = result.id;
          console.log('Đã đăng bài viết kèm ảnh thành công, ID:', postId);
          const { data: { permalink_url } } = await this.axiosInstance.get(`/${postId}`, {
            params: { fields: 'permalink_url', access_token: this.accessToken }
          });
          return {
            success: true,
            postId: postId,
            url: permalink_url,
            message: 'Đã đăng bài viết lên Facebook Page thành công'
          };
        } catch (error) {
          console.error('Lỗi khi upload và đăng bài kèm ảnh:', error.message);
        }
      }
      
      // Nếu có postId (đã đăng thành công), trả về ngay
      if (postId) {
        const { data: { permalink_url } } = await this.axiosInstance.get(`/${postId}`, {
          params: { fields: 'permalink_url', access_token: this.accessToken }
        });
        return {
          success: true,
          postId: postId,
          url: permalink_url,
          message: 'Đã đăng bài viết lên Facebook Page thành công'
        };
      }

      // Thử đăng bài text nếu không có ảnh hoặc upload thất bại
      console.log('Đang đăng bài viết text lên Facebook Page...');
      
      // Sử dụng API Graph mới nhất
      const params = new URLSearchParams();
      params.append('message', message);
      params.append('access_token', this.accessToken);
      
      // Thử định dạng đặc biệt cho bài đăng
      const feedUrl = `${this.apiUrl}/${this.pageId}/feed`;
      console.log('Feed URL:', feedUrl);
      
      // Sử dụng fetch API thay vì axios
      const response = await fetch(feedUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: params
      });
      
      const result = await response.json();
      
      if (result.error) {
        // Hiển thị thông tin lỗi chi tiết
        console.error('Lỗi API response:', result);
        throw new Error(`Lỗi khi đăng bài: ${JSON.stringify(result.error)}`);
      }
      
      // Lấy thông tin bài viết đã đăng
      postId = result.id;
      console.log('Đã đăng bài viết text thành công, ID:', postId);
      
      // Trả về kết quả
      const { data: { permalink_url } } = await this.axiosInstance.get(`/${postId}`, {
        params: { fields: 'permalink_url', access_token: this.accessToken }
      });
      return {
        success: true,
        postId: postId,
        url: permalink_url,
        message: 'Đã đăng bài viết lên Facebook Page thành công'
      };
    } catch (error) {
      console.error('Lỗi khi đăng bài viết lên Facebook:', error.message);
      throw error;
    }
  }

  /**
   * Tải hình ảnh lên Facebook
   * @param {String} imageUrl - URL hình ảnh
   * @returns {Promise<String>} - ID hình ảnh đã tải lên
   */
  async uploadImage(imageUrl) {
    try {
      console.log('Bắt đầu tải hình ảnh lên Facebook:', imageUrl);
      
      // Chuẩn bị buffer hình ảnh: nếu imageUrl là Buffer, dùng trực tiếp, ngược lại fetch từ URL
      let imageBuffer;
      if (Buffer.isBuffer(imageUrl)) {
        imageBuffer = imageUrl;
      } else {
        const imageResponse = await fetch(imageUrl);
        imageBuffer = await imageResponse.buffer();
      }
      
      // Tối ưu hình ảnh
      console.log('Đang tối ưu hình ảnh...');
      const optimizedImage = await sharp(imageBuffer)
        .resize({
          width: 1200,
          height: 630,
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: 80 })
        .toBuffer();
      
      // Tạo tên file tạm thời
      const tempDir = os.tmpdir();
      const tempFileName = `facebook_image_${Date.now()}.jpg`;
      const tempFilePath = path.join(tempDir, tempFileName);
      
      // Lưu vào file tạm thời
      fs.writeFileSync(tempFilePath, optimizedImage);
      console.log('Đã lưu hình ảnh tạm thời tại:', tempFilePath);
      
      // Tạo FormData để tải lên
      const formData = new FormData();
      formData.append('source', fs.createReadStream(tempFilePath));
      formData.append('access_token', this.accessToken);
      formData.append('published', 'false'); // Sử dụng 'false' dưới dạng chuỗi thay vì boolean
      
      // Tải hình ảnh lên Facebook với API endpoint chính xác
      console.log('Đang tải hình ảnh lên Facebook...');
      
      // Sử dụng endpoint đăng hình ảnh với tham số chính xác
      const uploadUrl = `${this.apiUrl}/${this.pageId}/photos`;
      console.log('Upload URL:', uploadUrl);
      
      const uploadResponse = await fetch(uploadUrl, {
        method: 'POST',
        body: formData
      });
      
      const result = await uploadResponse.json();
      
      // Xóa file tạm thời
      fs.unlinkSync(tempFilePath);
      console.log('Đã xóa file tạm thời:', tempFilePath);
      
      if (result.error) {
        console.error('Response error:', result);
        throw new Error(`Lỗi khi tải hình ảnh: ${JSON.stringify(result.error)}`);
      }
      
      console.log('Đã tải hình ảnh lên Facebook thành công, ID:', result.id);
      return result.id;
    } catch (error) {
      console.error('Lỗi khi tải hình ảnh lên Facebook:', error.message);
      throw error;
    }
  }

  /**
   * Lấy thông tin của Facebook Page
   * @returns {Promise<Object>} - Thông tin của Page
   */
  async getPageInfo() {
    try {
      const response = await this.axiosInstance.get(
        `/${this.pageId}`,
        {
          params: {
            fields: 'name,category,fan_count',
            access_token: this.accessToken
          }
        }
      );
      
      return response.data;
    } catch (error) {
      console.error('Lỗi khi lấy thông tin Facebook Page:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Lấy permalink_url của bài đăng Facebook
   * @param {String} postId - ID của bài đăng
   * @returns {Promise<String>} - URL vĩnh viễn đến bài đăng
   */
  async getPermalink(postId) {
    const response = await this.axiosInstance.get(`/${postId}`, {
      params: { fields: 'permalink_url', access_token: this.accessToken }
    });
    return response.data.permalink_url;
  }
}

module.exports = new FacebookService(); 