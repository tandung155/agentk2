# Sprint 01: Multi-Agent (LangGraph + LangChain) & Migration sang Gemini

## Sprint meta

| Mục | Giá trị |
|-----|--------|
| **Tên** | Multi-Agent với LangGraph/LangChain + Gemini làm LLM mặc định |
| **Mục tiêu** | (1) Tổ chức lại luồng tạo nội dung theo kiến trúc multi-agent (LangGraph + LangChain) để dễ đổi model/backend sau này. (2) Dùng Gemini (API key) làm LLM mặc định cho các agent; cấu hình cho phép chuyển sang OpenAI hoặc model khác qua env/config. |
| **Thời lượng** | 1 sprint (khuyến nghị 1.5–2 tuần) |
| **Ngày bắt đầu** | _(điền khi kick-off)_ |
| **Ngày kết thúc** | _(điền khi đóng sprint)_ |

---

## Kiến trúc hướng tới

- **LangGraph**: Định nghĩa workflow dưới dạng graph (StateGraph): các node = agent/bước xử lý, state = dữ liệu chung (sheet data, prompt đã tối ưu, bài viết, ảnh…).
- **LangChain**: Chuẩn hóa gọi LLM (ChatGoogleGenerativeAI / ChatOpenAI) qua interface chung; dễ đổi provider bằng cách đổi instance truyền vào graph.
- **Multi-agent**: Mỗi node trong graph đóng vai một “agent” (có thể gọi LLM hoặc tool): Optimize Content Prompt → Generate Article → Optimize Image Prompt → Generate Images. Scheduler/Telegram chỉ gọi một entrypoint (invoke graph), không gọi trực tiếp `promptOptimizer` hay `contentGenerator` cũ.

---

## Phạm vi (Scope)

### User stories

| ID | Story | Ưu tiên |
|----|--------|--------|
| S1 | Luồng tối ưu prompt + tạo bài + tối ưu prompt ảnh + tạo ảnh được thực hiện qua LangGraph, với LLM cấu hình được (mặc định Gemini) | P0 |
| S2 | Có thể chuyển đổi model/backend (Gemini ↔ OpenAI hoặc model khác) qua biến môi trường hoặc config, không đổi code logic agent | P0 |
| S3 | Tạo hình ảnh: node trong graph gọi provider tạo ảnh (Gemini nếu API hỗ trợ, không thì OpenAI/fallback), có cấu hình lựa chọn | P1 |

### Out of scope (sprint này)

- Thay đổi luồng Telegram / Google Sheets / scheduler (chỉ thay “bên trong” bước tạo nội dung bằng invoke graph).
- Thay đổi cấu trúc prompt trong sheet hoặc `promptDefaults.js` (chỉ đổi cách gọi LLM và tổ chức code).

---

## Tasks kỹ thuật

### Phase 1: Nền tảng LangChain + LangGraph & LLM có thể cấu hình

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T1 | Thêm biến môi trường: `LLM_PROVIDER=gemini|openai`, `GEMINI_API_KEY`, giữ `OPENAI_API_KEY` (khi provider=openai hoặc image fallback). Cập nhật `.env.example` và đọc ưu tiên `.env.local` | `.env`, `.env.example`, `src/config/` | S | - |
| T2 | Cài đặt package: `@langchain/langgraph`, `@langchain/core`, `@langchain/google-genai`, `@langchain/openai`. (Có thể thêm `zod` nếu LangGraph dùng schema Zod.) | `package.json` | S | - |
| T3 | Tạo **LLM factory** `src/config/llmFactory.js`: hàm `getChatModel(options?)` trả về instance LangChain chat model (ChatGoogleGenerativeAI khi `LLM_PROVIDER=gemini`, ChatOpenAI khi `openai`). Model name (vd `gemini-2.0-flash`, `gpt-4.1-nano`) lấy từ env hoặc options để sau này đổi dễ. | `src/config/llmFactory.js` | M | T1, T2 |
| T4 | Viết test nhỏ hoặc script: gọi `getChatModel()` với provider gemini và openai (nếu có key), invoke 1 message, in ra response — đảm bảo swap provider hoạt động. | `src/scripts/testLlmFactory.js` hoặc test | S | T3 |

