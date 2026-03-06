# Hướng dẫn sử dụng tính năng tạo bài viết từ Google Sheets

## Giới thiệu

Hệ thống tự động tạo bài viết từ Google Sheets với hai sheet trong **cùng một file** Google Sheet:

1. **Content Prompts** — Nơi bạn điền prompt (chủ đề, yêu cầu nội dung, style, kênh, ngôn ngữ, số hình, style hình). Scheduler lấy các dòng có **Status trống** để xử lý tuần tự.
2. **Published Posts** — Báo cáo bài đã đăng: Date, Channel, Title, Username Approve, Link (LinkedIn + Facebook). Khi bài được approve, hệ thống thêm dòng mới vào đây và cập nhật PostURL/ApprovedBy/ProcessedDate vào sheet Content Prompts.

## Cấu trúc sheet Content Prompts (nguồn prompt)

| Date | ScheduledDate | Status | Topic | ContentPrompt | Style | Channel | Language | ImageCount | ImageStyle | ApprovedBy | ProcessedDate | PostURL |
|------|---------------|--------|-------|---------------|-------|---------|----------|------------|------------|------------|-------------|--------------|---------|
| (tự điền) | (tự điền) | *(để trống = chờ xử lý)* | Chủ đề bài | Yêu cầu nội dung | Văn phong | Linkedin, Facebook | EN / VN | 1, 2, 3... | Mô tả style hình | (sau duyệt) | (sau duyệt) | (sau duyệt) |

### Mô tả cột

- **Date, ScheduledDate**: Tự điền khi xử lý / sau khi duyệt.
- **Status**: Để **trống** = dòng chờ scheduler lấy. Giá trị: `processing`, `processed`, `error`.
- **Topic**: Chủ đề bài viết.
- **ContentPrompt**: Yêu cầu cụ thể về nội dung (độ dài, cấu trúc, emoji, v.v.).
- **Style**: Phong cách viết (vd: kinh doanh, chuyên nghiệp).
- **Channel**: Kênh đăng, vd: `Linkedin`, `Facebook` hoặc `Linkedin, Facebook`.
- **Language**: Ngôn ngữ bài viết, vd: `EN`, `VN`.
- **ImageCount**: Số lượng hình (1, 2, 3...). Hệ thống tạo đủ số hình theo giá trị này.
- **ImageStyle**: Mô tả phong cách hình (vd: Human, Business connection).
- **ApprovedBy, ProcessedDate, PostURL**: Được điền sau khi bài được approve; PostURL gồm link LinkedIn và Facebook (mỗi link một dòng).

## Cấu trúc sheet Published Posts (báo cáo)

Header: PromptID, Date, Topic, ContentPrompt, Style, Channel, Language, ImageCount, ImageStyle, Status, Username Approve, Link, RejectReason.

- Khi bài được **approve**, hệ thống **thêm một dòng mới** với Date, Channel, Title, Username Approve, Link (LinkedIn và Facebook, mỗi kênh một dòng trong cột Link).
- Sheet này dùng để xem lịch sử bài đã đăng; script test (`testFullFlow.js`) có thể dùng sheet này làm nguồn prompt (dòng chưa có PromptID).

## Cài đặt biến môi trường

Trong `.env` hoặc `.env.local`:

```
GOOGLE_SHEET_ID="id_file_google_sheet"
PROMPT_SHEET_ID="id_file_google_sheet"
GOOGLE_SERVICE_ACCOUNT_EMAIL="..."
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
PROMPT_SCHEDULE_TIME="10:00"
```

- Dùng **cùng một ID** cho cả hai sheet (cùng file).
- Nếu sheet **Content Prompts** chưa tồn tại, lần chạy đầu hệ thống sẽ tạo sheet và header.

## Quy trình hoạt động

1. Bạn thêm dòng mới vào sheet **Content Prompts**, điền Topic, ContentPrompt, Style, Channel, Language, ImageCount, ImageStyle; **để trống Status**.
2. Đúng giờ `PROMPT_SCHEDULE_TIME`, scheduler:
   - Lấy tất cả dòng có Status trống (theo thứ tự trong sheet).
   - Với mỗi dòng: đặt Status = `processing` → GPT (PromptOptimizer) tạo prompt nội dung + prompt hình ảnh → ContentGenerator tạo bài → tạo hình (theo ImageCount, model gpt-image-1) → gửi vào group Telegram.
   - Sau khi gửi, đặt Status = `processed` (hoặc `error` nếu lỗi).
3. Trong Telegram, admin reply `/approve` (hoặc `/approvelinkedin`, `/approvefacebook`) vào tin nhắn bài viết.
4. Hệ thống đăng lên LinkedIn/Facebook, thêm dòng báo cáo vào **Published Posts** và cập nhật **Content Prompts** (ApprovedBy, ProcessedDate, PostURL — mỗi kênh một dòng).

## Test

- Chạy bot kèm scheduler: `npm run start:bot`.
- Test đọc/ghi sheet Content Prompts: `node src/scripts/testPromptSheet.js process | add | get | all | help`.
- Test luồng đầy đủ (kết nối sheet, lấy prompt, tạo bài, gửi Telegram): `node src/scripts/testFullFlow.js` (cần sheet có header và dữ liệu phù hợp).
