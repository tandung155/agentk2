# Tính năng kết hợp prompt từ nhiều nguồn (PromptOptimizer)

## Giới thiệu

Hệ thống dùng **PromptOptimizer** (GPT) để gộp hai nguồn khi tạo prompt cuối cùng:

1. **Google Sheets (Content Prompts)** — Topic, ContentPrompt, Style, Channel, Language, ImageCount, ImageStyle (ưu tiên cao).
2. **Cấu hình trong code** (`src/config/promptDefaults.js`) — Ngôn ngữ mặc định, độ dài, văn phong, cấu trúc, chất lượng; cho hình: số lượng mặc định, kích thước, style, màu thương hiệu.

Prompt cuối cùng cho **nội dung** và cho **hình ảnh** đều do GPT tạo, đảm bảo ưu tiên thiết lập người dùng (vd: Language, ImageCount), phần còn lại bù từ default.

## Cấu trúc sheet Content Prompts (các cột dùng cho prompt)

| Topic | ContentPrompt | Style | Channel | Language | ImageCount | ImageStyle |
|-------|---------------|-------|---------|----------|------------|------------|
| Chủ đề | Yêu cầu nội dung | Văn phong | Linkedin, Facebook | EN / VN | 1, 2, 3 | Mô tả style hình |

- **Language**: Ví dụ `VN` → bài tiếng Việt; `EN` hoặc trống → dùng mặc định (English US).
- **ImageCount**: Số hình cần tạo; GPT và luồng tạo ảnh tôn trọng giá trị này.

## Cấu hình mặc định trong code

File `src/config/promptDefaults.js`:

- **content**: language, wordCount (theo channel), style (theo channel), structure (theo channel), quality.
- **image**: count, size (theo channel), style, quality, brandColors.

PromptOptimizer đưa cả dữ liệu sheet và default này vào GPT để ra prompt nội dung và prompt hình ảnh cuối cùng.

## Quy trình kết hợp prompt (trong scheduler)

1. Lấy một dòng chưa xử lý từ sheet **Content Prompts** (Status trống).
2. **PromptOptimizer.optimizeContentPrompt(sheetData, promptDefaults)**  
   → GPT gộp Topic, ContentPrompt, Style, Channel, Language với default → **prompt nội dung** (có yêu cầu format JSON: title, content, summary, imagePrompt).
3. **ContentGenerator.generateArticle(...)** dùng prompt nội dung đó để tạo bài (JSON).
4. **PromptOptimizer.optimizeImagePrompt(sheetData, promptDefaults, generatedContent)**  
   → GPT gộp Topic, ImageStyle, ImageCount, nội dung bài (title, summary, imagePrompt) với default → **prompt hình ảnh**.
5. **ContentGenerator.generateImage(...)** gọi theo **ImageCount** lần (model gpt-image-1).
6. Gửi bài + danh sách hình vào Telegram để duyệt.

## Tùy chỉnh

- **Sheet**: Thêm/sửa dòng trong Content Prompts; để trống Status để dòng được scheduler lấy.
- **Mặc định**: Sửa `src/config/promptDefaults.js` để đổi ngôn ngữ, độ dài, style, cấu trúc, tham số hình ảnh khi user không điền.

## Lưu ý

- Trong code không còn `promptBuilder.js`; toàn bộ gộp prompt do **PromptOptimizer** (GPT) đảm nhiệm.
- Prompt hình ảnh được tối ưu sau khi đã có nội dung bài (generatedContent) để hình bám sát bài viết.
