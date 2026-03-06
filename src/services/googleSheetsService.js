const { GoogleSpreadsheet } = require('google-spreadsheet');
const { GoogleAuth } = require('google-auth-library');
// Sử dụng dotenv một cách rõ ràng để đọc cả .env và .env.local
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

/**
 * Service để tương tác với Google Sheets API
 */
class GoogleSheetsService {
  constructor() {
    // ID của Google Sheet từ .env hoặc .env.local
    this.sheetId = process.env.GOOGLE_SHEET_ID;
    
    // Thông tin xác thực từ .env hoặc .env.local
    this.clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    this.privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n');
    
    // Tên của worksheet chứa bài viết đã xuất bản (có thể đổi theo nhu cầu)
    this.publishedPostsSheetTitle = 'Published Posts';
    
    // Document và sheet instance
    this.doc = null;
    this.sheet = null;
  }

  /**
   * Khởi tạo kết nối với Google Sheets
   * @returns {Promise<boolean>}
   */
  async init() {
    try {
      console.log('Đang kết nối với Google Sheets...');
      
      if (!this.sheetId || !this.clientEmail || !this.privateKey) {
        throw new Error('Thiếu thông tin cấu hình Google Sheets trong file .env');
      }

      // Khởi tạo document với ID
      this.doc = new GoogleSpreadsheet(this.sheetId);

      // Sử dụng cách xác thực truyền thống
      await this.doc.useServiceAccountAuth({
        client_email: this.clientEmail,
        private_key: this.privateKey
      });
      
      // Tải thông tin document
      await this.doc.loadInfo();
      console.log(`Đã kết nối với Google Sheets: ${this.doc.title}`);
      
      // Kiểm tra và tạo sheet nếu chưa có
      let sheet = this.doc.sheetsByTitle[this.publishedPostsSheetTitle];
      
      if (!sheet) {
        console.log(`Tạo sheet mới: ${this.publishedPostsSheetTitle}`);
        sheet = await this.doc.addSheet({ 
          title: this.publishedPostsSheetTitle,
          headerValues: [
            'PromptID',
            'Date',
            'Topic',
            'ContentPrompt',
            'Style',
            'Channel',
            'Language',
            'ImageCount',
            'ImageStyle',
            'Status',
            'Username Approve',
            'Link',
            'RejectReason'
          ]
        });
      } else {
        // Cập nhật header của sheet nếu cần
        await this.updateSheetHeaders(sheet);
      }
      
      this.sheet = sheet;
      return true;
    } catch (error) {
      console.error('Lỗi khi khởi tạo kết nối với Google Sheets:', error);
      return false;
    }
  }

