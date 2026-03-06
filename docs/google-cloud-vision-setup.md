# Hướng dẫn tạo API key cho Google Cloud Vision

Dự án dùng **Cloud Vision API** (DOCUMENT_TEXT_DETECTION) để trích xuất chữ từ ảnh/PDF trong tính năng Form (Sprint 03). Bạn có thể dùng **API key** (đơn giản) hoặc **Service Account** (phù hợp production).

---

## Cách 1: Dùng API key (nhanh, dev/test)

### Bước 1: Tạo hoặc chọn project GCP

1. Vào [Google Cloud Console](https://console.cloud.google.com/).
2. Chọn project có sẵn hoặc **Create Project** → đặt tên → Create.

### Bước 2: Bật Cloud Vision API

1. Vào **APIs & Services** → **Library** (hoặc tìm "Vision API").
2. Tìm **Cloud Vision API** → bấm **Enable**.
3. Nếu được hỏi, bật **Billing** cho project (Vision API có free tier).

### Bước 3: Tạo API key

1. Vào **APIs & Services** → **Credentials**.
2. Bấm **+ Create Credentials** → **API key**.
3. Key sẽ hiện ra; có thể **Copy** và **Restrict key** (khuyến nghị):
   - **Application restrictions**: None (hoặc IP/HTTP referer nếu bạn biết môi trường gọi).
   - **API restrictions**: Chọn **Restrict key** → chỉ chọn **Cloud Vision API**.

### Bước 4: Cấu hình trong project

Thêm vào `.env.local` (hoặc `.env`):

```env
GOOGLE_CLOUD_VISION_API_KEY=AIzaSy...your_key_here
```

Nếu bạn đã dùng **Gemini API** cùng project GCP, có thể thử dùng chung key (một số project cho phép):

```env
# Có thể dùng chung key Gemini (cùng GCP project đã bật Vision API)
GEMINI_API_KEY=your_gemini_key
# visionOcrService sẽ fallback sang GEMINI_API_KEY nếu không có GOOGLE_CLOUD_VISION_API_KEY
```

---

## Cách 2: Dùng Service Account (production)

1. **APIs & Services** → **Credentials** → **Create Credentials** → **Service account**.
2. Đặt tên → **Create and Continue** → (tuỳ chọn) gán role **Cloud Vision API User** → Done.
3. Vào service account vừa tạo → **Keys** → **Add Key** → **Create new key** → **JSON** → tải file JSON.
4. Trên máy chạy app, đặt biến môi trường trỏ tới file JSON:

   ```env
   GOOGLE_APPLICATION_CREDENTIALS=/path/to/your-service-account.json
   ```

5. Code hiện tại trong `visionOcrService.js` đang dùng **API key** (query `?key=...`). Để dùng Service Account bạn cần dùng thư viện `@google-cloud/vision` với Application Default Credentials (ADC) thay vì gọi REST bằng key. Nếu cần, có thể mở rộng service để hỗ trợ cả hai.

---

## Kiểm tra

- Chạy script test (cần có file ảnh hoặc PDF):

  ```bash
  npm run test:vision -- path/to/your-image.png
  ```

- Nếu thiếu key hoặc API chưa bật, sẽ báo lỗi dạng: `GOOGLE_CLOUD_VISION_API_KEY cần thiết` hoặc `Vision API error: 403`.

---

## Tài liệu tham khảo

- [Cloud Vision API – Before you begin](https://cloud.google.com/vision/docs/before-you-begin)
- [Tạo và quản lý API key](https://cloud.google.com/api-keys/docs/create-manage-api-keys)
- [Vision API – Authentication](https://cloud.google.com/vision/docs/authentication)
