const express = require('express');
const router = express.Router();
const authRoutes = require('./authRoutes');
const articleRoutes = require('./articleRoutes');

// Route API
router.use('/auth', authRoutes);
router.use('/articles', articleRoutes);

// Route mặc định
router.get('/', (req, res) => {
  res.json({
    message: 'API tự động tạo và đăng bài viết lên LinkedIn',
    version: '1.0.0'
  });
});

// Route không tồn tại (middleware không path – bắt mọi request chưa match)
router.use((req, res) => {
  res.status(404).json({
    message: 'Không tìm thấy API'
  });
});

module.exports = router; 