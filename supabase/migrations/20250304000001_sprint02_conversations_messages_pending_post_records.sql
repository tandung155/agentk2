-- Sprint 02: telegram_conversations, telegram_messages, pending_posts, post_records
-- Thay in-memory pendingPosts và báo cáo Google Sheet bằng Supabase.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- T1.1: Bảng telegram_conversations (1 conversation per user/chat)
CREATE TABLE IF NOT EXISTS telegram_conversations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  telegram_user_id BIGINT NOT NULL,
  telegram_chat_id BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  last_intent TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(telegram_user_id, telegram_chat_id)
);

-- T1.2: Bảng telegram_messages (lịch sử tin nhắn cho Supervisor context)
CREATE TABLE IF NOT EXISTS telegram_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL REFERENCES telegram_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content TEXT NOT NULL,
  telegram_message_id BIGINT,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- T1.3: Bảng pending_posts (thay in-memory pendingPosts)
CREATE TABLE IF NOT EXISTS pending_posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID REFERENCES telegram_conversations(id) ON DELETE SET NULL,
  telegram_user_id BIGINT NOT NULL,
  telegram_chat_id BIGINT NOT NULL,
  telegram_message_id BIGINT,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  summary TEXT,
  image_urls JSONB DEFAULT '[]',
  image_prompt TEXT,
  source_data JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'awaiting_approval' CHECK (status IN ('awaiting_approval', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- T1.4: Bảng post_records (thay "Published Posts" Google Sheet — mỗi quyết định đăng/từ chối một dòng)
CREATE TABLE IF NOT EXISTS post_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  pending_post_id UUID REFERENCES pending_posts(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('LinkedIn', 'Facebook', 'Rejected')),
  approved_by TEXT,
  linkedin_post_url TEXT,
  facebook_post_url TEXT,
  reject_reason TEXT,
  telegram_message_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigger updated_at cho telegram_conversations và pending_posts
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_telegram_conversations_modtime
  BEFORE UPDATE ON telegram_conversations
  FOR EACH ROW EXECUTE PROCEDURE update_modified_column();

CREATE TRIGGER update_pending_posts_modtime
  BEFORE UPDATE ON pending_posts
  FOR EACH ROW EXECUTE PROCEDURE update_modified_column();

-- T1.6: Indexes
CREATE INDEX IF NOT EXISTS idx_telegram_messages_conversation_id ON telegram_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_telegram_conversations_telegram_user_id ON telegram_conversations(telegram_user_id);
CREATE INDEX IF NOT EXISTS idx_pending_posts_telegram_user_id ON pending_posts(telegram_user_id);
CREATE INDEX IF NOT EXISTS idx_pending_posts_chat_message ON pending_posts(telegram_chat_id, telegram_message_id);
CREATE INDEX IF NOT EXISTS idx_post_records_created_at ON post_records(created_at);

-- RLS: backend dùng service_role nên bypass RLS; bật RLS cho anon/authenticated nếu dùng dashboard sau
ALTER TABLE telegram_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE pending_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_records ENABLE ROW LEVEL SECURITY;

-- Policy: cho phép service_role full access (mặc định); authenticated có thể đọc nếu cần
CREATE POLICY telegram_conversations_select_policy ON telegram_conversations FOR SELECT USING (true);
CREATE POLICY telegram_conversations_all_policy ON telegram_conversations FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY telegram_messages_select_policy ON telegram_messages FOR SELECT USING (true);
CREATE POLICY telegram_messages_all_policy ON telegram_messages FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY pending_posts_select_policy ON pending_posts FOR SELECT USING (true);
CREATE POLICY pending_posts_all_policy ON pending_posts FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY post_records_select_policy ON post_records FOR SELECT USING (true);
CREATE POLICY post_records_all_policy ON post_records FOR ALL USING (true) WITH CHECK (true);
