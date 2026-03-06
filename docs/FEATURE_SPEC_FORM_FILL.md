# Đặc tả tính năng: Quản lý Form & Điền form từ tài liệu (Telegram)

**Phiên bản:** 1.1  
**Ngày:** 2025  
**Trạng thái:** Đặc tả – chưa triển khai

---

## 1. Tổng quan

Tính năng cho phép **user được phép** (qua Telegram):

1. **Quản lý form**: thêm form mới (upload file Word template), xóa form (chọn từ danh sách).
2. **Yêu cầu điền form**: chọn form → gửi tài liệu nguồn (Word/PDF) → hệ thống trích xuất thông tin, điền vào form, gửi lại file Word đã điền. Nếu thiếu thông tin thì hỏi user bổ sung qua chat đến khi hoàn thành.

**Công nghệ trích xuất thông tin:** Google Cloud Vision OCR (dùng chung hệ sinh thái Google, có thể dùng API key / project với Gemini). Phù hợp tài liệu tiếng Việt.

**Bảo mật & lưu trữ:** Không lưu nội dung chi tiết file user; chỉ lưu hash để kiểm tra trùng; dữ liệu tạm phục vụ điền form tự xóa sau 4 giờ kể từ khi kết thúc luồng xử lý.

---

## 2. Đối tượng sử dụng

- **User được phép**: cùng nhóm với user hiện tại có thể dùng bot (Telegram allowed usernames). Có quyền: thêm/xóa form, yêu cầu điền form, nhận file kết quả và trao đổi bổ sung thông tin.

---

## 3. Luồng nghiệp vụ

### 3.1. Quản lý form (thêm / xóa)

| Bước | Hành động | Hệ thống |
|------|-----------|----------|
| 1 | User nhắn ý “thêm form”, “đăng ký form mới”, “add form” (hoặc tương đương). | Supervisor nhận intent → action `add_form`. |
| 2 | Supervisor yêu cầu user gửi **file Word template** (form mẫu có chỗ trống cần điền) và **tên form** (hoặc nhắn tên form trước, rồi gửi file). | Lưu: file template lên storage, metadata (id, tên form, danh sách placeholder) vào DB. Trả lời user “Đã thêm form [tên].” |
| 3 | User nhắn “xóa form”, “delete form”, “gỡ form”. | Supervisor → action `list_forms` hoặc `delete_form`. |
| 4 | Hệ thống gửi **danh sách form** (ID, tên) – ví dụ inline keyboard. User chọn form cần xóa. | Supervisor → action `delete_form` với form_id. Xóa form khỏi registry và file template (hoặc đánh dấu xóa). Trả lời “Đã xóa form [tên].” |

**Ghi chú:**

- Form mới: hệ thống dùng **Google Cloud Vision OCR** đọc file Word (hoặc export/ảnh trang nếu cần) để nhận diện các **placeholder** (ví dụ `{{tên_khách_hàng}}`, `{{địa_chỉ}}`) và lưu danh sách trường cần điền.
- Template Word được lưu trong storage (Supabase Storage hoặc tương đương); DB chỉ lưu metadata (id, tên, đường dẫn file, danh sách placeholder).

### 3.2. Điền form từ tài liệu user gửi

