# Sprint 03: Quản lý Form & Điền form từ tài liệu (Form-fill skill)

## Sprint meta

| Mục | Giá trị |
|-----|--------|
| **Tên** | Form registry, Form-fill worker (skill), Google Cloud Vision OCR, Telegram add/delete/fill form |
| **Mục tiêu** | (1) User được phép thêm/xóa form qua Telegram; (2) User yêu cầu điền form → chọn form → gửi tài liệu (Word/PDF) → trích xuất bằng Vision OCR → worker chuyên điền form (template giữ nguyên, chỉ điền chỗ trống; dài thì xuống dòng/thêm trang) → gửi file Word đã điền cho user (không lưu output); (3) Hash file để kiểm tra trùng; xóa dữ liệu tạm sau 4h; thiếu trường thì hỏi user bổ sung qua chat. |
| **Đặc tả** | [docs/FEATURE_SPEC_FORM_FILL.md](../../docs/FEATURE_SPEC_FORM_FILL.md) |
| **Thời lượng** | 1 sprint (khuyến nghị 2–3 tuần) |
| **Ngày bắt đầu** | 2025-06-04 |
| **Ngày kết thúc** | 2025-06-04 |
| **Trạng thái** | Hoàn thành |

---

## Kiến trúc hướng tới

- **Supervisor** (hiện có): Mở rộng intent/action → `add_form`, `delete_form` / `list_forms`, `fill_form`. Thu thập slot (form_id, file, tên form khi thêm); khi fill_form thiếu trường → reply_only hỏi user bổ sung.
- **Router** (hiện có): Map action mới → gọi **formRepository** / **formStorage**, **formFillWorker** (skill riêng).
- **Form-fill worker (skill)**: Worker chuyên trách: nhận form template + nguồn text (OCR từ file user), điền placeholder (template giữ nguyên; nội dung dài → xuống dòng/thêm trang), trả file Word buffer (không lưu). Trích xuất text bằng **Google Cloud Vision OCR** (Word/PDF → ảnh nếu cần → OCR).
- **Storage**: Form template lưu Supabase Storage; metadata (forms, form_upload_hashes) trong Supabase. File user và output chỉ tạm; sau 4h xóa tạm, giữ hash.

---

## Phạm vi (Scope)

### User stories

| ID | Story | Ưu tiên |
|----|--------|--------|
| S1 | User được phép thêm form: nhắn ý “thêm form” → gửi file Word template + tên → hệ thống lưu template và nhận diện placeholder (Vision OCR), trả lời “Đã thêm form [tên].” | P0 |
| S2 | User được phép xóa form: nhắn “xóa form” → chọn form từ list (inline keyboard) → hệ thống xóa form và file template. | P0 |
| S3 | User yêu cầu điền form: nhắn “điền form” → chọn form → gửi tài liệu (Word/PDF) → kiểm tra hash trùng (nếu trùng hỏi Có/Không) → Vision OCR trích xuất → form-fill worker điền form (template giữ nguyên; dài thì xuống dòng/thêm trang) → gửi file Word đã điền cho user (không lưu output). | P0 |
| S4 | Nếu không trích xuất đủ thông tin (còn trường trống): hệ thống liệt kê trường còn trống, hỏi user bổ sung qua Telegram chat; lặp đến khi hoàn thành form rồi gửi file. | P0 |
| S5 | File user chỉ lưu hash (kiểm tra trùng); dữ liệu tạm (file tạm, session điền form) tự xóa sau 4 giờ kể từ khi kết thúc luồng. | P0 |

### Out of scope (sprint này)

- Dashboard web quản lý form (chỉ Telegram).
- Form output lưu lâu dài (chỉ gửi user, không lưu).
- Thay đổi template (font, layout) khi điền; chỉ điền chỗ trống, dài thì xuống dòng/thêm trang.

---

## Tasks kỹ thuật

### Phase 0: Chuẩn bị – Google Cloud Vision & env

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T0.1 | **Cấu hình Google Cloud Vision API**: Bật Cloud Vision API trong GCP project (hoặc dùng API key từ GCP Console). Document biến env GOOGLE_CLOUD_VISION_API_KEY hoặc GOOGLE_APPLICATION_CREDENTIALS (service account). Kiểm tra có thể gọi Vision OCR từ Node (vd @google-cloud/vision). | GCP Console, `.env.example`, `docs/` | S | - |
| T0.2 | **Service/helper Vision OCR**: Tạo module nhận buffer (ảnh/PDF trang) → gọi Vision API document text detection → trả text. Hàm dùng chung cho: (1) đọc form template để nhận diện placeholder, (2) trích xuất text từ file user upload. Xử lý Word: có thể convert .docx trang sang ảnh (vd pdf-lib hoặc docx → pdf → ảnh) rồi OCR. | `src/services/visionOcrService.js` hoặc `src/skills/formFill/visionOcr.js` | M | T0.1 |

