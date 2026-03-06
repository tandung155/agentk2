const express = require('express');
const LinkedInAuthRouter = require('./routes/LinkedinAuth');
require('dotenv').config({ path: '.env.local' });

const app = express();
const PORT = 3000;

// Sử dụng router LinkedIn Auth
app.use('/auth/linkedin', LinkedInAuthRouter);

// Route mặc định
app.get('/', (req, res) => {
  res.send(`
    <h1>LinkedIn Auth Test</h1>
    <p>Nhấn vào link để xác thực với LinkedIn:</p>
    <a href="/auth/linkedin/auth">Đăng nhập với LinkedIn</a>
  `);
});

// Khởi động server
app.listen(PORT, () => {
  console.log(`Server đang chạy tại http://localhost:${PORT}`);
}); 