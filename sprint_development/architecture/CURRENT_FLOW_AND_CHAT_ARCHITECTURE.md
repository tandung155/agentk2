# Luồng kỹ thuật hiện tại & Hướng kiến trúc Chat (không dùng command)

## 1. Luồng xử lý request từ user hiện tại

### 1.1 Điểm vào duy nhất: Telegram Bot

- **File**: `src/services/telegramService.js`
- Mọi tin nhắn user đều đi qua `bot.on('message', ...)`.
- Logic phân tách theo **pattern command** (regex) và **user state** (đang chờ bước nào).

### 1.2 Sơ đồ xử lý tin nhắn (theo thứ tự ưu tiên)

```
Tin nhắn tới
    │
    ├─ /posts (match regex) ──► Kiểm tra quyền ──► userStates[userId] = { stage: 'waiting_for_content' }
    │                                              ► Reply hướng dẫn (gửi brief hoặc URL), return
    │
    ├─ /cancel ──► Xóa userStates[userId], reply "Đã hủy", return
    │
    ├─ /editcontent (reply vào bài viết) ──► Tìm post trong pendingPosts ──► pendingEdits + userStates = waiting_for_edit_content
    │                                        ► Reply "Nhập mô tả chỉnh sửa", return
    │
    ├─ /editimage (reply vào bài viết) ──► Tương tự ──► userStates = waiting_for_edit_image, return
    │
    ├─ /approve | /approvelinkedin | /approvefacebook (reply) ──► Tìm post ──► Gọi linkedinService / facebookService
    │                                                              ► googleSheetsService.savePublishedPost
    │                                                              ► promptSheetService.updatePromptStatus (nếu có prompt)
    │                                                              ► Xóa khỏi pendingPosts, return
    │
    ├─ /reject <lý do> (reply) ──► Lưu reject, update sheet, (optional) setTimeout tạo bài mới sau 1 phút, return
    │
    └─ Nếu có userState:
           ├─ waiting_for_content ──► isUrl(text) ? processUrlContent : processTextContent
           │                           ► createAndSendPost(scrapedData, topic, true)
           │                           ► Gửi bài vào group (sendPostForApproval), xóa userState
           │
           ├─ waiting_for_edit_content ──► contentGeneratorService.editArticle(editPrompt, topic)
           │                                ► sendEditedPostForApproval(editedPostData), xóa userState
           │
           └─ waiting_for_edit_image ──► contentGeneratorService.generateImages(newImagePrompt)
                                        ► sendEditedPostForApproval(editedPostData), xóa userState
```

- **Tin nhắn không match command và không có userState**: không xử lý (bot im lặng).
- **Quyền**: Chỉ user trong `TELEGRAM_ALLOWED_USERNAMES` mới dùng được /posts, /editcontent, /editimage, /approve, /reject.

### 1.3 Luồng tạo nội dung (Content Graph – dùng bởi Scheduler)

- **Kích hoạt**: Scheduler (theo lịch `PROMPT_SCHEDULE_TIME`) gọi `processPrompts()`.
- **Nguồn**: Sheet "Content Prompts", lấy dòng có Status trống.
- **Luồng**:
  1. `promptSheetService.updatePromptStatus(prompt, 'processing')`
  2. `invokeContentGraph({ sheetData: prompt, defaultConfig: promptDefaults })`
     - Node 1: **optimize_content_prompt** (LLM) → `optimizedContentPrompt`
     - Node 2: **generate_article** (LLM) → `generatedContent` (title, content, summary, imagePrompt)
     - Node 3: **optimize_image_prompt** (LLM) → `optimizedImagePrompt`
     - Node 4: **generate_images** (imageProvider × imageCount) → `imageUrls`
  3. `telegramService.sendContentForApproval(generatedContent, imageUrls, ..., prompt, channel)`
  4. `promptSheetService.updatePromptStatus(prompt, 'processed', ...)`

### 1.4 Luồng tạo bài thủ công (/posts → brief hoặc URL)

- User gửi **brief (text)** hoặc **URL** khi đang ở `waiting_for_content`.
- **Text**: `processTextContent` → scrapedData = `[{ sourceUrl: 'telegram-input', content: text }]`, mockTopic từ text → `createAndSendPost(scrapedData, mockTopic, true)`.
- **URL**: `processUrlContent` → scrape bằng axios + cheerio → scrapedData + topic → `createAndSendPost(..., true)`.
- **createAndSendPost** (luồng thủ công):
  - `contentGeneratorService.generateArticle(scrapedData, topic, true)` — **1 lần gọi LLM** (không qua content graph).
  - `contentGeneratorService.generateImage(generatedContent.imagePrompt)` — **1 ảnh** (imageProvider).
  - `sendPostForApproval(postData)` — gửi vào group, lưu vào `pendingPosts`.