### Phase 1: Database & Storage – Form registry, hash

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T1.1 | **Bảng `forms`**: id (UUID), name (text), storage_key (text), placeholders (jsonb array), created_at, updated_at, created_by_telegram_user_id (nullable). Migration Supabase. | `supabase/migrations/YYYYMMDD_sprint03_forms.sql` | S | - |
| T1.2 | **Bảng `form_upload_hashes`**: id (UUID), file_hash (text, index), processed_at (timestamptz), conversation_id (nullable). Để kiểm tra file trùng khi user gửi tài liệu điền form. | Cùng migration | S | - |
| T1.3 | **Supabase Storage bucket** (vd `form-templates`): policy upload/read cho service role. Form template lưu với key có thể là `{form_id}.docx` hoặc path tương tự. | Supabase Dashboard hoặc migration storage | S | T1.1 |
| T1.4 | **FormRepository**: create(form), getById(id), listAll(), delete(id). FormStorage (hoặc dùng Supabase storage client): uploadTemplate(formId, buffer), getTemplate(formId), deleteTemplate(formId). | `src/repositories/formRepository.js`, `src/services/formStorage.js` hoặc tương đương | M | T1.1, T1.3 |

### Phase 2: Form-fill worker (skill)

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T2.1 | **Form-fill skill – đọc template & placeholder**: Load template Word từ storage; dùng Vision OCR (hoặc thư viện đọc .docx) để nhận diện placeholder dạng `{{key}}`. Trả về danh sách key cần điền. (Khi thêm form mới cũng dùng bước này để lưu placeholders vào DB.) | `src/skills/formFill/parseTemplate.js` hoặc trong formFillWorker | M | T0.2, T1.4 |
| T2.2 | **Form-fill skill – điền và xuất Word**: Nhận template buffer + object { key: value }. Thay thế từng placeholder bằng giá trị; **không sửa layout/template**. Nội dung dài: xuống dòng, thêm page break nếu cần (thư viện docx/docx-templates). Xuất buffer .docx. | `src/skills/formFill/fillTemplate.js` | L | T2.1 |
| T2.3 | **Form-fill worker – orchestration**: Nhận (form_id, file user buffer, mime type). (1) Lấy template + placeholders từ FormRepository/Storage. (2) Trích xuất text từ file user bằng Vision OCR (Word/PDF → ảnh từng trang nếu cần → OCR). (3) Map text vào từng placeholder (có thể dùng LLM để chọn/óm tắt). (4) Gọi fillTemplate → buffer output. (5) Trả { success, outputBuffer, missingFields[] }. Không lưu output. | `src/skills/formFill/formFillWorker.js` | L | T0.2, T2.1, T2.2 |
| T2.4 | **Xử lý thiếu trường**: Nếu missingFields.length > 0, trả về danh sách tên trường thiếu; Supervisor/Router sẽ hỏi user bổ sung. Khi user gửi thêm nội dung, gắn vào trường còn trống (theo thứ tự hoặc hỏi “điền vào trường nào”) → gọi lại worker với values bổ sung. | Cùng formFillWorker + conversation state | M | T2.3 |

### Phase 3: Supervisor & Router mở rộng

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T3.1 | **Schema Supervisor**: Thêm action `add_form`, `delete_form`, `list_forms`, `fill_form`. Slot: form_id, form_name, file_id (Telegram), confirm_duplicate (bool). Cập nhật parseSupervisorOutput và prompt. | `src/supervisor/schema.js`, `src/supervisor/prompts.js` | M | - |
| T3.2 | **Prompt Supervisor**: Mô tả intent thêm form (yêu cầu gửi file Word + tên), xóa form (chọn từ list), điền form (chọn form → gửi tài liệu). Khi fill_form thiếu thông tin (missing fields) → reply_only với nội dung hỏi user bổ sung từng trường. | `src/supervisor/prompts.js` | S | T3.1 |
| T3.3 | **Router**: Xử lý add_form → nhận file + tên từ slot/context, upload template, parse placeholder (Vision OCR), lưu forms + storage; trả messageForUser. delete_form → FormRepository.delete, FormStorage.deleteTemplate; list_forms → FormRepository.listAll, format list. fill_form → kiểm tra hash (form_upload_hashes), nếu trùng và chưa confirm → reply hỏi Có/Không; nếu không trùng hoặc Có → tải file user, gọi formFillWorker; nếu thiếu trường → reply liệt kê trường thiếu; nếu đủ → gửi file qua ctx.replyWithDocument(buffer), không lưu output. | `src/services/supervisorRouter.js` | L | T1.4, T2.3, T3.1 |

