# Hướng dẫn thiết lập Google Sheets API

Để sử dụng chức năng lưu trữ bài viết vào Google Sheets, bạn cần thực hiện các bước sau:

## 1. Tạo Google Sheets

1. Đăng nhập vào tài khoản Google của bạn
2. Truy cập [Google Sheets](https://sheets.google.com)
3. Tạo một bảng tính mới
4. Lưu lại ID của bảng tính từ URL (phần giữa `https://docs.google.com/spreadsheets/d/` và `/edit`)

109zNbtRQndyRl2GLXPY_B5-yNwWwHZ0Q41hEj-HhD4w

## 2. Tạo Service Account cho Google API

1. Truy cập [Google Cloud Console](https://console.cloud.google.com/)
2. Tạo một dự án mới (hoặc sử dụng dự án hiện có)
3. Bật Google Sheets API cho dự án
4. Tạo một Service Account:
   - Đi đến "IAM & Admin" > "Service Accounts"
   - Nhấp vào "Create Service Account"
   - Nhập tên và mô tả cho Service Account
   - Nhấp vào "Create"
   - Chọn vai trò "Editor" (hoặc vai trò phù hợp khác)
   - Nhấp vào "Continue" và "Done"
5. Tạo khóa cho Service Account:
   - Nhấp vào Service Account vừa tạo
   - Đi đến tab "Keys"
   - Nhấp vào "Add Key" > "Create new key"
   - Chọn định dạng "JSON" và nhấp vào "Create"
   - Tệp JSON sẽ được tải xuống tự động
   - Lưu tệp này an toàn, vì nó chứa thông tin xác thực

## 3. Cấp quyền truy cập vào Google Sheets

1. Mở Google Sheets đã tạo ở bước 1
2. Nhấp vào nút "Share" ở góc trên bên phải
3. Thêm địa chỉ email của Service Account (có trong tệp JSON vừa tải xuống, trường `client_email`)
4. Cấp quyền "Editor"
5. Nhấp vào "Send" (bỏ qua thông báo nếu có)

## 4. Cập nhật file .env

Thêm các biến môi trường sau vào file .env của dự án:

```
GOOGLE_SHEET_ID=your_google_sheet_id
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project-id.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYour Private Key Here\n-----END PRIVATE KEY-----\n"
```

Thay thế các giá trị với thông tin của bạn:
- `your_google_sheet_id`: ID của Google Sheets từ bước 1
- `your-service-account@project-id.iam.gserviceaccount.com`: Email của Service Account từ tệp JSON
- `Your Private Key Here`: Nội dung của trường `private_key` từ tệp JSON (giữ nguyên các ký tự '\n')

## Lưu ý

- Đảm bảo khóa riêng tư được đặt trong dấu ngoặc kép và giữ nguyên các ký tự xuống dòng (`\n`)
- Không chia sẻ thông tin xác thực Service Account với người khác
- Kiểm tra quyền truy cập đúng cho Service Account (ít nhất là quyền Editor)
- Nếu gặp lỗi "Missing required param: spreadsheetId", hãy kiểm tra lại ID của Google Sheets
- Nếu gặp lỗi xác thực, hãy kiểm tra lại thông tin Service Account 