const { OpenAI } = require('openai');
require('dotenv').config();

class PromptOptimizer {
  constructor() {
    this.openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  async optimizeContentPrompt(sheetData, defaultConfig) {
    // Chuẩn bị dữ liệu đầu vào cho GPT
    const promptInput = {
      topic: sheetData.topic || 'N/A',
      contentPrompt: sheetData.contentPrompt || '',
      userStyle: sheetData.style || '',
      defaultStyle: defaultConfig.content.style[sheetData.channel || 'linkedin'],
      channel: sheetData.channel || 'linkedin',
      language: sheetData.language || defaultConfig.content.language,
      wordCount: defaultConfig.content.wordCount[sheetData.channel || 'linkedin'],
      structure: defaultConfig.content.structure[sheetData.channel || 'linkedin'],
      quality: defaultConfig.content.quality
    };
    
    // Tạo system prompt cho GPT
    const systemPrompt = `Bạn là chuyên gia tạo prompt. Nhiệm vụ của bạn là tuân thủ các nguyên tắc chung sau và ưu tiên tuyệt đối các thiết lập do người dùng cung cấp (ngôn ngữ, độ dài, phong cách, cấu trúc). Nếu người dùng không cung cấp, hãy sử dụng cấu hình mặc định.`;
    
    // Tạo user prompt cho GPT
    const userPrompt = `
    Hãy tạo prompt tối ưu để tạo nội dung ${promptInput.channel.toUpperCase()} dựa trên thông tin sau:
    
    THÔNG TIN TỪ NGƯỜI DÙNG:
    - Chủ đề: ${promptInput.topic}
    - Yêu cầu nội dung: ${promptInput.contentPrompt}
    - Phong cách yêu cầu: ${promptInput.userStyle}
    
    CẤU HÌNH MẶC ĐỊNH:
    - Kênh: ${promptInput.channel}
    - Ngôn ngữ: ${promptInput.language}
    - Độ dài: ${promptInput.wordCount}
    - Phong cách mặc định: ${promptInput.defaultStyle}
    - Cấu trúc: ${promptInput.structure}
    - Tiêu chuẩn chất lượng: ${promptInput.quality}
    
    Tạo một prompt hoàn chỉnh, chi tiết nhưng ngắn gọn, dễ hiểu để tạo nội dung. Prompt phải bao gồm cả format phản hồi JSON với các trường: title, content, summary, imagePrompt.
    `;
    
    // Gọi OpenAI API
    const response = await this.openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.7,
    });
    
    return response.choices[0].message.content;
  }
  
  async optimizeImagePrompt(sheetData, defaultConfig, generatedContent = {}) {
    // Trích xuất mô tả hình ảnh từ generatedContent nếu có
    const generatedImagePrompt = generatedContent.imagePrompt || '';
    
    // Trích xuất tiêu đề, nội dung và tóm tắt từ generatedContent nếu có
    const contentTitle = generatedContent.title || '';
    const contentBody = generatedContent.content || '';
    const contentSummary = generatedContent.summary || '';
    
    // Chuẩn bị dữ liệu đầu vào cho GPT
    const promptInput = {
      topic: sheetData.topic || 'N/A',
      imageStyle: sheetData.imageStyle || '',
      generatedImagePrompt: generatedImagePrompt,
      channel: sheetData.channel || 'linkedin',
      imageCount: sheetData.imageCount || defaultConfig.image.count,
      defaultStyle: defaultConfig.image.style,
      size: defaultConfig.image.size[sheetData.channel || 'linkedin'],
      quality: defaultConfig.image.quality,
      colors: defaultConfig.image.brandColors,
      contentTitle: contentTitle,
      contentBody: contentBody,
      contentSummary: contentSummary
    };
    
    // Tạo system prompt cho GPT
    const systemPrompt = `Bạn là chuyên gia tạo prompt hình ảnh. Nhiệm vụ của bạn là tuân thủ các nguyên tắc chung và ưu tiên tuyệt đối các thiết lập do người dùng cung cấp (số lượng hình ảnh, kích thước, phong cách). Nếu người dùng không cung cấp, hãy sử dụng cấu hình mặc định.`;
    
    // Tạo user prompt cho GPT
    const userPrompt = `
    Hãy tạo prompt tối ưu để tạo hình ảnh cho ${promptInput.channel.toUpperCase()} dựa trên thông tin sau:
    
    THÔNG TIN CHÍNH:
    - Chủ đề: ${promptInput.topic}
    - Phong cách hình ảnh yêu cầu: ${promptInput.imageStyle}
    - Số lượng hình ảnh: ${promptInput.imageCount}
    
    THÔNG TIN BÀI VIẾT:
    - Tiêu đề: ${promptInput.contentTitle}
    - Tóm tắt: ${promptInput.contentSummary}
    - Mô tả hình ảnh từ nội dung: ${promptInput.generatedImagePrompt}
    
    CẤU HÌNH MẶC ĐỊNH:
    - Kênh: ${promptInput.channel}
    - Kích thước: ${promptInput.size}
    - Phong cách mặc định: ${promptInput.defaultStyle}
    - Chất lượng: ${promptInput.quality}
    - Màu sắc thương hiệu: ${promptInput.colors}
    
    HƯỚNG DẪN TẠO PROMPT:
    1. Tạo một prompt hoàn chỉnh, chi tiết và sáng tạo để tạo hình ảnh đẹp và phù hợp
    2. Phân tích chủ đề và nội dung bài viết để xác định các yếu tố chính nên xuất hiện trong hình ảnh
    3. Kết hợp phong cách yêu cầu với phong cách mặc định một cách hài hòa
    4. Đảm bảo hình ảnh phản ánh đúng thông điệp và tinh thần của bài viết
    5. Sử dụng ngôn ngữ hướng dẫn chi tiết để mô tả hình ảnh mong muốn (bố cục, đối tượng, hành động, màu sắc, v.v.)
    `;
    
    // Gọi OpenAI API
    const response = await this.openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.7,
    });
    
    return response.choices[0].message.content;
  }
}

module.exports = new PromptOptimizer();
