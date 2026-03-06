# Chạy một lệnh: Supabase + App (Docker)

## Mục tiêu

Chỉ cần **một lệnh** để khởi động cả Supabase DB (local) và app (container), thay vì chạy riêng `supabase start` và `npm run dev` / `docker compose up`.

## Yêu cầu

- **Docker Desktop** đang chạy.
- **Supabase CLI** (ví dụ: `brew install supabase` hoặc `npm i -g supabase`).
- File **`.env`** trong thư mục gốc project (tạo từ `.env.example` nếu chưa có).

## Cách chạy

```bash
./scripts/start-with-supabase.sh
```

Hoặc:

```bash
bash scripts/start-with-supabase.sh
```

Script sẽ:

1. Chạy **Supabase local** (`supabase start`) – Postgres, Studio, API, Auth, v.v. chạy trong Docker.
2. Chạy **app** (`docker compose up -d --build`) – backend + API + Telegram bot trong container, nối tới Supabase trên host qua `host.docker.internal:54321`.

## Cấu hình `.env` cho Docker

App chạy **trong container** cần trỏ tới Supabase chạy **trên host**, nên trong `.env` phải dùng:

- `SUPABASE_URL=http://host.docker.internal:54321`  
  (không dùng `http://127.0.0.1:54321` – đó là localhost bên trong container.)

Keys lấy từ Supabase local:

```bash
supabase status
```

- **Publishable** (sb_publishable_...) → `SUPABASE_ANON_KEY`
- **Secret** (sb_secret_...) → `SUPABASE_SERVICE_ROLE_KEY`

Ví dụ `.env` (tối thiểu cho Supabase + Docker):

```env
SUPABASE_URL=http://host.docker.internal:54321
SUPABASE_ANON_KEY=sb_publishable_xxxx
SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxxx
# ... Telegram, LLM, v.v. theo .env.example
```

## Lỗi thường gặp

### `Invalid supabaseUrl: Must be a valid HTTP or HTTPS URL`

- **Nguyên nhân:** Trong container, `SUPABASE_URL` trống hoặc không bắt đầu bằng `http://` / `https://`.
- **Cách xử lý:** Trong `.env` (file dùng cho `docker compose`, thường ở thư mục gốc) đặt `SUPABASE_URL=http://host.docker.internal:54321`. Nếu bạn chỉ có `.env.local`, hãy copy các biến Supabase sang `.env` hoặc dùng `.env` làm file cấu hình cho Docker.

### Container app restart liên tục

- Kiểm tra `.env` có đủ `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Đảm bảo đã chạy `supabase start` (trước khi hoặc bằng script) và `supabase status` in ra API URL và keys.

## Dừng

- Chỉ dừng app: `docker compose down`
- Dừng Supabase: `supabase stop`
- Dừng cả hai: `docker compose down` rồi `supabase stop`
