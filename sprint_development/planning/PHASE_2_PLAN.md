# Phase 2 – Supervisor LLM + Chat-first & DB Supabase

Phase 2 gồm **Sprint 02**: triển khai Supervisor LLM (Gemini 2.0 Pro), xử lý chat tự nhiên thay command, và chuyển lưu trữ sang Supabase (không dùng Google Sheet làm DB).

## Mục tiêu Phase

- User được phép chat câu bình thường → Supervisor phân tích intent, trao đổi thêm nếu cần, dispatch worker, trả kết quả trong Telegram.
- Toàn bộ dữ liệu (session, hội thoại, bài chờ duyệt, báo cáo đăng/từ chối) trên Supabase.

## Sprint thuộc Phase 2

| Sprint | Kế hoạch chi tiết | Trạng thái |
|--------|--------------------|------------|
| Sprint 02 | [SPRINT_02_DETAILED_PLAN.md](SPRINT_02_DETAILED_PLAN.md) | Planning |

## Thứ tự thực hiện

1. **Supabase local (Docker)**: Chạy Supabase trên máy local qua Docker Desktop (`supabase start`), cấu hình .env.local và document (Phase 0).
2. **Database**: Migration Supabase (conversations, messages, pending_posts, post_records).
2. **Backend**: Repository + ConversationService.
3. **Supervisor**: Gemini 2.0 Pro, schema output, prompt, SupervisorService.
4. **Router**: Map action → worker, tích hợp Telegram.
5. **Telegram**: Handler chat-first, permission, context reply_to.
6. **Bỏ Google Sheet**: Ghi báo cáo vào post_records.
7. **Test & docs**: Script test, E2E, README, Memory.

Chi tiết task, acceptance criteria và rủi ro xem trong [SPRINT_02_DETAILED_PLAN.md](SPRINT_02_DETAILED_PLAN.md).
