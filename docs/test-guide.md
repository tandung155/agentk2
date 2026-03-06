# Hướng dẫn test lưu bài viết lên Google Sheets

## 1. Thiết lập Google Sheets API

Đảm bảo bạn đã hoàn thành các bước trong file `docs/google-sheets-setup.md`:

- Tạo Google Sheet và lấy ID
- Tạo Service Account và tải xuống file JSON có thông tin xác thực
- Cấp quyền Editor cho Service Account
- Thêm các biến môi trường vào `.env.local`:

```
GOOGLE_SHEET_ID=your_google_sheet_id
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project-id.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYour Private Key Here\n-----END PRIVATE KEY-----\n"
```

## 2. Test riêng tính năng Google Sheets

Chạy script test để kiểm tra kết nối và lưu dữ liệu vào Google Sheets:

```bash
node src/test-google-sheets.js
```

Script này sẽ tự động tạo và lưu bài viết mẫu cho nhiều kênh khác nhau (LinkedIn, Facebook, YouTube, TikTok, Instagram, Twitter).

## 3. Test luồng đầy đủ từ Telegram đến LinkedIn và Google Sheets

### 3.1. Khởi động bot Telegram

Khởi động bot Telegram (và scheduler):

```bash
npm run start:bot
```

(Lệnh này chạy `node src/services/telegramService.js` — bot + lịch xử lý prompt từ Google Sheets và lịch tạo bài từ Supabase.)

### 3.2. Tạo bài viết mới trong Telegram

1. Nhắn tin với bot `/posts`
2. Nhập brief hoặc URL cho bài viết
3. Bot sẽ tạo bài viết và gửi vào group để phê duyệt

### 3.3. Phê duyệt bài viết trong group

1. Trong group chứa bài viết mới, reply vào bài viết với lệnh `/approve`
2. Bot sẽ xử lý:
   - Đăng bài viết lên LinkedIn
   - Lưu thông tin bài viết vào Google Sheets với các trường:
     - Date: Ngày đăng
     - Channel: LinkedIn
     - Title: Tiêu đề bài viết
     - Username Approve: Tên người dùng Telegram phê duyệt
     - Link: Đường dẫn đến bài viết LinkedIn

### 3.4. Kiểm tra kết quả

1. Mở Google Sheet của bạn để xem bài viết đã được lưu
2. Kiểm tra link đến bài viết LinkedIn đã đăng
3. Xác nhận các thông tin đã được lưu chính xác

## 4. Xử lý lỗi

Nếu bạn gặp lỗi, hãy kiểm tra:

1. **Lỗi xác thực Google Sheets**:
   - Kiểm tra các biến môi trường đã đúng chưa
   - Đảm bảo Service Account có quyền Editor cho Google Sheet
   - Kiểm tra định dạng private key có dấu `\n` giữa các dòng

2. **Lỗi từ Telegram Bot**:
   - Kiểm tra lệnh `/approve` được gửi dạng reply đúng tin nhắn
   - Xác nhận người dùng Telegram có trong danh sách `TELEGRAM_ALLOWED_USERNAMES`

3. **Lỗi khi đăng LinkedIn**:
   - Kiểm tra access token LinkedIn còn hiệu lực
   - Xác nhận đã thiết lập đúng `LINKEDIN_ORGANIZATION_ID`

## 5. Tùy chỉnh

Bạn có thể tùy chỉnh cấu trúc dữ liệu lưu trong Google Sheets bằng cách chỉnh sửa các file sau:

1. `src/services/googleSheetsService.js`: Thay đổi cấu trúc sheet và định dạng dữ liệu
2. `src/services/telegramService.js`: Thay đổi dữ liệu được truyền cho googleSheetsService

## 6. Mở rộng cho các kênh khác

Để thêm kênh mạng xã hội khác (Facebook, YouTube, TikTok, v.v.):

1. Tạo service mới cho kênh đó (tương tự như linkedinService)
2. Cập nhật telegramService để xử lý kênh mới
3. Thêm logic để lưu vào Google Sheets với Channel tương ứng 