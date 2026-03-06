# Chạy Supabase local (Docker) cho môi trường test

Tài liệu hướng dẫn chạy Supabase trên máy local bằng Docker Desktop để phát triển và test Sprint 02 (chat-first, conversations, pending_posts, post_records).

## Yêu cầu

- **Docker Desktop** đã cài và **đang chạy**.
- **Supabase CLI** (cài qua npm: `npm install -g supabase` hoặc theo [Supabase CLI](https://supabase.com/docs/guides/cli)).

## Các bước

### 1. Khởi động Supabase local

Trong thư mục gốc của project:

```bash
# Nếu chưa có thư mục supabase (đã có sẵn trong repo)
# supabase init

# Chạy toàn bộ stack Supabase qua Docker (PostgreSQL, Studio, Auth, PostgREST, ...)
supabase start
```

Đợi đến khi in ra thông báo thành công (API URL, Database, Authentication Keys, …).

### 2. Lấy URL và keys

Chạy:

```bash
supabase status
```

**Supabase CLI 2.75+** in ra **Publishable** và **Secret** (không còn "anon key" / "service_role key"). Map sang biến env như sau:

| Trong output `supabase status` | Biến trong `.env.local`        | Ví dụ giá trị                    |
|--------------------------------|--------------------------------|----------------------------------|
| **APIs → Project URL**         | `SUPABASE_URL`                 | `http://127.0.0.1:54321`         |
| **Authentication Keys → Publishable** | `SUPABASE_ANON_KEY`     | `sb_publishable_ACJ...` (copy nguyên) |
| **Authentication Keys → Secret**      | `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_N7UN...` (copy nguyên)     |

- **API URL**: lấy từ mục **APIs → Project URL** (vd `http://127.0.0.1:54321`).
- **Publishable** (dạng `sb_publishable_...`) → gán vào `SUPABASE_ANON_KEY`.
- **Secret** (dạng `sb_secret_...`) → gán vào `SUPABASE_SERVICE_ROLE_KEY`.

Client Supabase JS chấp nhận cả key mới (sb_publishable_ / sb_secret_) và JWT cũ (anon / service_role).

### 3. Cấu hình .env.local

Tạo hoặc cập nhật `.env.local`:

```env
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=<dán Publishable từ supabase status>
SUPABASE_SERVICE_ROLE_KEY=<dán Secret từ supabase status>
```

Các biến khác (Telegram, LLM, …) giữ nguyên. Ứng dụng sẽ đọc env từ `.env.local` (ưu tiên) và kết nối tới Supabase local.

### 3b. Biến env cho Supervisor, Worker và chạy app

Luồng LangGraph: **Supervisor** và mỗi **worker** (content, image) dùng **model + API key riêng**, khai báo trong `.env.local` (hoặc `.env` production). Không hardcode trong code.

- **Supabase** (đã nêu trên): `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Telegram**: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_GROUP_ID`, `TELEGRAM_ALLOWED_USERNAMES`
- **Supervisor** (chat-first, phân tích intent):
  - `SUPERVISOR_PROVIDER=gemini` (hoặc `openai`)
  - `SUPERVISOR_MODEL=gemini-2.0-pro` (hoặc model tương ứng provider)
  - `SUPERVISOR_API_KEY=<key Gemini hoặc OpenAI>`
- **Content worker** (tối ưu prompt, tạo bài):
  - `CONTENT_LLM_PROVIDER=gemini` (hoặc `openai`)
  - `CONTENT_LLM_MODEL=gemini-2.0-flash`
  - `CONTENT_LLM_API_KEY=<key tương ứng>`
- **Image worker** (tạo ảnh):
  - `IMAGE_PROVIDER=openai`
  - `IMAGE_MODEL=gpt-image-1`
  - `IMAGE_API_KEY=<OpenAI key>`

Fallback: nếu không khai báo `SUPERVISOR_API_KEY` thì dùng `GEMINI_API_KEY`/`OPENAI_API_KEY`; tương tự `CONTENT_LLM_API_KEY` → `GEMINI_API_KEY`/`OPENAI_API_KEY`, `IMAGE_API_KEY` → `OPENAI_API_KEY`. Chi tiết xem `.env.example`.

### 4. Chạy migration

Sau khi có migration Sprint 02 trong `supabase/migrations/`:

```bash
# Áp dụng toàn bộ migration (reset DB local và chạy lại từ đầu)
supabase db reset

# Hoặc chỉ chạy migration mới (nếu đã có DB)
supabase migration up
```

Kiểm tra bảng đã tạo: mở **Studio** (URL in trong `supabase status`, thường `http://127.0.0.1:54323`) và xem các bảng `telegram_conversations`, `telegram_messages`, `pending_posts`, `post_records`.

### 5. Dừng Supabase local

Khi không dùng nữa:

```bash
supabase stop
```

## Verify kết nối từ app

- Chạy `npm run start` hoặc `npm run start:bot` với `.env.local` trỏ Supabase local.
- App dùng `src/config/supabase.js`; nếu kết nối thành công sẽ log "Kết nối đến Supabase thành công." (hoặc tương đương tùy `testConnection`).
- Nếu Supabase local chưa có bảng `users`, `testConnection` có thể được cấu hình để bỏ qua hoặc dùng bảng Sprint 02 (vd `telegram_conversations`) sau khi đã chạy migration.

## Tóm tắt

| Bước | Lệnh / Hành động |
|------|-------------------|
| Bật Docker | Mở Docker Desktop |
| Khởi động Supabase | `supabase start` |
| Lấy keys | `supabase status` |
| Cấu hình env | Ghi SUPABASE_URL, SUPABASE_ANON_KEY (Publishable), SUPABASE_SERVICE_ROLE_KEY (Secret) vào `.env.local` |
| Áp dụng schema | `supabase db reset` hoặc `supabase migration up` |
| Dừng | `supabase stop` |
