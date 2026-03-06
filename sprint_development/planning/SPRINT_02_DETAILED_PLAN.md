# Sprint 02: Supervisor LLM + Chat-first flow & Database thay Google Sheet

## Sprint meta

| Mục | Giá trị |
|-----|--------|
| **Tên** | Supervisor LLM (Gemini 2.0 Pro), xử lý chat tự nhiên, DB Supabase thay Google Sheet |
| **Mục tiêu** | (1) User được phép gửi câu bình thường (không cần command) → bot vẫn xử lý. (2) Supervisor LLM (Gemini 2.0 Pro) phân tích intent, trao đổi thêm nếu cần, tạo request cho worker chuyên trách, trả response trong Telegram. (3) Bỏ phụ thuộc Google Sheet làm DB: dùng Supabase cho session, hội thoại, bài chờ duyệt, bài đã đăng/từ chối. |
| **Thời lượng** | 1 sprint (khuyến nghị 2–3 tuần) |
| **Ngày bắt đầu** | _(đã triển khai)_ |
| **Ngày kết thúc** | _(đã đóng sprint)_ |
| **Trạng thái** | Hoàn thành |

---

## Kiến trúc hướng tới

- **Điểm vào**: Message Telegram từ user được phép → nếu không phải command thì đưa vào **Supervisor** (LLM Gemini 2.0 Pro). Command vẫn map sang intent tương đương.
- **Supervisor**: Nhận (message, conversationContext, reply_to nếu có). Trả về: (a) `reply_to_user` — câu hỏi lại/xác nhận gửi trong chat, hoặc (b) `action` + payload — gọi **Router**.
- **Router**: Map action (create_post_from_url, create_post_from_brief, edit_content, edit_image, approve_post, reject_post, cancel) → gọi worker hiện có (contentGenerator, linkedinService, facebookService, …). Kết quả trả về user trong Telegram.
- **Session/Conversation**: Lưu trong Supabase (conversations, messages); load N tin nhắn gần nhất làm context cho Supervisor.
- **DB**: Supabase là nguồn chính cho: conversation, message history, pending posts, published/rejected posts. Không còn ghi “Published Posts” vào Google Sheet.

---

## Phạm vi (Scope)

### User stories

| ID | Story | Ưu tiên |
|----|--------|--------|
| S1 | User được phép gửi câu tự nhiên (vd: "hãy viết 1 bài theo link này...") → bot trả lời và xử lý qua Supervisor LLM, không bắt buộc gõ command | P0 |
| S2 | Supervisor (Gemini 2.0 Pro) phân tích intent, hỏi lại user nếu thiếu thông tin (link, kênh, …), sau đó dispatch action cho worker và trả kết quả trong chat Telegram | P0 |
| S3 | Toàn bộ dữ liệu nghiệp vụ (session, lịch sử chat, bài chờ duyệt, bài đã đăng/từ chối) lưu trên Supabase; không dùng Google Sheet làm DB | P0 |
| S4 | Command cũ (/posts, /approve, /reject, …) vẫn hoạt động; có thể map nhanh sang intent và đi qua cùng Router để tương thích ngược | P1 |

### Out of scope (sprint này)

- Thay đổi logic worker (contentGenerator, imageProvider, LinkedIn/Facebook API) ngoài việc được gọi từ Router.
- Hỗ trợ nhiều kênh chat (chỉ Telegram).
- UI web hoặc dashboard quản lý conversation (chỉ BE + Telegram).

---

## Tasks kỹ thuật

**Tóm tắt phạm vi Supabase (local + connect + xử lý)**  
| Hạng mục | Đã bao gồm trong plan | Task / Phase |
|----------|----------------------|--------------|
| **Schema** | Có | Phase 1: T1.1–T1.6 (định nghĩa bảng + RLS + index, viết file migration SQL). |
| **Migration** | Có | T1.7: chạy migration trên Supabase local (`supabase db reset` / `supabase migration up`) và verify schema. |
| **Supabase chạy local** | Có | Phase 0: T0.1 (Docker Desktop + `supabase start`), T0.2 (`.env.local`), T0.3 (doc). |
| **Connect từ app** | Có | T0.4: verify app kết nối Supabase local (đã có `src/config/supabase.js`, đọc env từ `.env.local`). Phase 2: Repository dùng `adminSupabase`/client hiện có. |
| **API / xử lý dữ liệu** | Có | Phase 2: Repository (T2.1–T2.4) gọi Supabase qua JS client (PostgREST qua Supabase URL). Phase 7 (tùy chọn): REST API nội bộ đọc báo cáo từ Supabase. |

