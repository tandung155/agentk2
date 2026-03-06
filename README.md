# Công cụ Tự động Tạo và Đăng Bài Viết lên LinkedIn & Facebook

Hệ thống tạo bài viết và hình ảnh bằng AI (LLM mặc định **Gemini**), gửi vào group Telegram để phê duyệt, sau đó đăng lên LinkedIn và/hoặc Facebook. Hỗ trợ **chat-first**: user được phép gửi câu tự nhiên (vd "viết bài theo link này...") mà không cần gõ lệnh; **Supervisor LLM** (Gemini 2.0 Pro) phân tích ý định và điều phối worker. Báo cáo đăng/từ chối lưu trên **Supabase** (bảng `post_records`, `pending_posts`); luồng tạo nội dung dạng **multi-agent** (content graph): tối ưu prompt → tạo bài → tạo ảnh.

## Luồng hoạt động chính

### 1. Tạo bài từ Google Sheets (lập lịch)

- **Thời gian**: Chạy theo lịch cấu hình (biến `PROMPT_SCHEDULE_TIME`, mặc định 10:00).
- **Nguồn prompt**: Sheet **Content Prompts** trong file Google Sheet (biến `PROMPT_SHEET_ID` hoặc `GOOGLE_SHEET_ID`).
- **Điều kiện lấy**: Chỉ lấy các dòng có **Status** trống (chưa xử lý).
- **Xử lý** (qua **content graph** trong `src/agents/`):
  1. Cập nhật Status = `processing`.
  2. **optimize_content_prompt**: LLM (từ `llmFactory`, mặc định Gemini) gộp sheet + defaultConfig → prompt nội dung.
  3. **generate_article**: LLM tạo bài viết (JSON: title, content, summary, imagePrompt).
  4. **optimize_image_prompt**: LLM tạo prompt hình ảnh từ sheet + defaultConfig + bài đã tạo.
  5. **generate_images**: Gọi **imageProvider** (mặc định OpenAI `gpt-image-1`) theo **imageCount**.
  6. Gửi bài + hình vào group Telegram để duyệt.
  7. Cập nhật Status = `processed` (hoặc `error` nếu lỗi).

### 2. Phê duyệt qua Telegram

- **Lệnh** (reply vào tin nhắn chứa bài viết):
  - `/approve` — Duyệt và đăng lên **cả LinkedIn và Facebook**.
  - `/approvelinkedin` — Chỉ đăng LinkedIn.
  - `/approvefacebook` — Chỉ đăng Facebook.
  - `/reject <lý do>` — Từ chối (bắt buộc có lý do).
- **Chỉnh sửa trước khi duyệt**:
  - `/editcontent` — Chỉnh sửa nội dung bài viết.
  - `/editimage` — Chỉnh sửa/đổi hình ảnh.
- Chỉ user nằm trong `TELEGRAM_ALLOWED_USERNAMES` mới được duyệt/từ chối.

### 3. Sau khi phê duyệt

- Đăng bài lên LinkedIn (và/hoặc Facebook) kèm hình (upload ảnh lên từng nền tảng).
- Lưu báo cáo vào Google Sheets:
  - **Sheet "Published Posts"**: thêm dòng mới với Date, Channel, Title, Username Approve, Link (LinkedIn + Facebook, mỗi link một dòng).
  - **Sheet "Content Prompts"**: cập nhật dòng tương ứng: Status = `processed`, ApprovedBy, ProcessedDate, PostURL (LinkedIn và Facebook, mỗi link một dòng).

### 4. Chat-first (Sprint 02)

- User **được phép** gửi tin nhắn thường (không cần lệnh), ví dụ: "Hãy viết bài theo link https://...", "Tạo bài về chủ đề X".
- **Supervisor LLM** dùng model + API key riêng: `SUPERVISOR_PROVIDER`, `SUPERVISOR_MODEL`, `SUPERVISOR_API_KEY` (xem `.env.example`). Phân tích intent, hỏi lại nếu thiếu thông tin, rồi dispatch action (tạo bài từ link, từ brief, duyệt/từ chối nếu user reply vào bài).
- Session và lịch sử chat lưu trên Supabase (`telegram_conversations`, `telegram_messages`); bài chờ duyệt và báo cáo đăng/từ chối trong `pending_posts`, `post_records`.

### 5. Tạo bài thủ công qua Telegram (lệnh)

