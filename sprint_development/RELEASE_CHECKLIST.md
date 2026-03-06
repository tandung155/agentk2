# Release Checklist – Chất lượng trước release

Dùng trước khi đóng sprint hoặc release phiên bản.

## Code & tích hợp

- [ ] Toàn bộ task trong sprint detailed plan đã done hoặc documented (skip/cancel).
- [ ] Không còn TODO/FIXME quan trọng liên quan scope sprint.
- [ ] Build / chạy ứng dụng không lỗi (`npm run start:bot` hoặc tương đương).
- [ ] Luồng chính: sheet → graph → Telegram → approve → LinkedIn/Facebook chạy đúng.

## Cấu hình & môi trường

- [ ] `.env.example` (hoặc tài liệu) có đủ biến: LLM_PROVIDER, GEMINI_API_KEY, OPENAI_API_KEY (nếu dùng), IMAGE_PROVIDER (nếu có).
- [ ] README mô tả cách đổi model / provider.

## Tài liệu

- [ ] README.md (root) cập nhật tính năng / kiến trúc nếu có thay đổi.
- [ ] Release notes: tạo hoặc cập nhật `releases/SPRINT_X.Y_RELEASE_NOTES.md`.
- [ ] Sprint tracker: cập nhật trạng thái sprint khi đóng.

## Optional

- [ ] Script test graph / LLM factory chạy thành công.
- [ ] Phase retrospective hoặc audit (nếu có) đã điền vào `retrospectives/`.
