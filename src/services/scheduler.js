const schedule = require('node-schedule');
const { supabase } = require('../config/supabase');
const scraperService = require('./scraper');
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
 * Service để lập lịch tạo và đăng bài tự động
 */
class SchedulerService {
  constructor() {
    this.jobs = {};
  }

  /**
   * Khởi tạo tất cả các công việc lập lịch
   */
  initAllSchedules() {
    this.initDailySchedule();
  }

  /**
   * Khởi tạo công việc lập lịch hàng ngày
   */
  initDailySchedule() {
    // Lấy thời gian từ biến môi trường, mặc định là 10:00 AM
    const scheduleTime = process.env.SCHEDULE_TIME || '10:00';
    const [hour, minute] = scheduleTime.split(':').map(Number);

    console.log(`Lập lịch tạo bài viết hàng ngày vào lúc ${scheduleTime}`);

    // Lập lịch chạy hàng ngày vào thời gian đã cấu hình
    this.jobs.dailyArticle = schedule.scheduleJob({ hour, minute }, async () => {
      try {
        console.log(`Bắt đầu tạo bài viết tự động lúc ${new Date()}`);
        await this.generateAndSendPost();
      } catch (error) {
        console.error('Lỗi khi tạo bài viết tự động:', error);
      }
    });
  }

  /**
   * Tạo bài viết và gửi vào group Telegram (từ Supabase topics/sources)
   */
  async generateAndSendPost() {
    try {
      // 1. Lấy chủ đề ngẫu nhiên từ Supabase
      const { data: randomTopic, error: topicError } = await supabase
        .from('topics')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (topicError || !randomTopic) {
        console.log('Không tìm thấy chủ đề nào.');
        return;
      }

      // 2. Lấy danh sách nguồn thông tin đang hoạt động từ Supabase
      const { data: activeSources, error: sourcesError } = await supabase
        .from('sources')
        .select('*')
        .eq('is_active', true)
        .limit(5);

      if (sourcesError || !activeSources || activeSources.length === 0) {
        console.log('Không tìm thấy nguồn thông tin nào.');
        return;
      }

      // 3. Thu thập dữ liệu từ các nguồn
      const sourceIds = activeSources.map(source => source.id);
      const scrapedData = await scraperService.scrapeMultipleSources(sourceIds, randomTopic.keywords);

      // 4. Gửi dữ liệu đã thu thập và chủ đề cho Telegram service để tạo và gửi bài viết
      const telegramService = require('./telegramService');
      await telegramService.createAndSendPost(scrapedData, randomTopic);
      
      // 5. Cập nhật thời gian cuối cùng quét cho các nguồn
      for (const source of activeSources) {
        await supabase
          .from('sources')
          .update({ last_scraped: new Date().toISOString() })
          .eq('id', source.id);
      }
      
      console.log(`Đã tạo và gửi bài viết mới dựa trên chủ đề "${randomTopic.name}" để duyệt.`);
    } catch (error) {
      console.error('Lỗi khi tạo và gửi bài viết:', error);
      throw error;
    }
  }

  /**
   * Dừng tất cả các công việc đã lập lịch
   */
  stopAllJobs() {
    Object.values(this.jobs).forEach(job => job.cancel());
    console.log('Đã dừng tất cả các công việc đã lập lịch.');
    const telegramService = require('./telegramService');
    telegramService.stopBot();
  }
}

module.exports = new SchedulerService(); 