| Bước | Hành động | Hệ thống |
|------|-----------|----------|
| 1 | User nhắn “điền form”, “fill form”, “điền form giúp tôi” (hoặc tương đương). | Supervisor → action `fill_form`. |
| 2 | Hệ thống gửi **danh sách form** (ID, tên). User chọn form cần điền. | Supervisor ghi nhận form_id, chuyển sang bước “chờ file”. |
| 3 | Supervisor nhắc: “Gửi tài liệu nguồn (Word hoặc PDF): biên bản họp, note, tài liệu… để trích xuất thông tin điền form.” | Chờ user gửi file (document). |
| 4 | User gửi một (hoặc nhiều) file Word/PDF. | Hệ thống tính **hash** file (ví dụ SHA-256). Kiểm tra trong bảng “file đã xử lý” (chỉ lưu hash + thời điểm): nếu **hash trùng** và trong vòng 4h chưa có “user xác nhận xử lý lại” → báo **“File trùng với lần upload trước. Bạn có muốn xử lý lại như tài liệu mới không? (Có / Không)”**. |
| 5a | User chọn **Không** (cancel). | Hủy luồng, không lưu nội dung, trả lời “Đã hủy.” |
| 5b | User chọn **Có** (xử lý như tài liệu mới). | Tiếp tục như upload mới: lưu file tạm, chạy luồng trích xuất + điền form. |
| 5c | Hash **không trùng**. | Lưu file tạm, chạy luồng trích xuất + điền form. |
| 6 | Worker **trích xuất nội dung** từ file user bằng **Google Cloud Vision OCR**. | Text sau OCR được dùng làm nguồn cho bước điền form. Không lưu nội dung chi tiết; chỉ dùng trong bộ nhớ / file tạm phục vụ xử lý. |
| 7 | Worker **điền form**: map thông tin từ text đã OCR vào từng placeholder của form (có thể dùng LLM để chọn/óm tắt nội dung phù hợp từ text dài). Tạo file Word output (template đã thay placeholder). | Nếu **đủ thông tin** cho mọi trường → chuyển bước 9. Nếu **còn trường trống** → chuyển bước 8. |
| 8 | Hệ thống gửi tin nhắn liệt kê **các trường còn trống** và yêu cầu user cung cấp (ví dụ: “Còn thiếu: [Địa chỉ], [Yêu cầu dự án]. Bạn gửi bổ sung qua chat.”). | Chờ user nhắn nội dung bổ sung. Khi có tin nhắn → cập nhật giá trị trường tương ứng (có thể hỏi rõ “Nội dung vừa gửi điền vào trường nào?” nếu cần), lặp lại bước 7/8 đến khi **hoàn thành form**. |
| 9 | Worker hoàn thành file Word đã điền. | Gửi file cho user qua Telegram (`replyWithDocument`). Thông báo "Đã điền xong form [tên]. File đính kèm." File output không được lưu lại. (`replyWithDocument`). Thông báo “Đã điền xong form [tên]. File đính kèm.” |
| 10 | Kết thúc luồng. | **Sau 4 giờ** kể từ khi kết thúc luồng (gửi file xong hoặc user hủy): xóa mọi dữ liệu tạm (file tạm, bản ghi tạm phục vụ điền form). Chỉ **giữ lại hash** file đã xử lý (để kiểm tra trùng lần sau). |

---

## 4. Công nghệ & tích hợp

### 4.1. Trích xuất nội dung: Google Cloud Vision OCR

- **Dùng cho:**  
  - (1) Form mới thêm: đọc template Word để nhận diện placeholder (có thể chuyển trang Word sang ảnh rồi OCR nếu cần).  
  - (2) File user upload (Word/PDF): trích xuất toàn bộ text để phục vụ điền form.
- **Lý do:** Hỗ trợ tốt tiếng Việt, cùng hệ sinh thái Google (có thể dùng chung Google API key / project với Gemini; cần bật Cloud Vision API trong GCP).
- **Lưu ý:** Gemini API key (AI Studio) và Cloud Vision API có thể khác cách cấp (Vision thường dùng API key từ GCP Console hoặc service account). Trong triển khai cần cấu hình đúng (một key GCP dùng cho Vision, hoặc service account nếu cần).

### 4.2. Worker chuyên điền form (Form-fill skill)

- **Skill riêng:** Xây một **worker chuyên trách** (form-fill worker / form-fill skill): nhiệm vụ duy nhất là nhận form template + nguồn dữ liệu (text từ OCR hoặc user bổ sung), điền vào các ô trống của form và **xuất file Word đã điền** gửi cho user. Worker không thay đổi cấu trúc hay layout của template.
- **Template giữ nguyên:** Template Word phải **giống y nguyên** bản user upload (layout, font, bảng, vị trí placeholder). Chỉ **bổ sung nội dung vào chỗ trống** (thay placeholder bằng giá trị); **không được sửa template** (không đổi định dạng, không gộp/ tách ô, không thay đổi cấu trúc trang).
- **Nội dung dài:** Nếu giá trị điền vào **dài quá** so với ô/trang: **xuống dòng và thêm trang** (page break) để chứa hết nội dung, **không** thu nhỏ font, không bóp layout hay thay đổi template. Mục tiêu: form output vẫn là “cùng một template”, chỉ có thêm nội dung trong ô trống và có thể thêm trang mới khi cần.

### 4.3. Telegram

- **Nhận file:** `ctx.message.document` → tải file qua Bot API (getFile + download), xử lý trong bộ nhớ hoặc file tạm.
- **Gửi kết quả:** `ctx.replyWithDocument()` để gửi file Word đã điền.
- **Danh sách form / lựa chọn:** Inline keyboard (nút từng form) hoặc danh sách text.
- **Hỏi “Có/Không” khi file trùng:** Inline keyboard hoặc reply keyboard.

### 4.4. Lưu trữ & bảo mật

| Hạng mục | Cách xử lý |
|----------|------------|
| **File template form** | Lưu trong storage (Supabase Storage hoặc tương đương); DB lưu id, tên, path/key, danh sách placeholder. |
| **File user upload** | **Không** lưu nội dung lâu dài. Chỉ lưu **hash** (SHA-256) + thời điểm (và có thể request_id) để kiểm tra trùng. File thân chỉ tồn tại **tạm** trong luồng xử lý. |
| **File form đã điền (output)** | **Không được lưu lại.** Sau khi gửi cho user qua Telegram thì kết thúc; hệ thống không lưu bản copy file output. |
| **Dữ liệu tạm** | File tạm và mọi dữ liệu trung gian phục vụ điền form (text OCR, giá trị từng trường trong phiên đó) bị **xóa tự động sau 4 giờ** kể từ khi kết thúc luồng (thành công hoặc hủy). |
| **Hash trùng** | Nếu phát hiện hash trùng: báo user “File trùng với lần trước”; hỏi “Xử lý lại như tài liệu mới? (Có/Không)”. Có → chạy như upload mới; Không → cancel, không lưu nội dung. |

