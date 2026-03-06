const express = require('express');
const router = express.Router();
const articleController = require('../controllers/articleController');
const { authenticate, authorize } = require('../middlewares/auth');

// Lấy danh sách bài viết
router.get('/', authenticate, articleController.getArticles);

// Lấy chi tiết bài viết
router.get('/:id', authenticate, articleController.getArticle);

// Tạo bài viết mới
router.post('/', authenticate, articleController.createArticle);

// Cập nhật bài viết
router.put('/:id', authenticate, articleController.updateArticle);

// Xóa bài viết
router.delete('/:id', authenticate, authorize(['admin']), articleController.deleteArticle);

// Phê duyệt bài viết
router.post('/:id/approve', authenticate, authorize(['admin', 'approver']), articleController.approveArticle);

// Từ chối bài viết
router.post('/:id/reject', authenticate, authorize(['admin', 'approver']), articleController.rejectArticle);

// Đăng bài viết lên LinkedIn
router.post('/:id/publish', authenticate, authorize(['admin']), articleController.publishToLinkedin);

module.exports = router; 