- Gửi lệnh `/posts`, sau đó gửi **brief** hoặc **URL**. Bot tạo bài + hình, gửi vào group để duyệt; khi approve thì đăng và lưu vào Supabase **post_records**.

### 6. Quản lý Form & Điền form (Sprint 03)

- **Thêm form**: User chat "tạo form mới" / "thêm form" → **Supervisor** nhận intent, lấy file form + tên → gọi **Form Management Worker**. Worker chạy qua **form graph** (LangGraph-style, tuần tự): (1) **OCR** (Vision) trích xuất toàn bộ nội dung form, (2) **LLM phân tích** nội dung → định nghĩa placeholders, (3) **LLM kiểm tra** tính chính xác (đối chiếu placeholders với nội dung). Kết quả: lưu DB **template + placeholders + extracted_content** (nội dung trích xuất để đối chiếu). Trả user: "Đã lưu form với tên xxx". **Điền form** chỉ hỗ trợ template .docx; với .docx cần LibreOffice trên server (chuyển sang PDF→ảnh cho OCR).
- **Xóa form**: "xóa form" → chọn form từ list (inline keyboard) → xóa form và file template.
- **Điền form**: "điền form" → chọn form → gửi file Word/PDF chứa dữ liệu. Bot trích xuất text (Vision OCR cho ảnh/PDF; đọc XML cho .docx), map vào placeholder qua LLM, điền template (giữ nguyên layout), gửi file Word đã điền cho user. **File output không lưu** trên server.
- **File trùng**: Nếu hash file trùng lần upload trước, bot hỏi "Xử lý lại như tài liệu mới? Có/Không".
- **Thiếu trường**: Nếu không trích xuất đủ, bot liệt kê trường còn trống; user gửi bổ sung qua chat đến khi đủ rồi nhận file.
- **Cleanup**: Dữ liệu tạm (buffer form add/fill) xóa sau 4 giờ; chỉ giữ hash trong `form_upload_hashes`. Env: `GOOGLE_CLOUD_VISION_API_KEY` (hoặc dùng chung `GEMINI_API_KEY` cùng GCP project) cho Vision OCR.

## Tính năng chính

- Lấy prompt từ Google Sheets (sheet **Content Prompts**), xử lý tuần tự theo dòng có Status trống.
- Kết hợp prompt từ sheet với defaultConfig qua **content graph** (các node dùng LLM từ **llmFactory**): tối ưu prompt nội dung → tạo bài → tối ưu prompt ảnh → tạo ảnh.
- **Content worker (LLM)**: Cấu hình qua `CONTENT_LLM_PROVIDER`, `CONTENT_LLM_MODEL`, `CONTENT_LLM_API_KEY` (fallback: `LLM_PROVIDER`, `GEMINI_MODEL`/`OPENAI_MODEL`, `GEMINI_API_KEY`/`OPENAI_API_KEY`). Luồng content graph và `/posts` dùng worker này.
- **Image worker**: Cấu hình `IMAGE_PROVIDER`, `IMAGE_MODEL`, `IMAGE_API_KEY` (fallback `OPENAI_API_KEY`). Hỗ trợ nhiều ảnh theo `imageCount`.
- Tích hợp Telegram Bot: gửi bài vào group, phê duyệt bằng `/approve`, `/approvelinkedin`, `/approvefacebook`, `/reject`, chỉnh sửa bằng `/editcontent`, `/editimage`.
- Đăng bài lên **LinkedIn** và **Facebook** (upload ảnh trực tiếp lên từng nền tảng).
- Lưu báo cáo vào cùng file Google Sheet: **Published Posts** (bài đã đăng + link), **Content Prompts** (cập nhật trạng thái, PostURL, ApprovedBy, ProcessedDate).
- Lập lịch: tạo bài từ sheet theo `PROMPT_SCHEDULE_TIME`; lịch tạo bài từ Supabase (topic/sources) theo `SCHEDULE_TIME`.

## Google Sheets

- **Cùng một file** (ID: `GOOGLE_SHEET_ID` / `PROMPT_SHEET_ID`), hai sheet:
  - **Published Posts**: Header gồm PromptID, Date, Topic, ContentPrompt, Style, Channel, Language, ImageCount, ImageStyle, Status, Username Approve, Link, RejectReason. Dùng để xem báo cáo bài đã đăng (và link). Script `testFullFlow.js` có thể dùng sheet này làm nguồn prompt (lấy dòng chưa có PromptID, Status ≠ rejected).
  - **Content Prompts**: Header gồm Date, ScheduledDate, Status, Topic, ContentPrompt, Style, Channel, Language, ImageCount, ImageStyle, ApprovedBy, ProcessedDate, PostURL. **Scheduler mặc định lấy prompt từ đây** (các dòng có Status trống), sau khi xử lý và khi approve sẽ cập nhật Status, ApprovedBy, ProcessedDate, PostURL (mỗi kênh một dòng).

