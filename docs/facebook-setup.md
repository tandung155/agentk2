# Hướng dẫn thiết lập Facebook API

## 1. Chuẩn bị Facebook Developer Account

1. Truy cập [Facebook for Developers](https://developers.facebook.com/) và đăng nhập
2. Tạo một ứng dụng mới từ Dashboard (Choose "Business" type)
3. Thêm "Facebook Login" và "Pages API" vào ứng dụng

## 2. Lấy Access Token

1. Đi tới [Facebook Graph API Explorer](https://developers.facebook.com/tools/explorer/)
2. Chọn ứng dụng của bạn từ dropdown
3. Chọn Page đích từ dropdown "User or Page"
4. Yêu cầu các quyền:
   - `pages_read_engagement` (Bắt buộc)
   - `pages_manage_posts` (Bắt buộc)
   - `pages_show_list`
   - `pages_manage_metadata`
   - `public_profile`
   
   **Lưu ý**: Quyền `publish_actions` đã bị loại bỏ bởi Facebook, không cần yêu cầu

5. **Quan trọng**: Lấy Page Access Token thay vì User Access Token
   - Chọn ứng dụng của bạn trong Graph Explorer
   - Gửi GET request đến `/me/accounts`
   - Tìm Page của bạn trong danh sách kết quả
   - Sao chép giá trị `access_token` của Page đó
   
6. Chuyển đổi sang Long-lived Access Token:
   - Đi tới [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken/)
   - Nhập Page Access Token
   - Nhấn "Extend Access Token"

## 3. Đảm bảo quyền quản trị

1. Kiểm tra quyền quản trị Page
   - Bạn phải là Admin của Page
   - Không phải vai trò Editor hoặc Moderator

2. Xác minh quyền của Page Access Token
   - Sử dụng endpoint: `https://graph.facebook.com/v19.0/debug_token?input_token=YOUR_PAGE_TOKEN&access_token=YOUR_PAGE_TOKEN`
   - Kiểm tra quyền trong kết quả trả về

## 4. Cập nhật file .env.local

Thêm những dòng sau vào file `.env.local`:

```
# Facebook Configuration
FACEBOOK_ACCESS_TOKEN=your_facebook_page_access_token
FACEBOOK_PAGE_ID=your_facebook_page_id
```

Thay thế các giá trị với:
- `your_facebook_page_access_token`: Access token của Page đã lấy ở bước 2 (không phải User Access Token)
- `your_facebook_page_id`: ID của Page đã lấy ở bước 3

## 5. Xử lý lỗi phổ biến

### Lỗi: "Unpublished posts must be posted to a page as the page itself"
- **Nguyên nhân**: Sử dụng User Access Token thay vì Page Access Token
- **Giải pháp**: Đảm bảo bạn đang sử dụng Page Access Token. Để lấy Page Access Token:
  1. Sử dụng Graph API Explorer để gọi `/me/accounts`
  2. Lấy token từ Page muốn sử dụng trong kết quả trả về

### Lỗi: "publish_actions are not available. It has been deprecated"
- **Nguyên nhân**: Facebook đã loại bỏ quyền `publish_actions`
- **Giải pháp**: Sử dụng Feed API với Page Access Token và quyền `pages_manage_posts`, đừng cố gắng sử dụng phương thức đăng bài dựa trên quyền đã bị loại bỏ

### Lỗi: "requires both pages_read_engagement and pages_manage_posts as an admin"
- **Nguyên nhân**: Thiếu quyền hoặc không phải admin của Page
- **Giải pháp**: 
  1. Đảm bảo bạn có đủ hai quyền `pages_read_engagement` và `pages_manage_posts`
  2. Kiểm tra vai trò của bạn trong Page (phải là admin)

## 6. Thử nghiệm API

Để kiểm tra kết nối với Facebook API, bạn có thể chạy script test:

```bash
node test-facebook.js
```

Nếu gặp lỗi, kiểm tra lại các quyền và access token của bạn. 