---

## 5. Dữ liệu & mô hình (gợi ý)

### 5.1. Form (registry)

- **forms**  
  - id (UUID), name (text), file_path hoặc storage_key (text), placeholders (jsonb: mảng tên trường hoặc key), created_at, updated_at.  
  - (Tùy chọn) created_by_telegram_user_id.

### 5.2. Kiểm tra file trùng (chỉ hash)

- **form_upload_hashes** (hoặc tên tương đương)  
  - id (UUID), file_hash (text, index), processed_at (timestamptz), request_id hoặc conversation_id (để gắn với phiên).  
  - Mục đích: khi user gửi file, tính hash → tra bảng này; nếu có bản ghi trùng (và có thể trong khoảng thời gian gần) thì báo trùng và hỏi Có/Không.

### 5.3. Trạng thái luồng “điền form” (trong phiên)

- Lưu trong **conversation metadata** hoặc bảng **form_fill_sessions** (tạm): form_id, trạng thái (đang chờ file / đang xử lý / chờ bổ sung thông tin / hoàn thành / đã hủy), danh sách trường còn trống, giá trị đã điền (chỉ trong bộ nhớ hoặc bảng tạm có thời gian sống 4h). Sau 4h kể từ khi kết thúc luồng, xóa hoặc làm hết hạn dữ liệu tạm này.

---

## 6. Supervisor & Router (mở rộng)

- **Intent / action mới:**  
  - `add_form`: thêm form (yêu cầu file Word + tên).  
  - `delete_form` / `list_forms`: xóa form (có bước chọn form từ list).  
  - `fill_form`: điền form (chọn form → gửi file → xử lý trùng → trích xuất + điền → hỏi bổ sung nếu thiếu → gửi file).
- **Slot:** form_id, file_id (Telegram), tên form (khi thêm), v.v.
- **Worker mới (Form-fill skill):** Worker chuyên điền form: nhận form_id + file (hoặc file_id), gọi Vision OCR, (có thể gọi LLM để map/óm tắt), điền **đúng vào placeholder** của template (template giữ nguyên, không sửa layout; nội dung dài thì xuống dòng/thêm trang). Trả về file Word đã điền (chỉ gửi user, không lưu) hoặc báo danh sách trường còn trống để Supervisor hỏi user bổ sung.

---

## 7. Ràng buộc phi chức năng

- **Xóa dữ liệu tạm:** Đảm bảo job/cron hoặc logic “kết thúc luồng + 4h” thực sự xóa file tạm và bản ghi tạm; chỉ giữ hash cho kiểm tra trùng.
- **Kích thước file:** Tuân thủ giới hạn upload Telegram và giới hạn API Vision; file quá lớn có thể từ chối hoặc hướng dẫn user gửi file nhỏ hơn.
- **Bảo mật:** Không log nội dung tài liệu user; không lưu nội dung ra storage lâu dài; hash không cho phép khôi phục nội dung.
- **Form output:** File Word đã điền (form final) **không được lưu** trên hệ thống; chỉ gửi cho user qua Telegram rồi kết thúc.
- **Template:** Output phải dùng đúng template gốc (không thay đổi template); chỉ điền chỗ trống; nội dung dài thì xuống dòng/thêm trang.

---

## 8. Tóm tắt luồng chính

1. **Thêm form:** User yêu cầu thêm form → gửi Word template (+ tên) → hệ thống dùng Vision OCR nhận diện placeholder, lưu template và metadata.
2. **Xóa form:** User yêu cầu xóa form → chọn form từ list → hệ thống xóa form và file template.
3. **Điền form:** User yêu cầu điền form → chọn form → gửi file Word/PDF → kiểm tra hash (trùng thì hỏi Có/Không) → Vision OCR trích xuất text → **worker chuyên điền form** điền vào template (template giữ nguyên, chỉ bổ sung nội dung; dài thì xuống dòng/thêm trang) → nếu thiếu trường thì hỏi user bổ sung qua chat đến khi đủ → gửi file Word đã điền cho user (**không lưu** file output) → sau 4h xóa toàn bộ dữ liệu tạm, chỉ giữ hash.

Tài liệu này là đặc tả tính năng; kế hoạch sprint chi tiết xem `sprint_development/planning/SPRINT_03_DETAILED_PLAN.md`.