## Cấu trúc database (Supabase)

- **users**, **sources**, **topics**, **published_posts**, **telegram_approvers**: (giữ nguyên).
- **telegram_conversations**: session chat (telegram_user_id, telegram_chat_id, status, last_intent, metadata).
- **telegram_messages**: lịch sử tin nhắn (conversation_id, role, content, telegram_message_id) cho context Supervisor.
- **pending_posts**: bài chờ duyệt (telegram_chat_id, telegram_message_id, title, content, image_urls, status).
- **post_records**: báo cáo mỗi quyết định đăng/từ chối (title, channel, approved_by, linkedin_post_url, facebook_post_url, reject_reason).
- **forms** (Sprint 03): registry form (name, storage_key, placeholders JSONB, extracted_content TEXT). Template file trong bucket Storage `form-templates`; `extracted_content` lưu nội dung OCR để đối chiếu.
- **form_upload_hashes**: hash file user (kiểm tra trùng); không lưu nội dung file.

Báo cáo đăng bài/từ chối dùng **Supabase** (`post_records`); Google Sheet không bắt buộc cho luồng đăng bài.

## Yêu cầu hệ thống

- Node.js v14+ và npm
- Supabase account (cho lịch tạo bài từ topic/sources). **Môi trường test local**: chạy Supabase qua Docker — xem [docs/supabase-local.md](docs/supabase-local.md).
- **Supervisor**: `SUPERVISOR_PROVIDER`, `SUPERVISOR_MODEL`, `SUPERVISOR_API_KEY` (chat-first intent).
- **Content worker**: `CONTENT_LLM_PROVIDER`, `CONTENT_LLM_MODEL`, `CONTENT_LLM_API_KEY` (fallback: `LLM_*`, `GEMINI_*`, `OPENAI_*`).
- **Image worker**: `IMAGE_PROVIDER`, `IMAGE_MODEL`, `IMAGE_API_KEY` (fallback: `OPENAI_API_KEY`).
- **Form-fill / Vision OCR** (Sprint 03): `GOOGLE_CLOUD_VISION_API_KEY` (hoặc `GEMINI_API_KEY` nếu dùng chung GCP) cho trích xuất text từ ảnh/PDF. Template form dạng `{{key}}`; bucket Supabase Storage `form-templates` (tạo trong Dashboard nếu chưa có).
- Telegram Bot token và Group ID; LinkedIn/Facebook API credentials.
- Chi tiết biến env: xem `.env.example`. Google Sheet API không bắt buộc cho luồng đăng bài.

## Cài đặt

### Chạy bằng Docker (backend + API + Telegram bot)

App cần **Supabase** (DB). Có hai cách:

**Cách 1 – Một lệnh (Supabase + App):**

```bash
# Cần: Docker Desktop + Supabase CLI (brew install supabase hoặc npm i -g supabase)
./scripts/start-with-supabase.sh
```

Script sẽ: (1) chạy `supabase start` (DB local), (2) chạy `docker compose up -d --build` (app). Lần đầu cần có file `.env`: tạo từ `.env.example`, đặt `SUPABASE_URL=http://host.docker.internal:54321` và lấy **Publishable** / **Secret** từ `supabase status` gán vào `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

**Cách 2 – Chạy tách:**

1. Trên host: `supabase start` (chạy DB).
2. Tạo `.env` từ `.env.example`, đặt `SUPABASE_URL=http://host.docker.internal:54321` và keys từ `supabase status`.
3. `docker compose up -d --build`.

**Lưu ý:** Nếu container báo lỗi `Invalid supabaseUrl`, nghĩa là `SUPABASE_URL` trong `.env` trống hoặc không đúng. Trong Docker, app phải dùng `http://host.docker.internal:54321` để nối tới Supabase chạy trên host (không dùng `http://127.0.0.1:54321`).

- API: `http://localhost:3000`
- Dừng app: `docker compose down`. Dừng Supabase: `supabase stop`.

### Chạy trực tiếp (không Docker)

1. Clone và cài đặt:

```bash
git clone git@github.com:tandung155/agentk2.git
cd agentk2
npm install
```

