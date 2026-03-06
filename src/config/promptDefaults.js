/**
 * Cấu hình mặc định cho tạo nội dung và hình ảnh
 */
const promptDefaults = {
  // Cấu hình mặc định cho nội dung
  content: {
    // Ngôn ngữ mặc định
    language: 'English (US)',
    
    // Độ dài bài viết mặc định
    wordCount: {
      linkedin: '300-500 words',
      facebook: '200-400 words', 
      twitter: '100-280 characters',
      instagram: '150-300 words'
    },
    
    // Văn phong mặc định
    style: {
      linkedin: 'professional, informative, engaging',
      facebook: 'conversational, friendly, engaging',
      twitter: 'concise, punchy, direct',
      instagram: 'visual, trendy, engaging'
    },
    
    // Cấu trúc mặc định
    structure: {
      linkedin: `
        1. Tiêu đề hấp dẫn
        2. Đoạn mở đầu súc tích giới thiệu chủ đề
        3. Nội dung chính với đoạn ngắn gọn (2-3 câu mỗi đoạn)
        4. Sử dụng bullet points cho phần liệt kê
        5. Kết luận với call-to-action
        6. 3-5 hashtag phù hợp
      `,
      facebook: `
        1. Mở đầu thân thiện và thu hút
        2. Nội dung ngắn gọn với nhiều emoji
        3. Sử dụng spacing phù hợp để dễ đọc
        4. Kết thúc với câu hỏi hoặc call-to-action
        5. 2-3 hashtag phổ biến
      `,
      twitter: `
        1. Nội dung ngắn gọn và trực tiếp
        2. Sử dụng emoji phù hợp
        3. 1-2 hashtag trending
        4. Link hoặc call-to-action nếu cần
      `,
      instagram: `
        1. Mở đầu thu hút liên quan đến hình ảnh
        2. Nội dung ngắn gọn, dễ đọc
        3. Sử dụng nhiều emoji
        4. 5-10 hashtag phổ biến và phù hợp
        5. Call-to-action rõ ràng
      `
    },
    
    // Tiêu chuẩn chất lượng
    quality: `
      1. Không có lỗi chính tả và ngữ pháp
      2. Nội dung phải chính xác, có căn cứ
      3. Không chứa thông tin sai lệch hoặc gây hiểu lầm
      4. Phù hợp với thương hiệu và đối tượng mục tiêu
    `
  },
  
  // Cấu hình mặc định cho hình ảnh
  image: {
    // Số lượng hình mặc định
    count: 1,
    
    // Kích thước mặc định theo kênh
    size: {
      linkedin: '1024x1024',
      facebook: '1024x1024',
      twitter: '1024x1024',
      instagram: '1024x1024'
    },
    
    // Phong cách mặc định
    style: 'professional, high quality, modern, clean',
    
    // Yêu cầu chung về chất lượng
    quality: 'high resolution, professional lighting, clear focus, relevant to content',
    
    // Alt text mẫu
    altTextTemplate: '[Topic] related image showing [Brief description]',
    
    // Màu sắc thương hiệu (có thể cập nhật)
    brandColors: '#0077B5, #ffffff, #000000'
  }
};

module.exports = promptDefaults; 