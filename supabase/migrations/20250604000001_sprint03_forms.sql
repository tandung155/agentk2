-- Sprint 03: forms (registry), form_upload_hashes (kiểm tra trùng)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Bảng forms: template form đã đăng ký
CREATE TABLE IF NOT EXISTS forms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  placeholders JSONB NOT NULL DEFAULT '[]',
  created_by_telegram_user_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forms_created_at ON forms(created_at);

-- Bảng form_upload_hashes: chỉ lưu hash file user (kiểm tra trùng)
CREATE TABLE IF NOT EXISTS form_upload_hashes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  file_hash TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  conversation_id UUID
);

CREATE INDEX IF NOT EXISTS idx_form_upload_hashes_hash ON form_upload_hashes(file_hash);
CREATE INDEX IF NOT EXISTS idx_form_upload_hashes_processed_at ON form_upload_hashes(processed_at);

-- Trigger updated_at cho forms
CREATE OR REPLACE FUNCTION update_forms_modified()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_forms_modtime ON forms;
CREATE TRIGGER update_forms_modtime
  BEFORE UPDATE ON forms
  FOR EACH ROW EXECUTE PROCEDURE update_forms_modified();

-- RLS
ALTER TABLE forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_upload_hashes ENABLE ROW LEVEL SECURITY;

CREATE POLICY forms_all ON forms FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY form_upload_hashes_all ON form_upload_hashes FOR ALL USING (true) WITH CHECK (true);