  /**
   * Lưu bài đăng đã xuất bản vào Google Sheets
   * @param {Object} postData - Dữ liệu bài đăng
   * @returns {Promise<Object>} - Kết quả lưu
   */
  async savePublishedPost(postData) {
    try {
      if (!this.sheet) {
        const initSuccess = await this.init();
        if (!initSuccess) {
          throw new Error('Không thể kết nối với Google Sheets');
        }
      }
      
      // Xác định channel, mặc định là LinkedIn
      const channel = postData.channel || 'LinkedIn';
      
      // Tạo chuỗi link có xuống dòng trong một cột
      let combinedLinks = '';
      
      // Nếu là bài từ chối, hiển thị lý do từ chối
      if (channel === 'Rejected' && postData.reject_reason) {
        combinedLinks = `Từ chối: ${postData.reject_reason}`;
      } else {
        // Xử lý link như bình thường
        if (postData.linkedin_post_url) {
          combinedLinks += `LinkedIn: ${postData.linkedin_post_url}`;
        }
        if (postData.facebook_post_url) {
          if (combinedLinks) {
            combinedLinks += '\nFacebook: ' + postData.facebook_post_url;
          } else {
            combinedLinks += 'Facebook: ' + postData.facebook_post_url;
          }
        }
      }
      
      // Chuẩn bị dữ liệu để lưu
      const rowData = {
        'Date': new Date().toISOString().split('T')[0], // Chỉ lấy phần ngày YYYY-MM-DD
        'Channel': channel,
        'Title': postData.title || '',
        'Username Approve': postData.approved_by || '',
        'Link': combinedLinks
      };
      
      // Thêm dữ liệu vào sheet
      const addedRow = await this.sheet.addRow(rowData);
      console.log('Đã lưu bài đăng vào Google Sheets:', rowData);
      
      return {
        success: true,
        id: new Date().getTime().toString(),
        data: rowData
      };
    } catch (error) {
      console.error('Lỗi khi lưu bài đăng vào Google Sheets:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Lấy danh sách bài đăng đã xuất bản từ Google Sheets
   * @param {Number} limit - Số lượng bài đăng cần lấy (mặc định: 100)
   * @returns {Promise<Array>} - Danh sách bài đăng
   */
  async getPublishedPosts(limit = 100) {
    try {
      if (!this.sheet) {
        const initSuccess = await this.init();
        if (!initSuccess) {
          throw new Error('Không thể kết nối với Google Sheets');
        }
      }
      
      // Lấy dữ liệu từ sheet
      const rows = await this.sheet.getRows({ limit });
      
      // Chuyển đổi dữ liệu thành mảng đối tượng
      const posts = rows.map(row => ({
        date: row.Date || '',
        channel: row.Channel || '',
        title: row.Title || '',
        approvedBy: row['Username Approve'] || '',
        link: row.Link || ''
      }));
      
      return posts;
    } catch (error) {
      console.error('Lỗi khi lấy danh sách bài đăng từ Google Sheets:', error);
      return [];
    }
  }

  // Thêm phương thức để cập nhật header của sheet nếu cần
  async updateSheetHeaders(sheet) {
    // Đảm bảo sheet có header row, nếu chưa có thì thiết lập hoàn toàn
    const requiredHeaders = [
      'PromptID',
      'Date',
      'Topic',
      'ContentPrompt',
      'Style',
      'Channel',
      'Language',
      'ImageCount',
      'ImageStyle',
      'Status',
      'Username Approve',
      'Link',
      'RejectReason'
    ];
    try {
      await sheet.loadHeaderRow();
    } catch (err) {
      // Chưa có header, thiết lập mới
      console.log('Sheet chưa có header, thiết lập header mới cho Published Posts');
      await sheet.setHeaderRow(requiredHeaders);
      return;
    }
    try {
      const currentHeaders = sheet.headerValues;
      const missing = requiredHeaders.filter(h => !currentHeaders.includes(h));
      if (missing.length > 0) {
        console.log(`Cần bổ sung các cột: ${missing.join(', ')}`);
        await sheet.setHeaderRow([...currentHeaders, ...missing]);
        console.log('Đã cập nhật header sheet Published Posts');
      }
    } catch (error) {
      console.error('Lỗi khi cập nhật header của sheet Published Posts:', error);
    }
  }

  // Lấy prompt chưa xử lý tiếp theo từ Published Posts
  async getNextUnprocessedPrompt() {
    if (!this.sheet) {
      const initSuccess = await this.init();
      if (!initSuccess) {
        throw new Error('Không thể kết nối với Google Sheets');
      }
    }
    await this.sheet.loadHeaderRow();
    const rows = await this.sheet.getRows();
    const nextRow = rows.find(row => !row.PromptID && (row.Status || '').toLowerCase() !== 'rejected');
    if (!nextRow) {
      return null;
    }
    return {
      _rowIndex: nextRow._rowIndex,
      topic: nextRow.Topic || '',
      contentPrompt: nextRow.ContentPrompt || '',
      style: nextRow.Style || '',
      channel: nextRow.Channel || '',
      language: nextRow.Language || '',
      imageCount: nextRow.ImageCount || '',
      imageStyle: nextRow.ImageStyle || ''
    };
  }

  // Gán PromptID cho dòng đã được lấy để xử lý
  async assignPromptId(rowIndex, promptId) {
    if (!this.sheet) {
      const initSuccess = await this.init();
      if (!initSuccess) {
        throw new Error('Không thể kết nối với Google Sheets');
      }
    }
    const rows = await this.sheet.getRows();
    const row = rows.find(r => r._rowIndex === rowIndex);
    if (!row) {
      throw new Error(`Không tìm thấy dòng với rowIndex: ${rowIndex}`);
    }
    row.PromptID = promptId;
    row.Status = 'pending';
    await row.save();
  }

  // Cập nhật kết quả (published hoặc rejected) theo PromptID
  async updateResultByPromptId(promptId, { linkedin_post_url, facebook_post_url, reject_reason }) {
    if (!this.sheet) {
      const initSuccess = await this.init();
      if (!initSuccess) {
        throw new Error('Không thể kết nối với Google Sheets');
      }
    }
    const rows = await this.sheet.getRows();
    const row = rows.find(r => r.PromptID === promptId);
    if (!row) {
      throw new Error(`Không tìm thấy prompt với PromptID: ${promptId}`);
    }
    row.Status = reject_reason ? 'rejected' : 'processed';
    let combinedLinks = '';
    if (reject_reason) {
      combinedLinks = `Từ chối: ${reject_reason}`;
    } else {
      if (linkedin_post_url) {
        combinedLinks += `LinkedIn: ${linkedin_post_url}`;
      }
      if (facebook_post_url) {
        // Chuyển link numeric thành universal App Link duy nhất (posts path)
        let fbLink = facebook_post_url;
        const match = facebook_post_url.match(/facebook\.com\/(\d+)_(\d+)/);
        if (match) {
          const [, pageId, postId] = match;
          fbLink = `https://www.facebook.com/${pageId}/posts/${postId}`;
        }
        combinedLinks += (combinedLinks ? '\n' : '') + `Facebook: ${fbLink}`;
      }
    }
    row.Link = combinedLinks;
    await row.save();
  }
}

module.exports = new GoogleSheetsService(); 