### Phase 4: Telegram – document, inline keyboard, luồng form

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T4.1 | **Nhận document message**: Trong bot.on('message') hoặc bot.on('document'), khi user gửi file (Word/PDF): nếu đang trong luồng add_form → lưu file tạm, yêu cầu tên form (hoặc ngược lại). Nếu đang trong luồng fill_form (đã chọn form) → tính hash file, kiểm tra form_upload_hashes; gửi file buffer sang Router/formFillWorker. Tải file qua bot.telegram.getFile + download. | `src/services/telegramService.js` | M | T3.3 |
| T4.2 | **Inline keyboard – danh sách form**: Khi list_forms hoặc khi cần chọn form (fill_form, delete_form): gửi message kèm InlineKeyboard với callback_data chứa form_id (vd `form_select:uuid`). Xử lý bot.on('callback_query') → cập nhật conversation state (form_id đã chọn), tiếp tục luồng (vd “Gửi tài liệu điền form” hoặc “Đã xóa form”). | Cùng telegramService | M | T3.3 |
| T4.3 | **Hash trùng – hỏi Có/Không**: Khi hash trùng: gửi message “File trùng với lần upload trước. Xử lý lại như tài liệu mới?” với InlineKeyboard [Có] [Không]. Callback Có → ghi nhận confirm, chạy luồng fill như bình thường; Không → hủy, xóa state. | Cùng telegramService | S | T4.1 |
| T4.4 | **Conversation state cho form**: Lưu trong conversation metadata hoặc form_fill_sessions (tạm): waiting_form_choice | waiting_form_file | waiting_form_name | processing | waiting_supplement (missingFields). Router/Supervisor đọc state để biết bước hiện tại và slot cần thu thập. | conversationRepository.updateConversation metadata hoặc bảng form_fill_sessions | M | T3.3 |

### Phase 5: Xóa dữ liệu tạm sau 4h

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T5.1 | **Bảng/session tạm**: Nếu dùng bảng form_fill_sessions (file_path_temp, expires_at): khi kết thúc luồng (gửi xong file hoặc cancel) set expires_at = now() + 4h. Job/cron chạy định kỳ (vd mỗi giờ): xóa bản ghi có expires_at < now(), xóa file tạm trên disk/storage tương ứng. Chỉ giữ form_upload_hashes (hash + processed_at). | `src/jobs/cleanupFormTemp.js` hoặc trong scheduler | M | T1.2, T4.4 |
| T5.2 | **Không lưu form output**: Đảm bảo sau khi ctx.replyWithDocument(outputBuffer) không ghi output vào storage hoặc DB. Buffer chỉ tồn tại trong bộ nhớ đến khi gửi xong. | Router / telegramService | S | T3.3 |

### Phase 6: Kiểm thử & tài liệu

| Task ID | Mô tả | File/Service | Ước lượng | Phụ thuộc |
|---------|--------|---------------|-----------|-----------|
| T6.1 | **Script test Vision OCR**: Gọi visionOcrService với file mẫu (ảnh/PDF), in ra text. | `src/scripts/testVisionOcr.js` | S | T0.2 |
| T6.2 | **Script test form-fill worker**: Template mẫu có placeholder; object values; gọi fillTemplate → kiểm tra output .docx có đúng placeholder được thay, template không đổi. | `src/scripts/testFormFillWorker.js` | S | T2.2, T2.3 |
| T6.3 | **E2E (checklist)**: (1) Thêm form (gửi Word + tên) → bot trả “Đã thêm form”. (2) Điền form: chọn form, gửi PDF/Word → bot trả file Word đã điền (không lưu). (3) Gửi lại cùng file → báo trùng, hỏi Có/Không. (4) Thiếu trường → bot hỏi bổ sung → user gửi → bot gửi file hoàn chỉnh. (5) Xóa form → chọn form → bot trả “Đã xóa”. | Manual / checklist | M | T4.1–T4.4 |
| T6.4 | **Cập nhật README / docs**: Mô tả tính năng form (thêm/xóa/điền), env Vision API, form-fill skill, chính sách không lưu output và xóa tạm 4h. | README.md, docs/FEATURE_SPEC_FORM_FILL.md | S | Toàn bộ |
| T6.5 | **Sprint Memory**: Cập nhật Entities, Relationships, Observations cuối file plan. | File plan này | S | Toàn bộ |

---

## Sơ đồ luồng (tham khảo)

