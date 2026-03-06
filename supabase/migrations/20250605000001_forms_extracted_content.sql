-- Thêm cột lưu nội dung trích xuất từ form (Vision OCR) để đối chiếu
ALTER TABLE forms ADD COLUMN IF NOT EXISTS extracted_content TEXT;

COMMENT ON COLUMN forms.extracted_content IS 'Nội dung text đã trích từ form bằng Vision OCR, dùng đối chiếu/kiểm tra.';