### Phase 2: Định nghĩa State và Graph (LangGraph)

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T5 | Định nghĩa **State schema** cho graph: ví dụ `sheetData`, `defaultConfig`, `optimizedContentPrompt`, `generatedContent` (title, content, summary, imagePrompt), `optimizedImagePrompt`, `imageUrls` (mảng URL/Buffer). Dùng StateSchema (LangGraph) hoặc object chuẩn + JSDoc; đảm bảo đủ cho toàn bộ luồng từ sheet → bài + ảnh. | `src/agents/state.js` hoặc `src/agents/types.js` | M | T2 |
| T6 | Tạo **Content workflow graph**: StateGraph với các node: `optimize_content_prompt` → `generate_article` → `optimize_image_prompt` → `generate_images` → END. Cạnh nối tuần tự (addEdge). Compile graph và export hàm `invokeContentGraph(inputState)` trả về state cuối (chứa generatedContent, imageUrls). | `src/agents/contentGraph.js` (hoặc `src/graphs/contentGraph.js`) | L | T5, T3 |
| T7 | Trong graph: inject **LLM từ llmFactory** vào từng node cần gọi model (optimize content, generate article, optimize image). Các node chỉ nhận `state` và trả về partial state update; không hardcode OpenAI hay Gemini trong node. | `src/agents/contentGraph.js` + node implementations | M | T6, T3 |

### Phase 3: Triển khai từng node (agent)

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T8 | **Node optimize_content_prompt**: Đọc `sheetData`, `defaultConfig` từ state; gọi LLM (từ factory) với system prompt + user prompt giống logic hiện tại `promptOptimizer.optimizeContentPrompt`; trả về `{ optimizedContentPrompt }`. Có thể tách prompt template ra file riêng. | `src/agents/nodes/optimizeContentPrompt.js` (hoặc trong contentGraph) | M | T6, T3 |
| T9 | **Node generate_article**: Nhận `optimizedContentPrompt` từ state; gọi LLM với prompt (và system prompt nếu cần); parse JSON (title, content, summary, imagePrompt); trả về `{ generatedContent }`. Xử lý lỗi parse, fallback cấu trúc mặc định. | `src/agents/nodes/generateArticle.js` | M | T6, T3 |
| T10 | **Node optimize_image_prompt**: Đọc `sheetData`, `defaultConfig`, `generatedContent` từ state; gọi LLM giống logic `promptOptimizer.optimizeImagePrompt`; trả về `{ optimizedImagePrompt }`. | `src/agents/nodes/optimizeImagePrompt.js` | M | T6, T3 |
| T11 | **Node generate_images**: Nhận `optimizedImagePrompt`, `imageCount` (từ sheetData hoặc defaultConfig); gọi provider tạo ảnh (xem Phase 4); trả về `{ imageUrls }` (mảng URL hoặc Buffer). Số lượng ảnh = imageCount. | `src/agents/nodes/generateImages.js` | M | T6, T12 |

### Phase 4: Tạo hình ảnh (provider có cấu hình)

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T12 | Tạo **image provider** có cấu hình: `src/config/imageProvider.js` (hoặc trong agents). Hàm `generateImage(prompt, options?)` — nếu `IMAGE_PROVIDER=gemini` và API hỗ trợ thì gọi Gemini/Imagen; nếu `openai` hoặc fallback thì gọi OpenAI Images. Trả về URL hoặc Buffer thống nhất để node `generate_images` và Telegram/LinkedIn/Facebook dùng như hiện tại. Nghiên cứu docs Gemini image generation (API key) trước; nếu không có thì chỉ implement OpenAI path + env `IMAGE_PROVIDER=openai`. | `src/config/imageProvider.js` hoặc `src/agents/tools/generateImage.js` | M | T2 |
| T13 | Nối node `generate_images` với image provider; đảm bảo khi imageCount > 1 thì gọi đủ số lần và gom vào `imageUrls`. | `src/agents/nodes/generateImages.js` | S | T11, T12 |

