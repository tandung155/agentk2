const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath });
else dotenv.config();

const { getChatModel, invokeWithSystemUser } = require('../config/llmFactory');
const imageProvider = require('../config/imageProvider');

/**
 * Service tạo nội dung bài viết – dùng LLM từ llmFactory (Gemini/OpenAI) và imageProvider.
 */
class ContentGeneratorService {
  constructor() {
    // Giữ OpenAI client chỉ cho legacy nếu cần; ưu tiên llmFactory + imageProvider
    this._llm = null;
  }

  _getLlm() {
    if (!this._llm) this._llm = getChatModel();
    return this._llm;
  }

  /**
   * Tạo nội dung bài viết từ dữ liệu đã thu thập
   * @param {Array} scrapedData - Dữ liệu đã thu thập từ các nguồn
   * @param {Object} topic - Chủ đề của bài viết
   * @param {Boolean} isUserGenerated - Có phải nội dung được tạo từ lệnh /posts không
   * @returns {Promise<Object>} - Nội dung bài viết đã tạo
   */
  async generateArticle(scrapedData, topic, isUserGenerated = false) {
    try {
      // Nếu là prompt từ Google Sheets đã được tối ưu, dùng LLM từ factory
      if (scrapedData[0] && scrapedData[0].sourceUrl === 'google-sheet-prompt') {
        const optimizedPrompt = scrapedData[0].content;
        const systemPrompt = 'Bạn là chuyên gia viết nội dung cho mạng xã hội. Trước khi tạo bài, hãy tìm kiếm trên web các số liệu mới nhất và trích dẫn nguồn chính xác. Tuân thủ chặt chẽ các yêu cầu trong prompt và trả về JSON hợp lệ.';
        const llm = this._getLlm();
        const content = await invokeWithSystemUser(llm, systemPrompt, optimizedPrompt);
        try {
          return JSON.parse(content);
        } catch (jsonError) {
          console.error('Không thể parse JSON từ optimized prompt:', jsonError);
          throw jsonError;
        }
      }
      // Chuẩn bị context từ dữ liệu đã thu thập
      const context = scrapedData.map(data => `
        Nguồn: ${data.sourceName} (${data.sourceUrl})
        Nội dung: ${data.content}
      `).join('\n\n');

      // Tạo prompt cho OpenAI dựa vào nguồn dữ liệu
      let prompt;
      
      if (isUserGenerated || (scrapedData[0] && scrapedData[0].sourceUrl === 'telegram-input')) {
        // Prompt cho nội dung từ người dùng nhập trực tiếp
        prompt = `
          Viết một bài đăng LinkedIn chuyên nghiệp dựa trên brief/yêu cầu sau đây:
          
          BRIEF NGƯỜI DÙNG:
          ${scrapedData[0].content}
          
          Yêu cầu:
          1. Bài viết phải có tiêu đề hấp dẫn, thu hút sự chú ý và tạo ấn tượng mạnh
          2. Nội dung phải chuyên nghiệp, súc tích, phù hợp với LinkedIn, giàu giá trị thông tin
          3. Độ dài khoảng 300-500 từ, đủ ngắn gọn để giữ sự chú ý của người đọc
          4. Trình bày đẹp mắt với:
            - Đoạn văn ngắn gọn, dễ đọc (2-3 câu mỗi đoạn)
            - Sử dụng bullet points khi liệt kê
            - Thêm emojis phù hợp để tạo điểm nhấn (không quá lạm dụng)
            - Tạo spacing hợp lý giữa các đoạn
          5. Thêm 3-5 hashtag phù hợp và trending ở cuối bài viết
          6. Bài viết phải được viết bằng tiếng Anh chuẩn US, giọng điệu chuyên nghiệp nhưng thân thiện
          7. Kết thúc với một câu hỏi hoặc call-to-action để tạo tương tác
        `;
      } else if (scrapedData[0] && scrapedData[0].sourceUrl && scrapedData[0].sourceUrl.startsWith('http')) {
        // Prompt cho nội dung từ URL
        prompt = `
          Viết một bài đăng LinkedIn chuyên nghiệp dựa trên nội dung được trích xuất từ URL:
          
          TIÊU ĐỀ TRANG WEB: ${topic.name}
          URL: ${scrapedData[0].sourceUrl}
          
          NỘI DUNG TRÍCH XUẤT:
          ${context}
          
          Yêu cầu:
          1. Bài viết phải có tiêu đề hấp dẫn, thu hút sự chú ý và tạo ấn tượng mạnh
          2. Nội dung phải chuyên nghiệp, súc tích, phù hợp với LinkedIn, giàu giá trị thông tin
          3. Độ dài khoảng 300-500 từ, đủ ngắn gọn để giữ sự chú ý của người đọc
          4. Trình bày đẹp mắt với:
            - Đoạn văn ngắn gọn, dễ đọc (2-3 câu mỗi đoạn)
            - Sử dụng bullet points khi liệt kê
            - Thêm emojis phù hợp để tạo điểm nhấn (không quá lạm dụng)
            - Tạo spacing hợp lý giữa các đoạn
          5. Thêm 3-5 hashtag phù hợp và trending ở cuối bài viết
          6. Bài viết phải được viết bằng tiếng Anh chuẩn US, giọng điệu chuyên nghiệp nhưng thân thiện
          7. Kết thúc với một câu hỏi hoặc call-to-action để tạo tương tác
          8. KHÔNG tạo ra thông tin không có trong nội dung trích xuất. Trung thành với nội dung gốc.
        `;
      } else {
        // Prompt gốc cho nội dung từ các nguồn thông thường
        prompt = `
          Viết một bài đăng LinkedIn chuyên nghiệp dựa trên thông tin sau:
          
          CHỦ ĐỀ: ${topic.name}
          MÔ TẢ CHỦ ĐỀ: ${topic.description || 'Không có mô tả'}
          TỪ KHÓA: ${topic.keywords.join(', ')}
          
          THÔNG TIN TỪ CÁC NGUỒN:
          ${context}
          
          Yêu cầu:
          1. Bài viết phải có tiêu đề hấp dẫn, thu hút sự chú ý và tạo ấn tượng mạnh
          2. Nội dung phải chuyên nghiệp, súc tích, phù hợp với LinkedIn, giàu giá trị thông tin
          3. Độ dài khoảng 300-500 từ, đủ ngắn gọn để giữ sự chú ý của người đọc
          4. Tập trung vào các từ khóa đã cung cấp và nêu bật giá trị của chủ đề
          5. Trình bày đẹp mắt với:
            - Đoạn văn ngắn gọn, dễ đọc (2-3 câu mỗi đoạn)
            - Sử dụng bullet points khi liệt kê
            - Thêm emojis phù hợp để tạo điểm nhấn (không quá lạm dụng)
            - Tạo spacing hợp lý giữa các đoạn
          6. Thêm 3-5 hashtag phù hợp và trending ở cuối bài viết
          7. Bài viết phải được viết bằng tiếng Anh chuẩn US, giọng điệu chuyên nghiệp nhưng thân thiện
          8. Kết thúc với một câu hỏi hoặc call-to-action để tạo tương tác
        `;
      }
      
      // Thêm yêu cầu về định dạng JSON vào cuối prompt
      prompt += `
        
        QUAN TRỌNG: Phản hồi phải là một JSON object hợp lệ có định dạng sau và không có ký tự đặc biệt hoặc xuống dòng trong các trường:
        
        {
          "title": "Title of the post",
          "content": "Content of the post",
          "summary": "Summary of the post",
          "imagePrompt": "Mô tả chi tiết để tạo hình ảnh phù hợp với bài viết. Mô tả phải có yếu tố chính và bố cục rõ ràng và theo định dạng chuẩn của Linkedin sử dụng trong các bài viết."
        }
        
        Đảm bảo JSON trả về không có lỗi định dạng và escape các ký tự đặc biệt như dấu ngoặc kép trong chuỗi. 
      `;

      const systemPrompt = 'Bạn là chuyên gia viết nội dung cho LinkedIn. Trước khi tạo bài, hãy tìm kiếm trên web các số liệu mới nhất và trích dẫn nguồn đáng tin cậy. Viết bài chuyên nghiệp, dễ đọc, dễ hiểu và trả về JSON hợp lệ.';
      const llm = this._getLlm();
      const content = await invokeWithSystemUser(llm, systemPrompt, prompt);

      try {
        const result = JSON.parse(content);
        return result;
      } catch (jsonError) {
        console.log('Không thể parse JSON từ LLM, tạo cấu trúc kết quả tự động');
        return {
          title: `Bài viết về ${topic.name}`,
          content,
          summary: content.substring(0, 100) + '...',
          imagePrompt: `Hình ảnh đẹp về ${topic.name}`
        };
      }
    } catch (error) {
      console.error('Lỗi khi tạo nội dung bài viết:', error);
      throw error;
    }
  }

  /**
   * Tạo hình ảnh – ủy quyền cho imageProvider (cấu hình IMAGE_PROVIDER).
   * @param {String} imagePrompt - Mô tả hình ảnh
   * @returns {Promise<String|Buffer>} - URL hoặc Buffer
   */
  async generateImage(imagePrompt) {
    console.log(`Tạo hình ảnh với prompt: ${imagePrompt}`);
    return imageProvider.generateImage(imagePrompt);
  }

  /**
   * Tạo nhiều hình ảnh cùng prompt (dùng cho luồng chỉnh sửa /editimage).
   * @param {String} imagePrompt - Mô tả hình ảnh
   * @param {Number} [count=1] - Số lượng ảnh
   * @returns {Promise<Array<String|Buffer>>}
   */
  async generateImages(imagePrompt, count = 1) {
    const urls = [];
    for (let i = 0; i < count; i++) {
      urls.push(await this.generateImage(imagePrompt));
    }
    return urls;
  }
}

module.exports = new ContentGeneratorService(); 