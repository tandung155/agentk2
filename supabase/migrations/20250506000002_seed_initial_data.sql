-- Thêm một số người dùng
INSERT INTO users (username, telegram_username, role)
VALUES
  ('admin', 'admin_telegram', 'admin'),
  ('editor', 'editor_telegram', 'editor')
ON CONFLICT (username) DO NOTHING;

-- Thêm một số telegram approvers
INSERT INTO telegram_approvers (telegram_username)
VALUES
  ('admin_telegram'),
  ('approver1_telegram')
ON CONFLICT (telegram_username) DO NOTHING;

-- Thêm một số nguồn
INSERT INTO sources (name, url, selectors, is_active)
VALUES
  ('Tech News', 'https://example.com/tech', '{"title": ".article-title", "content": ".article-content"}', TRUE),
  ('Marketing Blog', 'https://example.com/marketing', '{"title": ".post-title", "content": ".post-content"}', TRUE)
ON CONFLICT DO NOTHING;

-- Thêm một số chủ đề
INSERT INTO topics (name, description, keywords, is_active)
VALUES
  ('Công nghệ AI', 'Các tiến bộ mới nhất trong lĩnh vực AI', ARRAY['artificial intelligence', 'machine learning', 'deep learning', 'neural networks', 'AI'], TRUE),
  ('Digital Marketing', 'Chiến lược marketing hiệu quả trong thời đại số', ARRAY['digital marketing', 'content marketing', 'social media', 'SEO', 'SEM'], TRUE)
ON CONFLICT (name) DO NOTHING; 