### Phase 5: Tích hợp vào Scheduler & thay thế gọi cũ

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T14 | Trong **scheduler** (processPrompts): thay chuỗi gọi `promptOptimizer.optimizeContentPrompt` → `contentGenerator.generateArticle` → `promptOptimizer.optimizeImagePrompt` → `contentGenerator.generateImage` (loop) bằng **một lần invoke content graph**. Input state: sheetData (prompt từ sheet), defaultConfig (từ promptDefaults). Output state: generatedContent, imageUrls. Sau đó vẫn gọi `telegramService.sendContentForApproval(generatedContent, imageUrls, ...)` như hiện tại. | `src/services/scheduler.js` | M | T6, T13 |
| T15 | Giữ **promptOptimizer.js** và **contentGenerator.js** có thể deprecated hoặc re-export từ graph (optional): nếu có chỗ khác (vd Telegram /posts) vẫn gọi trực tiếp, tạm thời chuyển sang gọi graph hoặc wrapper. Đảm bảo luồng /posts (createAndSendPost) cũng dùng graph hoặc cùng LLM từ factory. | `src/services/scheduler.js`, `src/services/telegramService.js` | S | T14 |
| T16 | Kiểm tra luồng end-to-end: sheet có dòng Status trống → scheduler chạy → graph chạy (Gemini) → Telegram nhận bài + ảnh → approve → đăng LinkedIn/Facebook. Log rõ provider đang dùng (gemini/openai). | Manual / testFullFlow | M | T14, T15 |

### Phase 6: Kiểm thử, cấu hình mặc định Gemini & tài liệu

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T17 | Đặt mặc định `LLM_PROVIDER=gemini` trong `.env.example`; ghi chú cần `GEMINI_API_KEY`. Nếu dùng OpenAI cho text tạm thời thì set `LLM_PROVIDER=openai`. | `.env.example`, README | S | T1, T3 |
| T18 | Cập nhật README và docs: kiến trúc multi-agent (LangGraph + LangChain); cách đổi model (LLM_PROVIDER, GEMINI_API_KEY, OPENAI_API_KEY); image (IMAGE_PROVIDER nếu có). Liệt kê package mới. | `README.md`, `sprint_development/planning/` | S | T14 |
| T19 | (Optional) Thêm script test chỉ invoke graph với input mẫu (sheetData + defaultConfig), in state ra — giúp debug và regression sau này. | `src/scripts/testContentGraph.js` | S | T6 |
| T20 | Khi sprint xong: cập nhật phần Entities, Relationships, Observations bên dưới (theo .cursor rules – Memory). | File sprint này | S | Toàn bộ |

---

## Sơ đồ luồng graph (tham khảo)

```
START
  → optimize_content_prompt  (LLM: system + user → optimizedContentPrompt)
  → generate_article         (LLM: optimizedContentPrompt → JSON generatedContent)
  → optimize_image_prompt   (LLM: sheetData + generatedContent → optimizedImagePrompt)
  → generate_images         (Image API x imageCount → imageUrls)
  → END
```

State đi qua các node: mỗi node đọc state, thêm/cập nhật field, trả về partial update; LangGraph merge vào state chung.

---

## Acceptance criteria