---

## 2. Supervisor / Worker / Model – Ánh xạ kỹ thuật

Trong bối cảnh hiện tại, có thể coi:

| Vai trò | Thành phần kỹ thuật | Chức năng / Skill | Model sử dụng |
|--------|----------------------|--------------------|----------------|
| **Supervisor (orchestrator)** | **TelegramService** | Nhận message → match command/state → gọi đúng service (createAndSendPost, approve, reject, edit, processUrl, processText). Không gọi LLM trực tiếp. | Không dùng model |
| **Supervisor (orchestrator)** | **Scheduler** | Theo lịch gọi promptSheetService → invokeContentGraph → sendContentForApproval. | Không dùng model |
| **Worker (content)** | **Content Graph** (invokeContentGraph) | Điều phối 4 node tuần tự; không gọi API bên ngoài, chỉ truyền state. | Không gọi model trực tiếp |
| **Worker** | **optimizeContentPrompt** (node) | Nhận sheetData + defaultConfig → gọi LLM → trả về optimizedContentPrompt. | **LLM** (llmFactory: Gemini hoặc OpenAI) |
| **Worker** | **generateArticle** (node) | Nhận optimizedContentPrompt → gọi LLM → parse JSON → generatedContent. | **LLM** (llmFactory) |
| **Worker** | **optimizeImagePrompt** (node) | Nhận sheetData + defaultConfig + generatedContent → gọi LLM → optimizedImagePrompt. | **LLM** (llmFactory) |
| **Worker** | **generateImages** (node) | Nhận optimizedImagePrompt + imageCount → gọi imageProvider × N → imageUrls. | **Image** (imageProvider: OpenAI gpt-image-1) |
| **Worker** | **contentGeneratorService** | generateArticle (cho /posts, edit), generateImage/generateImages. Dùng llmFactory + imageProvider. | **LLM** (llmFactory), **Image** (imageProvider) |
| **Worker (persistence)** | **promptSheetService** | Đọc/ghi sheet "Content Prompts" (getUnprocessedPrompts, updatePromptStatus). | Không |
| **Worker (persistence)** | **googleSheetsService** | Ghi "Published Posts" (savePublishedPost, updateResultByPromptId). | Không |
| **Worker (publish)** | **linkedinService** / **facebookService** | Đăng bài + ảnh lên LinkedIn / Facebook. | Không |

**Tóm tắt model:**

- **LLM (text)**: Một instance từ **llmFactory** (cấu hình bởi `LLM_PROVIDER` + `GEMINI_API_KEY` / `OPENAI_API_KEY`). Model name: `GEMINI_MODEL` (vd `gemini-2.0-flash`) hoặc `OPENAI_MODEL` (vd `gpt-4.1-nano`). Dùng cho: optimize content prompt, generate article, optimize image prompt, editArticle, generateArticle (telegram brief/URL).
- **Image**: **imageProvider** (mặc định `IMAGE_PROVIDER=openai`), model **gpt-image-1**. Dùng cho: generate_images (graph), generateImage/generateImages (telegram).

---

## 3. Chức năng hiện tại (user-facing)

| Tính năng | Cách kích hoạt | Luồng chính |
|-----------|----------------|-------------|
| Tạo bài từ sheet | Tự động theo lịch (PROMPT_SCHEDULE_TIME) | Scheduler → Content Graph → Telegram approval |
| Tạo bài thủ công (brief/URL) | /posts → gửi brief hoặc URL | Telegram → createAndSendPost (contentGenerator) → Telegram approval |
| Duyệt đăng bài | /approve, /approvelinkedin, /approvefacebook (reply) | LinkedIn/Facebook API, Google Sheets, promptSheetService |
| Từ chối bài | /reject &lt;lý do&gt; (reply) | Lưu reject, update sheet, (tùy chọn) tạo bài mới sau 1 phút |
| Chỉnh sửa nội dung | /editcontent (reply) → gửi mô tả | contentGenerator.editArticle → sendEditedPostForApproval |
| Chỉnh sửa hình ảnh | /editimage (reply) → gửi mô tả | contentGenerator.generateImages → sendEditedPostForApproval |
| Hủy luồng đang chờ | /cancel | Xóa userStates[userId] |

---

## 4. Chuẩn hóa luồng trước khi mở rộng: Từ command sang chat

### 4.1 Vấn đề hiện tại

- User **bắt buộc** gõ đúng command (`/posts`, `/editcontent`, …) và theo đúng bước (reply đúng bài, sau đó mới gửi nội dung).
- Tin nhắn thường (không phải command, không có state) **không được xử lý** → không có trải nghiệm “chat”.
- Intent (ý định) hoàn toàn do **pattern matching** (regex) và **state** (stage), không có hiểu ngôn ngữ tự nhiên.

