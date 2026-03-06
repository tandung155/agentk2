# Multi-Agent Content Architecture – Spec

Tài liệu mô tả kiến trúc luồng tạo nội dung theo multi-agent (LangGraph + LangChain), dùng trong Sprint 01.

## Mục tiêu

- Tách logic tạo nội dung và prompt thành các node trong một graph, dễ bảo trì và mở rộng.
- Cho phép đổi LLM (Gemini, OpenAI, hoặc khác) qua cấu hình, không đổi code agent.

## Thành phần

| Thành phần | Vai trò |
|------------|--------|
| **StateGraph (LangGraph)** | Định nghĩa luồng: các node và cạnh nối tuần tự. |
| **State** | Dữ liệu chung: sheetData, defaultConfig, optimizedContentPrompt, generatedContent, optimizedImagePrompt, imageUrls. |
| **llmFactory** | Trả về instance chat model (LangChain) theo LLM_PROVIDER (gemini / openai). |
| **Nodes** | optimize_content_prompt, generate_article, optimize_image_prompt, generate_images. |
| **imageProvider** | Gọi API tạo ảnh (Gemini hoặc OpenAI) theo IMAGE_PROVIDER. |

## Luồng

```
START
  → optimize_content_prompt  (LLM)
  → generate_article         (LLM)
  → optimize_image_prompt   (LLM)
  → generate_images         (imageProvider, có thể gọi N lần)
  → END
```

Scheduler (hoặc caller) truyền `{ sheetData, defaultConfig }` vào graph; nhận lại state chứa `generatedContent`, `imageUrls` để gửi Telegram.

## Vị trí file (dự kiến)

- `src/config/llmFactory.js` – factory LLM.
- `src/config/imageProvider.js` – (hoặc `src/agents/tools/generateImage.js`) tạo ảnh.
- `src/agents/state.js` hoặc `src/agents/types.js` – state schema.
- `src/agents/contentGraph.js` – định nghĩa và compile graph.
- `src/agents/nodes/*.js` – từng node (optimizeContentPrompt, generateArticle, optimizeImagePrompt, generateImages).

## Tham chiếu

- Kế hoạch chi tiết: [SPRINT_01_DETAILED_PLAN.md](../planning/SPRINT_01_DETAILED_PLAN.md).
- Rule tổ chức tài liệu: `.cursor/rules/document-organization.mdc`.
