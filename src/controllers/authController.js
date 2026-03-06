const jwt = require('jsonwebtoken');
const { User } = require('../models');
require('dotenv').config();

/**
 * Controller xử lý xác thực người dùng
 */
class AuthController {
  /**
   * Đăng nhập
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async login(req, res) {
    try {
      const { email, password } = req.body;

      // Kiểm tra email
      const user = await User.findOne({ where: { email } });
      if (!user) {
        return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
      }

      // Kiểm tra trạng thái người dùng
      if (!user.isActive) {
        return res.status(401).json({ message: 'Tài khoản đã bị vô hiệu hóa' });
      }

      // Kiểm tra mật khẩu
      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' });
      }

      // Tạo token
      const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
      );

      res.status(200).json({
        message: 'Đăng nhập thành công',
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        }
      });
    } catch (error) {
      console.error('Lỗi khi đăng nhập:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi đăng nhập' });
    }
  }

  /**
   * Đăng ký người dùng mới
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async register(req, res) {
    try {
      const { username, email, password, role } = req.body;

      // Kiểm tra email đã tồn tại
      const existingUser = await User.findOne({ where: { email } });
      if (existingUser) {
        return res.status(400).json({ message: 'Email đã được sử dụng' });
      }

      // Tạo người dùng mới
      const user = await User.create({
        username,
        email,
        password,
        role: role || 'editor' // Mặc định là editor
      });

      res.status(201).json({
        message: 'Đăng ký thành công',
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role
        }
      });
    } catch (error) {
      console.error('Lỗi khi đăng ký:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi đăng ký' });
    }
  }

  /**
   * Lấy thông tin người dùng hiện tại
   * @param {Object} req - Request
   * @param {Object} res - Response
   */
  async getMe(req, res) {
    try {
      const user = await User.findByPk(req.user.id, {
        attributes: { exclude: ['password'] }
      });

      if (!user) {
        return res.status(404).json({ message: 'Không tìm thấy người dùng' });
      }

      res.status(200).json({ user });
    } catch (error) {
      console.error('Lỗi khi lấy thông tin người dùng:', error);
      res.status(500).json({ message: 'Đã xảy ra lỗi khi lấy thông tin người dùng' });
    }
  }
}

module.exports = new AuthController(); 