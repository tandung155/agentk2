# Phase 1 Plan – Multi-Agent & Gemini

Phase 1 gồm Sprint 01: chuyển luồng tạo nội dung sang kiến trúc multi-agent (LangGraph + LangChain) và dùng Gemini làm LLM mặc định.

## Phạm vi Phase 1

- Triển khai content graph (LangGraph) với 4 node: optimize content prompt → generate article → optimize image prompt → generate images.
- LLM có thể cấu hình (llmFactory): mặc định Gemini, có thể chuyển sang OpenAI qua env.
- Tích hợp graph vào scheduler; giữ tương thích Telegram / Google Sheets.

## Sprint thuộc Phase 1

| Sprint | Kế hoạch chi tiết | Trạng thái |
|--------|--------------------|------------|
| Sprint 01 | [SPRINT_01_DETAILED_PLAN.md](SPRINT_01_DETAILED_PLAN.md) | Planning |

## Kết quả mong đợi sau Phase 1

- Scheduler gọi một lần invoke content graph thay vì gọi trực tiếp promptOptimizer và contentGenerator.
- Đổi model/provider (Gemini ↔ OpenAI) qua biến môi trường, không sửa code logic.
- Tài liệu kiến trúc: `sprint_development/architecture/MULTI_AGENT_CONTENT_ARCHITECTURE.md`.