```
Thêm form:
  User "thêm form" → Supervisor add_form → "Gửi file Word template + tên form"
  → User gửi document + text (tên) → Router: upload storage, Vision OCR parse placeholder, FormRepository.create
  → "Đã thêm form [tên]."

Xóa form:
  User "xóa form" → Supervisor delete_form → list_forms → InlineKeyboard form list
  → User chọn → Router: FormRepository.delete, FormStorage.delete → "Đã xóa form."

Điền form:
  User "điền form" → Supervisor fill_form → list_forms → InlineKeyboard
  → User chọn form → "Gửi tài liệu (Word/PDF)"
  → User gửi file → hash → nếu trùng: "File trùng. Xử lý lại? Có/Không" → Có/không
  → FormFillWorker: Vision OCR file user, fillTemplate(template, values), missingFields?
  → Nếu thiếu: "Còn thiếu: [A], [B]. Gửi bổ sung." → User gửi → bổ sung values → lặp
  → Đủ → ctx.replyWithDocument(outputBuffer), không lưu output
  → Sau 4h: cleanup temp, giữ hash
```

---

## Acceptance criteria

- **AC1** User thêm form qua Telegram (gửi Word template + tên); hệ thống lưu template và placeholders (Vision OCR); trả lời “Đã thêm form [tên].”
- **AC2** User xóa form qua Telegram (chọn form từ list); hệ thống xóa form và file template.
- **AC3** User điền form: chọn form → gửi tài liệu → trùng hash thì hỏi Có/Không; không trùng hoặc Có → OCR → form-fill worker điền (template giữ nguyên; dài thì xuống dòng/thêm trang) → gửi file Word cho user; **không lưu** file output.
- **AC4** Thiếu trường: bot liệt kê trường còn trống, user bổ sung qua chat; lặp đến khi đủ → gửi file.
- **AC5** Dữ liệu tạm (file user tạm, session điền form) xóa sau 4 giờ; chỉ giữ hash (form_upload_hashes). Form output không lưu.
- **AC6** Form-fill worker là skill riêng; template không thay đổi, chỉ điền chỗ trống; nội dung dài thì xuống dòng/thêm trang.

---

## Rủi ro & phụ thuộc

| Rủi ro | Mức | Cách giảm thiểu |
|--------|-----|------------------|
| Vision API key khác Gemini key | Trung bình | Document rõ env (GOOGLE_CLOUD_VISION_API_KEY hoặc GCP credentials); có thể dùng chung project GCP. |
| Word/PDF → OCR: chất lượng với tiếng Việt | Trung bình | Vision OCR hỗ trợ tốt tiếng Việt; test với file mẫu thực tế. |
| Placeholder trong .docx phức tạp (bảng, nhiều run) | Trung bình | Chuẩn hóa template dạng `{{key}}`; thư viện docx đọc/ghi đúng run. |
| File tạm không xóa đúng 4h | Thấp | Job cleanup chạy định kỳ; expires_at rõ ràng. |

**Phụ thuộc bên ngoài**

- Google Cloud Vision API (bật trong GCP; API key hoặc service account).
- Supabase Storage cho form template; Supabase DB (forms, form_upload_hashes).
- Telegram Bot API (document, replyWithDocument, inline keyboard).

---

## Entities (sau khi hoàn thành – dùng cho Memory)

- **forms**: Bảng Supabase (id, name, storage_key, placeholders); form template file trong Storage.
- **form_upload_hashes**: Bảng lưu hash file user (kiểm tra trùng); không lưu nội dung.
- **FormRepository / FormStorage**: CRUD form, upload/get/delete template.
- **Form-fill worker (skill)**: Vision OCR + fillTemplate; input form_id + file buffer; output buffer .docx hoặc missingFields; không lưu output.
- **Vision OCR service**: Trích xuất text từ ảnh/PDF/Word (qua ảnh) cho form mới (placeholder) và file user (điền form).

---

## Relationships (sau khi hoàn thành – dùng cho Memory)

- **Supervisor** → action add_form | delete_form | list_forms | fill_form; slot form_id, form_name, file_id, confirm_duplicate.
- **Router** → add_form: FormStorage.upload + Vision OCR placeholders + FormRepository.create; delete_form: FormRepository.delete + FormStorage.delete; list_forms: FormRepository.listAll; fill_form: hash check → formFillWorker → ctx.replyWithDocument (không lưu).
- **TelegramService** → document handler, inline keyboard form list, callback_query form_select / duplicate_confirm; conversation state (waiting_form_file, waiting_supplement, …).
- **Cleanup job** → xóa form_fill_sessions và file tạm có expires_at < now(); giữ form_upload_hashes.

---

## Observations (ghi chú triển khai – dùng cho Memory)

- Form template bắt buộc placeholder dạng `{{key}}`; không sửa layout khi điền; dài thì xuống dòng/page break.
- Form output (file Word đã điền) chỉ gửi user, không lưu storage/DB.
- Vision OCR dùng chung cho: (1) form mới – đọc template ra placeholder, (2) file user – trích text điền form.
- Sprint 03 phụ thuộc Sprint 02 (Supervisor, Router, conversation) đã có; chỉ mở rộng action và thêm skill + storage + cleanup.
