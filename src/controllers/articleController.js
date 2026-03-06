const { Article, Topic, User } = require('../models');
const contentGeneratorService = require('../services/contentGenerator');
const linkedinService = require('../services/linkedinService');

/**
 * Controller xử lý các thao tác với bài viết
 */
class ArticleController {
  /**
   * Lấy danh sách bài viết
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async getArticles(req, res) {
    try {
      const { status, page = 1, limit = 10 } = req.query;
      const offset = (page - 1) * limit;

      // Xây dựng điều kiện tìm kiếm
      const where = {};
      if (status) {
        where.status = status;
      }

      // Lấy danh sách bài viết
      const { count, rows: articles } = await Article.findAndCountAll({
        where,
        limit: parseInt(limit),
        offset: parseInt(offset),
        order: [['createdAt', 'DESC']],
        include: [
          {
            model: Topic,
            through: { attributes: [] }
          },
          {
            model: User,
            as: 'creator',
            attributes: ['id', 'username', 'email']
          },
          {
            model: User,
            as: 'approver',
            attributes: ['id', 'username', 'email']
          }
        ]
      });

      res.status(200).json({
        articles,
        totalPages: Math.ceil(count / limit),
        currentPage: parseInt(page),
        totalItems: count
      });
    } catch (error) {
      console.error('Lỗi khi lấy danh sách bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi lấy danh sách bài viết' });
    }
  }

  /**
   * Lấy chi tiết bài viết
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async getArticle(req, res) {
    try {
      const { id } = req.params;

      const article = await Article.findByPk(id, {
        include: [
          {
            model: Topic,
            through: { attributes: [] }
          },
          {
            model: User,
            as: 'creator',
            attributes: ['id', 'username', 'email']
          },
          {
            model: User,
            as: 'approver',
            attributes: ['id', 'username', 'email']
          }
        ]
      });

      if (!article) {
        return res.status(404).json({ message: 'Không tìm thấy bài viết' });
      }

      res.status(200).json({ article });
    } catch (error) {
      console.error('Lỗi khi lấy chi tiết bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi lấy chi tiết bài viết' });
    }
  }

  /**
   * Phê duyệt bài viết
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async approveArticle(req, res) {
    try {
      const { id } = req.params;
      const { userId } = req.body;

      const article = await Article.findByPk(id);
      if (!article) {
        return res.status(404).json({ message: 'Không tìm thấy bài viết' });
      }

      if (article.status !== 'pending_approval') {
        return res.status(400).json({ message: 'Bài viết không ở trạng thái chờ phê duyệt' });
      }

      // Cập nhật trạng thái bài viết
      await article.update({
        status: 'approved',
        approvedBy: userId
      });

      res.status(200).json({
        message: 'Phê duyệt bài viết thành công',
        article
      });
    } catch (error) {
      console.error('Lỗi khi phê duyệt bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi phê duyệt bài viết' });
    }
  }

  /**
   * Từ chối bài viết
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async rejectArticle(req, res) {
    try {
      const { id } = req.params;
      const { userId, rejectionReason } = req.body;

      const article = await Article.findByPk(id);
      if (!article) {
        return res.status(404).json({ message: 'Không tìm thấy bài viết' });
      }

      if (article.status !== 'pending_approval') {
        return res.status(400).json({ message: 'Bài viết không ở trạng thái chờ phê duyệt' });
      }

      // Cập nhật trạng thái bài viết
      await article.update({
        status: 'rejected',
        approvedBy: userId,
        rejectionReason
      });

      res.status(200).json({
        message: 'Từ chối bài viết thành công',
        article
      });
    } catch (error) {
      console.error('Lỗi khi từ chối bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi từ chối bài viết' });
    }
  }

  /**
   * Đăng bài viết lên LinkedIn
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async publishToLinkedin(req, res) {
    try {
      const { id } = req.params;
      const { organizationId } = req.body;

      const article = await Article.findByPk(id);
      if (!article) {
        return res.status(404).json({ message: 'Không tìm thấy bài viết' });
      }

      if (article.status !== 'approved') {
        return res.status(400).json({ message: 'Bài viết chưa được phê duyệt' });
      }

      // Đăng bài lên LinkedIn
      const publishResult = await linkedinService.publishPost(article, organizationId);

      // Cập nhật trạng thái bài viết
      await article.update({
        status: 'published',
        publishedAt: new Date(),
        linkedinPostId: publishResult.id,
        linkedinPostUrl: publishResult.url
      });

      res.status(200).json({
        message: 'Đăng bài lên LinkedIn thành công',
        article,
        publishResult
      });
    } catch (error) {
      console.error('Lỗi khi đăng bài lên LinkedIn:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi đăng bài lên LinkedIn' });
    }
  }

  /**
   * Tạo bài viết mới thủ công
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async createArticle(req, res) {
    try {
      const { title, content, summary, topicIds, userId } = req.body;

      // Tạo bài viết mới
      const article = await Article.create({
        title,
        content,
        summary,
        status: 'pending_approval',
        createdBy: userId
      });

      // Liên kết bài viết với các chủ đề
      if (topicIds && topicIds.length > 0) {
        await article.addTopics(topicIds);
      }

      res.status(201).json({
        message: 'Tạo bài viết thành công',
        article
      });
    } catch (error) {
      console.error('Lỗi khi tạo bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi tạo bài viết' });
    }
  }

  /**
   * Cập nhật bài viết
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async updateArticle(req, res) {
    try {
      const { id } = req.params;
      const { title, content, summary, topicIds } = req.body;

      const article = await Article.findByPk(id);
      if (!article) {
        return res.status(404).json({ message: 'Không tìm thấy bài viết' });
      }

      // Cập nhật thông tin bài viết
      await article.update({
        title,
        content,
        summary
      });

      // Cập nhật chủ đề nếu có
      if (topicIds && topicIds.length > 0) {
        await article.setTopics(topicIds);
      }

      res.status(200).json({
        message: 'Cập nhật bài viết thành công',
        article
      });
    } catch (error) {
      console.error('Lỗi khi cập nhật bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi cập nhật bài viết' });
    }
  }

  /**
   * Xóa bài viết
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async deleteArticle(req, res) {
    try {
      const { id } = req.params;

      const article = await Article.findByPk(id);
      if (!article) {
        return res.status(404).json({ message: 'Không tìm thấy bài viết' });
      }

      await article.destroy();

      res.status(200).json({
        message: 'Xóa bài viết thành công'
      });
    } catch (error) {
      console.error('Lỗi khi xóa bài viết:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi xóa bài viết' });
    }
  }
}

module.exports = new ArticleController(); 