### 4.2 Hướng kiến trúc: Thêm lớp “Intent + Conversation” trước khi gọi worker

Để user “chat” thay vì gõ command, cần:

1. **Intent classification / NLU**  
   Mỗi tin nhắn (và có thể cả ngữ cảnh hội thoại) → quyết định **intent** (ví dụ: `create_post`, `edit_content`, `edit_image`, `approve`, `reject`, `cancel`, `chitchat`, `unknown`).

2. **Conversation / session state**  
   Thay vì chỉ “stage” (waiting_for_content, …), có **session** rõ ràng: conversation_id, last_post_message_id, last_intent, slot còn thiếu (vd “đang chờ mô tả chỉnh sửa”), v.v.

3. **Router (supervisor mới)**  
   Sau khi có intent (và đã “làm đầy” slot nếu cần), router gọi **đúng luồng hiện có** (createAndSendPost, editArticle, generateImages, approve, reject, …) giữ nguyên worker và model như bảng trên.

### 4.3 Có cần thay đổi kiến trúc không?

- **Worker & model**: **Không cần thay**. Content graph, contentGenerator, imageProvider, sheet, LinkedIn/Facebook giữ nguyên.
- **Cần thêm / chỉnh**:
  - **Intent layer**: Dịch vụ (hoặc node) nhận (userId, message, conversationContext) → trả về intent + entities (vd “chỉnh sửa nội dung” + post_ref = reply_to_message_id). Có thể dùng **LLM** (cùng llmFactory) với prompt cố định, hoặc model phân loại nhỏ.
  - **Conversation manager**: Lưu và cập nhật session (userStates mở rộng: lastIntent, pendingPostKey, slots, v.v.) thay vì chỉ stage.
  - **Telegram message handler**: Thay “if /posts … else if /cancel … else if userState …” bằng:  
    (1) Lấy/thêm context hội thoại → (2) Gọi intent layer → (3) Cập nhật session / slot → (4) Nếu intent đủ dữ liệu thì gọi router → thực thi luồng tương ứng (vẫn là createAndSendPost, approve, …).

### 4.4 Luồng đề xuất (chat-first)

```
Tin nhắn tới
    │
    ► [1] Conversation manager: load session(userId), đính kèm reply_to (nếu có)
    ► [2] Intent service (LLM hoặc classifier): input = (message, session, reply_to) → output = { intent, entities, confidence }
    ► [3] Nếu intent cần slot (vd "create_post" cần "content") mà chưa có → session.waiting_slot = content, reply hướng dẫn, return
    ► [4] Router theo intent:
            - create_post   → processTextContent / processUrlContent (như hiện tại) → createAndSendPost
            - edit_content  → lấy post từ reply → editArticle → sendEditedPostForApproval
            - edit_image    → lấy post từ reply → generateImages → sendEditedPostForApproval
            - approve       → như /approve hiện tại
            - reject        → như /reject hiện tại
            - cancel        → xóa session
            - chitchat      → reply bằng LLM (tùy chọn)
            - unknown      → reply "Bạn muốn tạo bài, chỉnh sửa, duyệt bài hay hủy? Nói rõ giúp tôi."
    ► [5] Cập nhật session (clear slot, lưu last_intent, v.v.)
```

- **Backward compatibility**: Có thể giữ nhận diện `/posts`, `/approve`, … như **một dạng intent** (intent từ “command” với confidence = 1), rồi đưa vào cùng router → không cần đổi logic worker.

### 4.5 Tóm tắt thay đổi kiến trúc

| Thành phần | Hiện tại | Hướng chat |
|------------|----------|------------|
| Điểm vào Telegram | Match command + userState | Message → Conversation manager → Intent → Router |
| Intent | Implicit (command + stage) | Explicit: Intent service (LLM hoặc classifier) |
| State | userStates[userId] = { stage, chatId, username } | Session: stage/slots, lastIntent, pendingPostKey, reply_to, … |
| Gọi worker | if/else trực tiếp trong handler | Router (switch intent) gọi cùng createAndSendPost, editArticle, approve, … |
| Supervisor | TelegramService (orchestrator) | TelegramService + Intent layer + Conversation manager; Scheduler giữ nguyên |
| Worker & model | Như bảng §2 | Giữ nguyên (content graph, contentGenerator, imageProvider, sheet, social) |

Chuẩn hóa theo hướng này cho phép sau này thêm intent mới (vd “đăng lên channel nào”, “lên lịch đăng”) mà không phá luồng cũ, và user có thể nói tự nhiên thay vì nhớ command.
