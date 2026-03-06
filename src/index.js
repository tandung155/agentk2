const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { testConnection } = require('./config/supabase');
const routes = require('./routes');
const schedulerService = require('./services/scheduler');
const telegramService = require('./services/telegramService');
// Ưu tiên .env.local; trong Docker dùng .env hoặc env từ compose
const path = require('path');
const fs = require('fs');
if (fs.existsSync(path.resolve(process.cwd(), '.env.local'))) {
  require('dotenv').config({ path: '.env.local' });
} else {
  require('dotenv').config();
}

// Khởi tạo Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet()); // Bảo mật
app.use(cors()); // CORS
app.use(morgan('dev')); // Logging
app.use(express.json()); // Parse JSON
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded

// Routes
app.use('/api', routes);

// Khởi động server
const startServer = async () => {
  try {
    // Kiểm tra kết nối Supabase
    const connected = await testConnection();
    
    if (!connected) {
      throw new Error('Không thể kết nối đến Supabase');
    }
    
    console.log('Đã kết nối đến Supabase thành công');

    // Khởi động server
    app.listen(PORT, () => {
      console.log(`Server đang chạy tại http://localhost:${PORT}`);
      
      // Khởi tạo lịch trình tự động chỉ ở chế độ production
      if (process.env.NODE_ENV === 'production') {
        schedulerService.initAllSchedules();
        console.log('Đã khởi tạo tất cả lịch trình tự động');
      } else {
        console.log('Đang chạy ở chế độ development, không khởi tạo lịch trình tự động');
        // Vẫn khởi động Telegram bot ở chế độ development để có thể test
        console.log('Telegram Bot đã sẵn sàng để test');
      }
    });
  } catch (error) {
    console.error('Không thể khởi động server:', error);
    process.exit(1);
  }
};

// Xử lý lỗi không được xử lý
process.on('unhandledRejection', (error) => {
  console.error('Lỗi không được xử lý:', error);
  process.exit(1);
});

// Xử lý tín hiệu kết thúc
process.once('SIGINT', () => {
  schedulerService.stopAllJobs();
  process.exit(0);
});

process.once('SIGTERM', () => {
  schedulerService.stopAllJobs();
  process.exit(0);
});

// Khởi động server
startServer(); 