- [x] **AC1** Luồng từ sheet → bài viết + ảnh chạy qua **một content graph** (`invokeContentGraph` trong `src/agents/contentGraph.js`), scheduler không còn gọi trực tiếp `promptOptimizer`/`contentGenerator` cũ.
- [x] **AC2** LLM cho các node text lấy từ **llmFactory**; đổi `LLM_PROVIDER` (gemini | openai) qua env mà không sửa code node.
- [x] **AC3** Mặc định dùng **Gemini** (GEMINI_API_KEY); khi chạy với provider gemini, toàn bộ bước text dùng Gemini.
- [x] **AC4** Content graph trả về đúng cấu trúc: `generatedContent`, `imageUrls`; Telegram và đăng LinkedIn/Facebook hoạt động như hiện tại.
- [x] **AC5** Tạo ảnh: **imageProvider** (IMAGE_PROVIDER=openai); fallback OpenAI; README ghi rõ.
- [x] **AC6** README mô tả kiến trúc multi-agent (content graph), biến env (LLM_PROVIDER, GEMINI_API_KEY, OPENAI_API_KEY, IMAGE_PROVIDER).

---

## Rủi ro & phụ thuộc

| Rủi ro | Mức | Cách giảm thiểu |
|--------|-----|------------------|
| LangGraph/LangChain JS API khác với Python hoặc thay đổi nhanh | Trung bình | Bám sát docs chính thức @langchain/langgraph, @langchain/google-genai; ghi version trong package.json. |
| Gemini không tạo ảnh qua API key (chỉ Vertex) | Trung bình | Node generate_images gọi image provider; provider implement OpenAI path, sau có thể thêm Gemini khi API sẵn có. |
| State schema LangGraph phức tạp (reducer, channel) | Thấp | Bắt đầu với schema đơn giản (mỗi field overwrite); chỉ thêm reducer khi cần (vd merge message). |

**Phụ thuộc bên ngoài**

- **Gemini API key** (Google AI Studio).
- Node.js phiên bản tương thích (thường 18+; với @langchain/langgraph nên kiểm tra docs).

---

## Entities (sau khi hoàn thành – dùng cho Memory)

- **Content graph** (`src/agents/contentGraph.js`): Luồng tuần tự (graph-like) optimize_content_prompt → generate_article → optimize_image_prompt → generate_images; không dùng LangGraph tại runtime (do ESM/CommonJS).
- **llmFactory (getChatModel)**: Trả về wrapper có `invoke(messages)`; triển khai bằng **@google/generative-ai** (Gemini) hoặc **openai** SDK theo LLM_PROVIDER; tương thích CommonJS.
- **Content graph nodes** (`src/agents/nodes/`): optimizeContentPrompt, generateArticle, optimizeImagePrompt, generateImages; mỗi node nhận state + llm (hoặc imageProvider), trả về partial state.
- **imageProvider** (`src/config/imageProvider.js`): Tạo ảnh theo IMAGE_PROVIDER (openai; gemini chưa triển khai), model gpt-image-1, fallback picsum.
- **contentGenerator.js**: Vẫn dùng cho luồng /posts và editArticle; gọi **llmFactory** và **imageProvider** nên cùng LLM/ảnh với scheduler.

---

## Relationships (sau khi hoàn thành – dùng cho Memory)

- **Scheduler** gọi **invokeContentGraph(sheetData, defaultConfig)** thay vì promptOptimizer + contentGenerator; output = generatedContent + imageUrls → gửi Telegram như cũ.
- **Content graph** gọi **llmFactory.getChatModel()** (sync) cho các node text; node **generate_images** gọi **imageProvider.generateImage** (theo imageCount).
- **promptOptimizer.js** không còn được scheduler gọi; **contentGenerator** dùng llmFactory + imageProvider cho /posts và chỉnh sửa.

---

## Observations (ghi chú triển khai – dùng cho Memory)

- LangChain/LangGraph JS là ESM; project CommonJS + Node có thể không hỗ trợ dynamic import; llmFactory dùng trực tiếp **@google/generative-ai** và **openai** để tránh ESM.
- Model name lấy từ env (GEMINI_MODEL, OPENAI_MODEL); nhiệt độ/token từ options hoặc mặc định.
- README đã cập nhật: multi-agent (content graph), LLM mặc định Gemini, IMAGE_PROVIDER, script test:llm và test:graph.