2. Cấu hình môi trường: tạo `.env` hoặc `.env.local` (ưu tiên đọc `.env.local`):

```
# Server
PORT=3000
NODE_ENV=development

# JWT (nếu dùng auth API)
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=1d

# Supervisor + Content + Image (mỗi loại model + API key riêng; xem .env.example đầy đủ)
SUPERVISOR_PROVIDER=gemini
SUPERVISOR_MODEL=gemini-2.0-pro
SUPERVISOR_API_KEY=your_gemini_key
CONTENT_LLM_PROVIDER=gemini
CONTENT_LLM_MODEL=gemini-2.0-flash
CONTENT_LLM_API_KEY=your_gemini_key
IMAGE_PROVIDER=openai
IMAGE_MODEL=gpt-image-1
IMAGE_API_KEY=your_openai_key

# Supabase
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# LinkedIn
LINKEDIN_CLIENT_ID=...
LINKEDIN_CLIENT_SECRET=...
LINKEDIN_REDIRECT_URI=http://localhost:3000/api/auth/linkedin/callback
LINKEDIN_ORGANIZATION_ID=your_org_id

# Telegram
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_GROUP_ID=your_telegram_group_id
TELEGRAM_ALLOWED_USERNAMES=user1,user2

# Google Sheets (cùng file cho Published Posts & Content Prompts)
GOOGLE_SHEET_ID=your_google_sheet_id
PROMPT_SHEET_ID=your_google_sheet_id
GOOGLE_SERVICE_ACCOUNT_EMAIL=...
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"

# Lịch
SCHEDULE_TIME=10:00
PROMPT_SCHEDULE_TIME=10:00
```

3. Supabase (nếu dùng lịch từ topic/sources):

```bash
npm install -g supabase
supabase login
supabase start
supabase db reset
```

4. Chạy bot (Telegram + scheduler):

```bash
npm run start:bot
```

- Ứng dụng web (API, auth): `npm run dev` hoặc `npm start`.

## Scripts

- `npm run start:bot` — Chạy Telegram bot và toàn bộ scheduler (lịch prompt từ sheet + lịch tạo bài từ Supabase).
- `npm run dev` — Chạy server với nodemon.
- `npm run test:llm` — Test content worker LLM (CONTENT_LLM_* hoặc GEMINI_*/OPENAI_*).
- `npm run test:graph` — Test content graph với input mẫu (sheetData + defaultConfig).
- `node src/scripts/testFullFlow.js` — Test luồng đầy đủ (kết nối sheet, lấy prompt, có thể dùng sheet Published Posts).
- `node src/scripts/testPromptSheet.js` — Test đọc/ghi sheet Content Prompts (process, add, get, all, help).

## Telegram Bot Commands

| Lệnh | Mô tả |
|------|--------|
| `/posts` | Bắt đầu tạo bài thủ công (sau đó gửi brief hoặc URL). |
| `/cancel` | Hủy yêu cầu tạo bài đang chờ. |
| `/approve` | Duyệt và đăng lên LinkedIn + Facebook (reply vào tin nhắn bài viết). |
| `/approvelinkedin` | Chỉ đăng LinkedIn. |
| `/approvefacebook` | Chỉ đăng Facebook. |
| `/reject <lý do>` | Từ chối bài (bắt buộc có lý do). |
| `/editcontent` | Chỉnh sửa nội dung (reply vào tin nhắn bài viết). |
| `/editimage` | Chỉnh sửa/đổi hình ảnh (reply vào tin nhắn bài viết). |

## API Endpoints (ứng dụng web)

- **Auth**: `POST /api/auth/login`, `GET /api/auth/me`
- **Management**: `GET/POST /api/sources`, `GET/POST /api/topics`, `GET /api/published-posts`

## Tài liệu bổ sung

- **Sprint & planning**: `sprint_development/` — Kế hoạch sprint, phase, release notes, kiến trúc (theo rule [document-organization](.cursor/rules/document-organization.mdc)).
- **Setup**: `docs/google-sheets-setup.md`, `docs/facebook-setup.md` — Thiết lập Google Sheets API, Facebook Page và token.
- **Hướng dẫn tính năng**: `docs/google-sheet-prompt-guide.md` (sheet prompt và lịch), `docs/enhanced-prompts-guide.md` (kết hợp prompt từ nhiều nguồn).
- **Test**: `docs/test-guide.md` — Hướng dẫn test lưu bài và luồng Telegram → LinkedIn/Sheets.

## License

MIT