---

### Phase 0: Supabase local (Docker) – Môi trường test

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T0.1 | **Chạy Supabase database (và tùy chọn full stack) trên máy local bằng Docker Desktop**: Cài Supabase CLI (`npm install -g supabase` hoặc theo [docs](https://supabase.com/docs/guides/cli)); trong thư mục project chạy `supabase init` (nếu chưa có), sau đó `supabase start` — Docker Desktop sẽ chạy các container (PostgreSQL, Studio, Auth, Rest, …). Ghi lại SUPABASE_URL (vd `http://127.0.0.1:54321`), SUPABASE_ANON_KEY và SUPABASE_SERVICE_ROLE_KEY in ra sau khi `supabase start` (hoặc `supabase status`). Đảm bảo Docker Desktop đang chạy trên máy local trước khi `supabase start`. | Terminal, Docker Desktop | M | - |
| T0.2 | **Cấu hình .env.local cho môi trường test**: Tạo hoặc cập nhật `.env.local` với SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY trỏ tới instance local (từ T0.1). Thêm comment hoặc file `.env.local.example` (gitignore) mẫu cho local: `# Supabase local (Docker): chạy supabase start rồi dán keys từ supabase status`. | `.env.local`, `.env.example` hoặc `docs/supabase-local.md` | S | T0.1 |
| T0.3 | **Document cách chạy Supabase local**: Trong README hoặc `docs/supabase-local.md` ghi rõ: (1) Yêu cầu Docker Desktop đã cài và đang chạy. (2) Lệnh `supabase start` (và `supabase stop` khi xong). (3) Lấy URL và keys bằng `supabase status`. (4) Chạy migration: `supabase db reset` hoặc `supabase migration up` sau khi có migration Sprint 02. (5) (Tùy chọn) Truy cập Studio local tại URL trong status để xem bảng. | `README.md`, `docs/supabase-local.md` | S | T0.1, T0.2 |
| T0.4 | **Verify kết nối từ app tới Supabase local**: Đảm bảo app load env từ `.env.local` (đã có trong `src/config/supabase.js`). Chạy bot hoặc script với SUPABASE_URL/keys trỏ instance local; gọi `testConnection()` — nếu Supabase local chưa có bảng `users` thì có thể tạm sửa testConnection để select từ bảng có sẵn hoặc bỏ qua; sau T1.7 có thể verify bằng query bảng `telegram_conversations`. Mục tiêu: app khởi tạo client thành công và kết nối tới Supabase local (không lỗi khi URL/keys đúng). | `src/config/supabase.js`, script test hoặc `npm run start:bot` | S | T0.2 |

### Phase 1: Database (Supabase) – Schema & migration

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T1.1 | **Bảng `telegram_conversations`**: id (UUID), telegram_user_id (bigint), telegram_chat_id (bigint), status (active, closed), last_intent (text, nullable), metadata (jsonb), created_at, updated_at. Mục đích: 1 conversation per user/chat, lưu trạng thái đang thu thập slot hay đã dispatch. Migration chạy trên Supabase local (Docker) hoặc remote. | `supabase/migrations/YYYYMMDD_sprint02_conversations.sql` | S | T0.1 |
| T1.2 | **Bảng `telegram_messages`**: id (UUID), conversation_id (FK → telegram_conversations), role (user, assistant, system), content (text), telegram_message_id (bigint, nullable), raw_payload (jsonb, nullable), created_at. Mục đích: lịch sử tin nhắn để load context cho Supervisor (vd 10 tin gần nhất). | Cùng migration hoặc migration riêng | S | T1.1 |
| T1.3 | **Bảng `pending_posts`**: id (UUID), conversation_id (FK, nullable), telegram_user_id, telegram_chat_id, telegram_message_id (tin nhắn chứa bài trong group), title, content, summary, image_urls (jsonb array), image_prompt, source_data (jsonb: scrapedData, topic, isUserGenerated), status (awaiting_approval, approved, rejected), created_at, updated_at. Mục đích: thay in-memory pendingPosts; cần tra cứu khi user “duyệt bài X” hoặc “từ chối bài Y”. | Cùng migration | M | T1.1 |
| T1.4 | **Bảng `post_records`** (thay thế vai trò “Published Posts” của Google Sheet): id (UUID), pending_post_id (FK, nullable), title, channel (LinkedIn, Facebook, Rejected), approved_by (text), linkedin_post_url (text), facebook_post_url (text), reject_reason (text), telegram_message_id (text), created_at. Cho phép ghi mỗi lần approve/reject một bài. | Cùng migration | S | T1.3 |
| T1.5 | **Mở rộng hoặc bổ sung `published_posts`**: Nếu giữ bảng hiện tại thì thêm cột channel (text), facebook_post_url (text), reject_reason (text) nếu chưa có; hoặc dùng `post_records` làm bảng chính cho báo cáo đăng/từ chối và giữ `published_posts` chỉ cho bài đã đăng thành công. Thống nhất một nguồn chân lý: post_records = mọi quyết định (đăng/từ chối). | Migration | S | T1.4 |
| T1.6 | **Quyền & RLS**: Service role ghi từ backend; anon/authenticated đọc (nếu có dashboard sau). Tạo index: conversation_id trên telegram_messages, telegram_user_id trên telegram_conversations và pending_posts, created_at cho post_records. | Cùng migration | S | T1.1–T1.5 |
| T1.7 | **Chạy migration trên Supabase local**: Sau khi có file migration (T1.1–T1.6), trong thư mục project chạy `supabase db reset` (áp dụng mọi migration trong `supabase/migrations/`) hoặc `supabase migration up`. Verify: mở Studio local (URL từ `supabase status`) hoặc chạy script đọc từ một bảng mới (vd `telegram_conversations`) để xác nhận schema đã áp dụng đúng trên instance Docker. | Terminal, `supabase/migrations/` | S | T0.1, T1.1–T1.6 |

### Phase 2: Backend – Repository & dịch vụ dữ liệu (connect & API)

**Lưu ý**: App đã có `src/config/supabase.js` (createClient với SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY); khi `.env.local` trỏ tới Supabase local thì mọi gọi từ repository đều đi tới instance Docker. Supabase local (Docker) đã expose PostgREST/Kong — không cần API riêng; app dùng **Supabase JS client** (@supabase/supabase-js) để đọc/ghi.

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T2.1 | **ConversationRepository**: createOrGetConversation(telegram_user_id, telegram_chat_id), getConversation(id), updateConversation(id, { status, last_intent, metadata }). Dùng adminSupabase (service role) để insert/update. | `src/repositories/conversationRepository.js` hoặc `src/db/conversations.js` | M | T1.1 |
| T2.2 | **MessageRepository**: appendMessage(conversation_id, role, content, telegram_message_id), getLastMessages(conversation_id, limit). Ghi và đọc từ `telegram_messages`. | `src/repositories/messageRepository.js` | M | T1.2 |
| T2.3 | **PendingPostRepository**: create(payload), getByTelegramMessageId(chat_id, message_id), getByConversationId(conversation_id), updateStatus(id, status). Dùng khi lưu bài chờ duyệt và khi approve/reject. | `src/repositories/pendingPostRepository.js` | M | T1.3 |
| T2.4 | **PostRecordRepository**: create({ title, channel, approved_by, linkedin_post_url, facebook_post_url, reject_reason, pending_post_id, telegram_message_id }). Thay thế gọi googleSheetsService.savePublishedPost. | `src/repositories/postRecordRepository.js` | M | T1.4 |
| T2.5 | **ConversationService** (hoặc SessionService): getOrCreateSession(telegram_user_id, chat_id), addUserMessage(conversation_id, content, telegram_message_id), addAssistantMessage(conversation_id, content), getContextForSupervisor(conversation_id, lastN). Gọi repository; trả về object phù hợp cho Supervisor (messages array). | `src/services/conversationService.js` | M | T2.1, T2.2 |

### Phase 3: Supervisor LLM (Gemini 2.0 Pro)

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T3.1 | **Cấu hình**: Thêm env SUPERVISOR_MODEL=gemini-2.0-pro (hoặc tên chính xác), dùng GEMINI_API_KEY. Tạo getSupervisorModel() trong llmFactory hoặc supervisorService: trả về client chỉ cho Gemini 2.0 Pro (không dùng LLM_PROVIDER chung). | `src/config/llmFactory.js` hoặc `src/config/supervisor.js` | S | - |
| T3.2 | **Định nghĩa output schema (JSON)**: action (enum: reply_only, create_post_from_url, create_post_from_brief, edit_content, edit_image, approve_post, reject_post, cancel) hoặc tương đương; reply_text (string, bắt buộc nếu reply_only hoặc cần hỏi lại); slots (object: url, brief, channel, post_ref, edit_request, reject_reason, …). Document schema để prompt bắt LLM trả về đúng format. | Doc nội bộ hoặc `src/supervisor/schema.js` | S | - |
| T3.3 | **SupervisorService.invoke(message, context)**: context = { conversationId, lastMessages[], replyToMessageId, replyToPostSummary (nếu user reply vào bài) }. Build system prompt mô tả vai trò (supervisor, danh sách intent/action, cách hỏi lại), user prompt = lastMessages + message mới. Gọi Gemini 2.0 Pro, parse JSON response. Trả về { action, reply_text, slots } hoặc tương đương. Xử lý lỗi parse (fallback reply_text an toàn). | `src/services/supervisorService.js` | L | T3.1, T3.2 |
| T3.4 | **Prompt design**: System prompt nêu rõ: (1) User có thể yêu cầu tạo bài từ link, từ brief, chỉnh sửa nội dung/ảnh, duyệt/từ chối bài (nếu reply vào bài). (2) Nếu thiếu thông tin (vd chưa có link) thì trả action=reply_only và reply_text là câu hỏi. (3) Khi đủ thông tin trả action tương ứng và slots. (4) Luôn trả reply_text ngắn gọn để bot gửi user (xác nhận hoặc báo lỗi). Lưu prompt trong file hoặc constant. | `src/supervisor/prompts.js` hoặc trong supervisorService | M | T3.3 |

### Phase 4: Router – map action → worker

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T4.1 | **Router.execute(action, slots, context)**: context chứa telegram ctx (user_id, chat_id, reply_to_message_id), conversation_id. Switch action: create_post_from_url → lấy url từ slots, gọi processUrlContent (hoặc logic tương đương) rồi createAndSendPost; create_post_from_brief → processTextContent + createAndSendPost; edit_content / edit_image → lấy post_ref (message_id hoặc pending_post_id), gọi contentGenerator.editArticle hoặc generateImages + sendEditedPostForApproval; approve_post / reject_post → lấy post_ref, gọi linkedin/facebook + PostRecordRepository.create, cập nhật PendingPostRepository. Mỗi nhánh trả về { success, messageForUser } (text gửi trong Telegram). | `src/services/supervisorRouter.js` hoặc `src/routers/supervisorRouter.js` | L | T2.3, T2.4, T3.2 |
| T4.2 | **Tích hợp với TelegramService**: Router cần truy cập contentGeneratorService, linkedinService, facebookService, và repository. Có thể inject dependency hoặc require trong router; đảm bảo khi tạo bài “chờ duyệt” thì ghi vào pending_posts và (tùy chọn) vẫn gửi vào group như hiện tại hoặc chỉ trả link trong chat. | Cùng file router + telegramService | M | T4.1 |

### Phase 5: Telegram handler – chat-first + permission

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T5.1 | **Luồng message mới**: Trong bot.on('message'), sau khi kiểm tra message có text: (1) Nếu user không thuộc TELEGRAM_ALLOWED_USERNAMES (hoặc telegram_approvers trong DB nếu dùng) → không xử lý (hoặc reply “Bạn không có quyền”). (2) Nếu user được phép: nếu text match command (regex /posts, /approve, …) → map command sang intent (vd /posts → create_post, slots rỗng) và chuyển sang bước gọi Supervisor hoặc Router. (3) Nếu không phải command: gọi ConversationService.getOrCreateSession, MessageRepository.appendMessage (user), SupervisorService.invoke(message, context). Nếu Supervisor trả reply_only hoặc reply_text → ctx.reply(reply_text). Nếu trả action → gọi Router.execute; sau đó ctx.reply(messageForUser). Lưu reply của bot vào MessageRepository (assistant). | `src/services/telegramService.js` | L | T2.5, T3.3, T4.1 |
| T5.2 | **Context cho Supervisor khi user reply**: Nếu message.reply_to_message có, lấy telegram_message_id; tra cứu pending_posts theo chat_id + message_id để có post_ref (pending_post_id hoặc summary). Đưa post_ref và reply_to_message_id vào context để Supervisor biết “user đang duyệt/từ chối/sửa bài này”. | Cùng file | M | T5.1, T2.3 |
| T5.3 | **Gửi bài chờ duyệt**: Khi Router thực hiện create_post (từ url hoặc brief), sau khi tạo bài và ảnh: ghi vào pending_posts, gửi bài vào group Telegram (như hiện tại) và lưu telegram_message_id vào pending_posts. Trả về user trong chat: “Đã tạo bài và gửi vào group để duyệt. Bạn có thể reply vào bài đó và nói ‘duyệt’ hoặc ‘từ chối vì …’.” | telegramService + Router | S | T4.1, T5.1 |

### Phase 6: Thay Google Sheet bằng Supabase cho bài đăng / từ chối

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T6.1 | **Thay googleSheetsService.savePublishedPost**: Trong telegramService (hoặc nơi gọi savePublishedPost khi approve/reject), gọi PostRecordRepository.create với { title, channel: LinkedIn/Facebook/Rejected, approved_by, linkedin_post_url, facebook_post_url, reject_reason, pending_post_id, telegram_message_id }. Xóa hoặc wrap googleSheetsService.savePublishedPost thành no-op hoặc deprecated. | `src/services/telegramService.js`, `src/repositories/postRecordRepository.js` | M | T2.4, T4.1 |
| T6.2 | **pending_posts thay in-memory pendingPosts**: Khi gửi bài chờ duyệt (sendPostForApproval), lưu bài vào pending_posts, nhận id; lưu key (chat_id:message_id hoặc pending_post_id) để khi user reply “duyệt” có thể tra cứu. Khi đọc bài cần duyệt từ reply_to_message_id, tra cứu pending_posts bằng telegram_chat_id + telegram_message_id. | telegramService, PendingPostRepository | M | T2.3, T5.3 |
| T6.3 | **Cấu hình**: Document biến env: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (bắt buộc cho backend ghi). Không còn bắt buộc GOOGLE_SHEET_ID / GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY cho luồng đăng bài (có thể giữ cho tính năng khác nếu cần). | README, .env.example | S | T6.1 |

### Phase 7: API nội bộ (tùy chọn)

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T7.1 | **Quyết định**: Nếu toàn bộ Supervisor → Router → Worker chạy trong process (TelegramService gọi supervisorService → router → contentGenerator, …) thì không cần REST API mới. Nếu muốn tách microservice sau: có thể expose POST /api/internal/supervisor (body: message, conversation_id, context) trả JSON { action, reply_text, slots } và POST /api/internal/router (action, slots, context) trả { success, messageForUser }. Sprint này ưu tiên in-process; API chỉ thêm nếu có yêu cầu rõ. | - | S | - |
| T7.2 | **API đọc báo cáo (optional)**: GET /api/post-records (hoặc /api/published-posts) lấy danh sách post_records từ Supabase để xem báo cáo đăng/từ chối thay vì mở Google Sheet. Có thể nằm trong routes hiện có. | `src/routes/`, repository | S | T2.4 |

### Phase 8: Kiểm thử & tài liệu

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T8.1 | **Script test Supervisor**: Gọi SupervisorService.invoke với message mẫu và context rỗng; in ra action + reply_text + slots. Đảm bảo parse JSON ổn và có fallback. | `src/scripts/testSupervisor.js` | S | T3.3 |
| T8.2 | **Script test Router**: Gọi Router.execute với action create_post_from_url và slots = { url: 'https://...' }; mock hoặc dùng thật contentGenerator; kiểm tra messageForUser và (nếu có) bản ghi pending_posts. | `src/scripts/testSupervisorRouter.js` | S | T4.1 |
| T8.3 | **E2E**: User được phép gửi “hãy viết bài theo link https://example.com”; bot trả lời (Supervisor có thể hỏi lại hoặc chạy luôn); sau đó tạo bài và gửi vào group; user reply “duyệt” → bài đăng LinkedIn/Facebook và có bản ghi trong post_records. | Manual / test checklist | M | T5.1, T6.1 |
| T8.4 | **Cập nhật README**: Mô tả luồng chat-first, Supervisor (Gemini 2.0 Pro), bảng Supabase mới (conversations, messages, pending_posts, post_records), env SUPERVISOR_MODEL, GEMINI_API_KEY; không dùng Google Sheet cho báo cáo đăng bài. | README.md | S | Toàn bộ |
| T8.5 | **Sprint Memory**: Cập nhật Entities, Relationships, Observations cuối file plan. | File plan này | S | Toàn bộ |

---

## Sơ đồ luồng (tham khảo)

```
User (allowed) gửi message
  → Check permission (TELEGRAM_ALLOWED_USERNAMES / telegram_approvers)
  → getOrCreateSession(user_id, chat_id), appendMessage(user, message)
  → SupervisorService.invoke(message, { lastMessages, replyToMessageId, post_ref })
       → Gemini 2.0 Pro → { action, reply_text, slots }
  → Nếu action === reply_only hoặc reply_text cần gửi → ctx.reply(reply_text)
  → Nếu action !== reply_only → Router.execute(action, slots, context)
       → create_post_from_url / create_post_from_brief → processUrl/Text + createAndSendPost → pending_posts + gửi group + ctx.reply
       → edit_content / edit_image → editArticle / generateImages → sendEditedPostForApproval + ctx.reply
       → approve_post / reject_post → linkedin/facebook + post_records.create + pending_posts.update + ctx.reply
  → appendMessage(assistant, reply_text hoặc messageForUser)
```

---

## Acceptance criteria

- **AC0** Môi trường test: Supabase chạy được trên máy local qua Docker Desktop (`supabase start`); `.env.local` cấu hình URL và keys trỏ tới instance local; có tài liệu (README hoặc docs) hướng dẫn chạy Supabase local và chạy migration.
- **AC1** User được phép gửi câu tự nhiên (vd “viết bài theo link này …”) mà không gõ /posts; bot trả lời và có thể tạo bài sau khi Supervisor phân tích intent (và hỏi lại nếu cần).
- **AC2** Supervisor dùng model Gemini 2.0 Pro (cấu hình SUPERVISOR_MODEL, GEMINI_API_KEY); output có cấu trúc (action, reply_text, slots) và được parse ổn định.
- **AC3** Toàn bộ dữ liệu: conversation, message history, bài chờ duyệt, báo cáo đăng/từ chối nằm trên Supabase; không ghi “Published Posts” vào Google Sheet.
- **AC4** Command cũ (/posts, /approve, /reject, /editcontent, /editimage) vẫn hoạt động (map sang intent và đi qua Router hoặc giữ luồng hiện tại tương thích).
- **AC5** Khi user reply vào bài trong group và nói “duyệt”/“từ chối …”, Supervisor nhận đủ context (post_ref) và Router thực hiện approve/reject, ghi post_records, cập nhật pending_posts, trả tin nhắn trong chat.
- **AC6** README và .env.example mô tả DB mới, env Supabase và Supervisor; không bắt buộc Google Sheet cho luồng đăng bài.

---

## Rủi ro & phụ thuộc

| Rủi ro | Mức | Cách giảm thiểu |
|--------|-----|------------------|
| Gemini 2.0 Pro không trả đúng JSON | Trung bình | Prompt rõ format, ví dụ output; parse với try/catch và fallback reply_text “Xin lỗi, tôi chưa hiểu. Bạn nói rõ hơn được không?” |
| Độ trễ mỗi message (gọi LLM) | Trung bình | Gửi “đang xử lý…” (sendChatAction typing) trước khi gọi Supervisor; tối ưu lastMessages (vd 5–10 tin). |
| Reply vào bài trong group: tra cứu pending_posts bằng message_id | Thấp | Lưu telegram_chat_id + telegram_message_id khi gửi bài vào group; tra cứu theo cặp (chat_id, message_id). |
| Migration Supabase trên môi trường đã có data | Trung bình | Migration mới chỉ thêm bảng; không sửa bảng published_posts nếu không cần, hoặc thêm cột nullable. |

**Phụ thuộc bên ngoài**

- **Môi trường test local**: Docker Desktop đã cài và chạy; Supabase CLI (`supabase start`) để chạy Supabase local qua Docker.
- Supabase project (URL, service role key) — có thể dùng instance local (Docker) cho test.
- Gemini API (GEMINI_API_KEY) và model gemini-2.0-pro (hoặc tên chính xác trong API).

---

## Entities (sau khi hoàn thành – dùng cho Memory)

- **SupervisorService**: Gọi Gemini 2.0 Pro với message + context (lastMessages, replyTo, post_ref); trả về { action, reply_text, slots }.
- **SupervisorRouter**: Map action → worker (createAndSendPost, editArticle, approve/reject, …); trả messageForUser cho Telegram.
- **ConversationService / MessageRepository / ConversationRepository**: Session và lịch sử chat trên Supabase (telegram_conversations, telegram_messages).
- **PendingPostRepository / PostRecordRepository**: Bài chờ duyệt và báo cáo đăng/từ chối trên Supabase (pending_posts, post_records).
- **telegram_conversations, telegram_messages, pending_posts, post_records**: Bảng Supabase thay thế in-memory và Google Sheet cho luồng chat và báo cáo.

---

## Relationships (sau khi hoàn thành – dùng cho Memory)

- **TelegramService** (message handler): Check permission → getOrCreateSession, appendMessage → **SupervisorService.invoke** → nếu reply_only/reply_text thì ctx.reply; nếu action thì **SupervisorRouter.execute** → ctx.reply(messageForUser); appendMessage(assistant).
- **SupervisorRouter** gọi contentGeneratorService, linkedinService, facebookService, **PendingPostRepository**, **PostRecordRepository**; không gọi googleSheetsService.savePublishedPost.
- **GoogleSheetsService** không còn dùng cho luồng đăng bài/từ chối; có thể deprecated hoặc giữ cho tính năng khác.

---

## Observations (ghi chú triển khai – dùng cho Memory)

- Supervisor output schema nên đơn giản (action + reply_text + slots object); có thể dùng JSON mode của Gemini nếu API hỗ trợ.
- post_records là bảng “một dòng mỗi quyết định” (đăng LinkedIn, đăng Facebook, từ chối); có thể tách hoặc gộp với published_posts tùy báo cáo.
- Command cũ có thể giữ nguyên branch if/else trong telegramService, bên trong gọi cùng Router với intent tương ứng thay vì refactor toàn bộ sang Supervisor cho command.
- Triển khai đã làm: Phase 0 (Supabase local + doc), migration Sprint 02, repositories + ConversationService, Supervisor (getSupervisorModel, schema, prompts, supervisorService), SupervisorRouter, chat-first trong telegramService, ghi pending_posts khi gửi bài/edited, approve/reject ưu tiên DB + postRecordRepository; script test testSupervisor, testSupervisorRouter; README và .env.example cập nhật. Chạy migration: supabase db reset (xem docs/supabase-local.md).
