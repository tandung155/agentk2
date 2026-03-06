require('dotenv').config({ path: '.env.local' }); // Đọc từ .env.local
const scraperService = require('../services/scraper');
const telegramService = require('../services/telegramService');
const linkedinService = require('../services/linkedinService');
const { supabase } = require('../config/supabase');

async function testProcess() {
  try {
    console.log('Bắt đầu test quy trình...');
    
    // Kiểm tra và yêu cầu xác thực LinkedIn nếu cần
    await checkLinkedInAuth();
    
    // 1. Lấy topic từ Supabase
    console.log('Đang lấy topic...');
    let { data: topic, error: topicError } = await supabase
      .from('topics')
      .select('*')
      .eq('is_active', true)
      .limit(1)
      .single();
    
    if (topicError || !topic) {
      console.log('Không tìm thấy topic, tạo topic mẫu.');
      const mockTopic = {
        id: 'mock-topic-id',
        name: 'What is Supply Chain? ',
        description: 'Supply Chain? What is Supply Chain?',
        keywords: ['supply chain', 'supply chain management', 'supply chain strategy'],
        is_active: true
      };
      topic = mockTopic;
    }
    
    console.log(`Đã lấy topic: ${topic.name}`);
    
    // 2. Lấy sources từ Supabase
    console.log('Đang lấy sources...');
    let { data: sources, error: sourcesError } = await supabase
      .from('sources')
      .select('*')
      .eq('is_active', true)
      .limit(2);
    
    // Kiểm tra và dùng mock sources nếu cần
    let isMockSources = false;
    if (sourcesError || !sources || sources.length === 0) {
      console.log('Không tìm thấy sources, tạo sources mẫu.');
      const mockSources = [
        {
          id: 'mock-source-id-1',
          name: 'Tech News',
          url: 'https://example.com/tech'
        },
        {
          id: 'mock-source-id-2',
          name: 'Marketing Blog',
          url: 'https://example.com/marketing'
        }
      ];
      sources = mockSources;
      isMockSources = true;
    }
    console.log(`Đã lấy ${sources.length} sources`);
    
    // 3. Lấy dữ liệu thu thập
    let scrapedData;
    if (isMockSources) {
      // Dữ liệu mẫu cho các nguồn mock
      scrapedData = sources.map(source => ({
        sourceId: source.id,
        sourceName: source.name,
        sourceUrl: source.url,
        timestamp: new Date().toISOString(),
        content: `Dữ liệu mẫu từ ${source.name} về chủ đề ${topic.name}. Đây là nội dung giả lập cho việc testing.`
      }));
    } else {
      console.log('Đang thu thập dữ liệu...');
      try {
        const sourceIds = sources.map(s => s.id);
        scrapedData = await scraperService.scrapeMultipleSources(sourceIds, topic.keywords);
        console.log('Đã thu thập dữ liệu');
      } catch (error) {
        console.log('Lỗi khi thu thập dữ liệu. Sử dụng dữ liệu mẫu.');
        scrapedData = sources.map(source => ({
          sourceId: source.id,
          sourceName: source.name,
          sourceUrl: source.url,
          timestamp: new Date().toISOString(),
          content: `Dữ liệu mẫu từ ${source.name} về chủ đề ${topic.name}. Đây là nội dung giả lập cho việc testing.`
        }));
      }
    }
    console.log('Đã có dữ liệu để tạo bài viết');
    
    // 4. Tạo và gửi bài viết qua Telegram
    console.log('Đang tạo và gửi bài viết qua Telegram...');
    try {
      console.log('Lưu ý: Quá trình tạo bài sẽ bao gồm việc tạo hình ảnh bằng AI');
      await telegramService.createAndSendPost(scrapedData, topic);
      console.log('Đã gửi bài viết qua Telegram');
      
      console.log('Test hoàn tất! Kiểm tra Telegram group của bạn để xem bài viết.');
      console.log('Khi bạn duyệt bài bằng lệnh /approve, hệ thống sẽ tự động tải hình ảnh lên LinkedIn.');
      console.log('Quá trình này có thể mất vài giây, vui lòng kiên nhẫn chờ đợi.');
    } catch (error) {
      console.error('Lỗi khi gửi bài viết qua Telegram:', error.message);
      // Nếu lỗi liên quan đến LinkedIn, ghi log chi tiết
      if (error.message && error.message.includes('LinkedIn')) {
        console.log('Lưu ý: Quá trình cơ bản đã hoàn tất, nhưng có lỗi khi đăng bài lên LinkedIn.');
        console.log('Kiểm tra Telegram group để duyệt bài và thử lại.');
      }
    }
  } catch (error) {
    console.error('Lỗi khi test quy trình:', error);
  }
}

// Kiểm tra và yêu cầu xác thực LinkedIn nếu cần
async function checkLinkedInAuth() {
  // Nếu đang sử dụng mock service, bỏ qua kiểm tra token
  if (process.env.NODE_ENV !== 'production') {
    console.log('Chế độ development: Bỏ qua kiểm tra token LinkedIn');
    return true;
  }
  
  const linkedinService = require('../services/linkedinService');
  const isValid = await linkedinService.isTokenValid().catch(() => false);
  
  if (!isValid) {
    console.log('LinkedIn token không hợp lệ hoặc chưa xác thực.');
    console.log('Vui lòng truy cập đường dẫn sau để xác thực:');
    console.log(`http://localhost:3000/api/linkedin/auth`);
    process.exit(1);
  }
  
  console.log('LinkedIn token hợp lệ, tiếp tục quá trình...');
}

testProcess(); 