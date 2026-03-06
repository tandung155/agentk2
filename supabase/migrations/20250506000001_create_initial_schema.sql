-- Tạo extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Tạo bảng users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  username TEXT NOT NULL UNIQUE,
  telegram_username TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'editor',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tạo bảng sources
CREATE TABLE IF NOT EXISTS sources (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  selectors JSONB,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_scraped TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tạo bảng topics
CREATE TABLE IF NOT EXISTS topics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  keywords TEXT[] DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tạo bảng published_posts
CREATE TABLE IF NOT EXISTS published_posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  linkedin_post_id TEXT,
  linkedin_post_url TEXT,
  topic_id UUID REFERENCES topics(id),
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by TEXT,
  telegram_message_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tạo bảng telegram_approvers
CREATE TABLE IF NOT EXISTS telegram_approvers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  telegram_username TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Tạo trigger để tự động cập nhật updated_at
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

-- Áp dụng trigger cho từng bảng
CREATE TRIGGER update_users_modtime
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE PROCEDURE update_modified_column();

CREATE TRIGGER update_sources_modtime
  BEFORE UPDATE ON sources
  FOR EACH ROW
  EXECUTE PROCEDURE update_modified_column();

CREATE TRIGGER update_topics_modtime
  BEFORE UPDATE ON topics
  FOR EACH ROW
  EXECUTE PROCEDURE update_modified_column();

CREATE TRIGGER update_published_posts_modtime
  BEFORE UPDATE ON published_posts
  FOR EACH ROW
  EXECUTE PROCEDURE update_modified_column();

CREATE TRIGGER update_telegram_approvers_modtime
  BEFORE UPDATE ON telegram_approvers
  FOR EACH ROW
  EXECUTE PROCEDURE update_modified_column();

-- RLS policies: đảm bảo chỉ người có quyền mới có thể truy cập dữ liệu

-- Enable RLS cho các bảng
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE published_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_approvers ENABLE ROW LEVEL SECURITY;

-- Policy cho users
CREATE POLICY users_select_policy ON users
  FOR SELECT USING (auth.role() = 'authenticated');

-- Policy cho sources
CREATE POLICY sources_select_policy ON sources
  FOR SELECT USING (auth.role() = 'authenticated');
  
CREATE POLICY sources_insert_policy ON sources
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
  
CREATE POLICY sources_update_policy ON sources
  FOR UPDATE USING (auth.role() = 'authenticated');

-- Policy cho topics
CREATE POLICY topics_select_policy ON topics
  FOR SELECT USING (auth.role() = 'authenticated');
  
CREATE POLICY topics_insert_policy ON topics
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
  
CREATE POLICY topics_update_policy ON topics
  FOR UPDATE USING (auth.role() = 'authenticated');

-- Policy cho published_posts
CREATE POLICY published_posts_select_policy ON published_posts
  FOR SELECT USING (auth.role() = 'authenticated');
  
CREATE POLICY published_posts_insert_policy ON published_posts
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- Policy cho telegram_approvers
CREATE POLICY telegram_approvers_select_policy ON telegram_approvers
  FOR SELECT USING (auth.role() = 'authenticated');
  
CREATE POLICY telegram_approvers_insert_policy ON telegram_approvers
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');
  
CREATE POLICY telegram_approvers_update_policy ON telegram_approvers
  FOR UPDATE USING (auth.role() = 'authenticated'); 