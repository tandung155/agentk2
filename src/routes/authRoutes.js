const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middlewares/auth');

// Đăng nhập
router.post('/login', authController.login);

// Đăng ký
router.post('/register', authController.register);

// Lấy thông tin người dùng hiện tại
router.get('/me', authenticate, authController.getMe);

module.exports = router; 