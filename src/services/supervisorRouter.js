/**
 * SupervisorRouter – map action từ Supervisor → gọi worker (contentGenerator, linkedin, facebook, form).
 * execute(action, slots, context, deps) → { success, messageForUser, formList?, formAction?, documentOutput? }
 */
const pendingPostRepository = require('../repositories/pendingPostRepository');
const postRecordRepository = require('../repositories/postRecordRepository');
const contentGeneratorService = require('./contentGenerator');
const linkedinService = require('./linkedinService');
const facebookService = require('./facebookService');
const formRepository = require('../repositories/formRepository');
const formStorage = require('../services/formStorage');
const formFillWorker = require('../skills/formFill/formFillWorker');
const formManagementWorker = require('../skills/formManagement/formManagementWorker');
const formUploadHashRepository = require('../repositories/formUploadHashRepository');
const crypto = require('crypto');

function getStorageExtension(mimeType, fileName) {
  const mime = (mimeType || '').toLowerCase();
  if (mime.indexOf('wordprocessingml') !== -1 || mime.indexOf('document') !== -1) return '.docx';
  if (mime.indexOf('pdf') !== -1) return '.pdf';
  if (mime.indexOf('png') !== -1) return '.png';
  if (mime.indexOf('jpeg') !== -1 || mime.indexOf('jpg') !== -1) return '.jpg';
  if (fileName && fileName.includes('.')) return '.' + fileName.split('.').pop().toLowerCase();
  return '.docx';
}

/**
 * @param {string} action
 * @param {Object} slots - { url?, brief?, post_ref?, edit_request?, reject_reason? }
 * @param {Object} context - { ctx (Telegraf), conversation_id?, reply_to_message_id?, chat_id?, user_id?, username? }
 * @param {Object} deps - { telegramService }
 * @returns {Promise<{ success: boolean, messageForUser: string }>}
 */
async function execute(action, slots, context, deps) {
  const telegramService = deps.telegramService;
  const ctx = context.ctx;
  const chatId = context.chat_id != null ? context.chat_id : (ctx && ctx.chat && ctx.chat.id);
  const replyToMessageId = context.reply_to_message_id != null
    ? context.reply_to_message_id
    : (ctx && ctx.message && ctx.message.reply_to_message && ctx.message.reply_to_message.message_id);
  const username = context.username != null ? context.username : (ctx && ctx.from && ctx.from.username ? ctx.from.username : '');

  switch (action) {
    case 'create_post_from_url': {
      const url = (slots && slots.url) || '';
      if (!url) {
        return { success: false, messageForUser: 'Chưa có link. Bạn gửi giúp URL bài viết hoặc trang nguồn.' };
      }
      try {
        await telegramService.processUrlContent(url, ctx);
        return { success: true, messageForUser: 'Đã tạo bài từ link và gửi vào group để duyệt.' };
      } catch (err) {
        console.error('Router create_post_from_url error:', err);
        return { success: false, messageForUser: 'Không thể tạo bài từ link: ' + (err.message || err) };
      }
    }

    case 'create_post_from_brief': {
      const brief = (slots && slots.brief) || '';
      if (!brief) {
        return { success: false, messageForUser: 'Chưa có nội dung brief. Bạn gửi giúp mô tả bài viết.' };
      }
      try {
        await telegramService.processTextContent(brief, ctx);
        return { success: true, messageForUser: 'Đã tạo bài từ brief và gửi vào group để duyệt.' };
      } catch (err) {
        console.error('Router create_post_from_brief error:', err);
        return { success: false, messageForUser: 'Không thể tạo bài từ brief: ' + (err.message || err) };
      }
    }

    case 'approve_post': {
      const messageId = replyToMessageId != null ? replyToMessageId : (slots && slots.post_ref);
      if (messageId == null || chatId == null) {
        return { success: false, messageForUser: 'Không xác định được bài cần duyệt. Bạn reply vào đúng tin nhắn chứa bài viết.' };
      }
      let pending = await pendingPostRepository.getByTelegramMessageId(chatId, messageId);
      if (!pending) {
        return { success: false, messageForUser: 'Không tìm thấy bài chờ duyệt. Có thể đã xử lý hoặc ID không hợp lệ.' };
      }
      const postData = {
        title: pending.title,
        content: pending.content,
        summary: pending.summary,
        imageUrls: Array.isArray(pending.image_urls) ? pending.image_urls : (pending.image_urls ? [pending.image_urls] : []),
        sourceData: pending.source_data || {},
      };
      const orgId = process.env.LINKEDIN_ORGANIZATION_ID || 'default_org_id';
      let linkedinResult = null;
      let facebookResult = null;
      try {
        if (postData.imageUrls && postData.imageUrls.length > 0 && ctx) await ctx.reply('Đang xử lý hình ảnh...');
        linkedinResult = await linkedinService.publishPost(postData, orgId);
      } catch (e) {
        console.error('LinkedIn publish error:', e);
      }
      try {
        if (ctx) await ctx.reply('Đang đăng lên Facebook...');
        facebookResult = await facebookService.publishPost(postData);
      } catch (e) {
        console.error('Facebook publish error:', e);
      }
      const channel = linkedinResult && facebookResult ? 'LinkedIn, Facebook' : linkedinResult ? 'LinkedIn' : facebookResult ? 'Facebook' : 'Không có kênh đăng thành công';
      await postRecordRepository.create({
        title: pending.title,
        channel,
        approved_by: username,
        linkedin_post_url: linkedinResult && linkedinResult.url ? linkedinResult.url : '',
        facebook_post_url: facebookResult && facebookResult.url ? facebookResult.url : '',
        pending_post_id: pending.id,
        telegram_message_id: String(messageId),
      });
      await pendingPostRepository.updateStatus(pending.id, 'approved');
      let msg = '';
      if (linkedinResult) msg += 'Đã đăng LinkedIn: ' + linkedinResult.url + '\n';
      if (facebookResult) msg += 'Đã đăng Facebook: ' + facebookResult.url;
      if (!msg) msg = 'Không có bài nào đăng thành công.';
      return { success: true, messageForUser: msg };
    }

    case 'reject_post': {
      const messageId = replyToMessageId != null ? replyToMessageId : (slots && slots.post_ref);
      const rejectReason = (slots && slots.reject_reason) || 'Không nêu lý do';
      if (messageId == null || chatId == null) {
        return { success: false, messageForUser: 'Không xác định được bài cần từ chối.' };
      }
      const pending = await pendingPostRepository.getByTelegramMessageId(chatId, messageId);
      if (!pending) {
        return { success: false, messageForUser: 'Không tìm thấy bài chờ duyệt.' };
      }
      await postRecordRepository.create({
        title: pending.title,
        channel: 'Rejected',
        approved_by: username,
        reject_reason: rejectReason,
        pending_post_id: pending.id,
        telegram_message_id: String(messageId),
      });
      await pendingPostRepository.updateStatus(pending.id, 'rejected');
      return { success: true, messageForUser: 'Đã từ chối bài "' + pending.title + '" với lý do: ' + rejectReason };
    }

    case 'edit_content':
    case 'edit_image': {
      const messageId = replyToMessageId != null ? replyToMessageId : (slots && slots.post_ref);
      const editRequest = (slots && slots.edit_request) || '';
      if (messageId == null || chatId == null) {
        return { success: false, messageForUser: 'Bạn cần reply vào bài viết cần chỉnh sửa.' };
      }
      const pending = await pendingPostRepository.getByTelegramMessageId(chatId, messageId);
      if (!pending) {
        return { success: false, messageForUser: 'Không tìm thấy bài cần chỉnh sửa.' };
      }
      const topic = (pending.source_data && pending.source_data.topic) || { id: 'edit-topic', name: 'Edit', description: '', keywords: [], is_active: true };
      try {
        if (action === 'edit_content') {
          const edited = await contentGeneratorService.editArticle(editRequest || 'Cải thiện nội dung', topic);
          const postData = {
            title: edited.title,
            content: edited.content,
            summary: edited.summary,
            imageUrls: Array.isArray(pending.image_urls) ? pending.image_urls : [],
            imagePrompt: edited.imagePrompt || pending.image_prompt,
            editType: 'content',
            editRequest: editRequest,
            sourceData: pending.source_data,
          };
          await telegramService.sendEditedPostForApproval(postData);
        } else {
          const imagePrompt = editRequest || (pending.image_prompt || 'Hình minh họa chuyên nghiệp');
          const imageUrls = await contentGeneratorService.generateImages(imagePrompt, 1);
          const postData = {
            title: pending.title,
            content: pending.content,
            summary: pending.summary,
            imageUrls: imageUrls || [],
            imagePrompt,
            editType: 'image',
            editRequest: editRequest,
            sourceData: pending.source_data,
          };
          await telegramService.sendEditedPostForApproval(postData);
        }
        return { success: true, messageForUser: 'Đã gửi bản chỉnh sửa vào group để duyệt.' };
      } catch (err) {
        console.error('Router edit error:', err);
        return { success: false, messageForUser: 'Lỗi chỉnh sửa: ' + (err.message || err) };
      }
    }

    case 'cancel':
      return { success: true, messageForUser: 'Đã hủy.' };

    case 'list_forms': {
      const forms = await formRepository.listAll();
      const formList = (forms || []).map(f => ({ id: f.id, name: f.name }));
      const msg = formList.length === 0
        ? 'Chưa có form nào. Dùng "thêm form" để đăng ký form mới.'
        : 'Chọn form (bấm nút bên dưới):';
      return { success: true, messageForUser: msg, formList, formAction: 'list_forms' };
    }

    case 'delete_form': {
      const formId = (slots && slots.form_id) || (context.form_id);
      if (!formId) {
        const forms = await formRepository.listAll();
        const formList = (forms || []).map(f => ({ id: f.id, name: f.name }));
        return { success: true, messageForUser: 'Chọn form cần xóa:', formList, formAction: 'delete_form' };
      }
      const form = await formRepository.getById(formId);
      if (!form) return { success: false, messageForUser: 'Không tìm thấy form.' };
      await formStorage.deleteTemplate(form.storage_key);
      await formRepository.deleteById(formId);
      return { success: true, messageForUser: 'Đã xóa form "' + form.name + '".' };
    }

    case 'add_form': {
      const formFileBuffer = context.formFileBuffer;
      const formName = (slots && slots.form_name) || (context.form_name) || '';
      const formFileMimeType = context.formFileMimeType || '';
      const formFileName = context.formFileName || '';
      if (!formFileBuffer || !formName || formName.trim() === '') {
        return { success: true, messageForUser: 'Gửi file form (ảnh, PDF hoặc .docx) và tên form (ví dụ: Mẫu A). Có thể gửi file kèm caption là tên form.' };
      }
      try {
        const workerResult = await formManagementWorker.run({
          formFileBuffer,
          formFileMimeType,
          formFileName,
          formName: formName.trim(),
        });
        if (!workerResult.success) {
          return { success: false, messageForUser: workerResult.error || 'Lỗi xử lý form.' };
        }
        const { placeholders, extracted_content } = workerResult;
        const id = require('uuid').v4();
        const ext = getStorageExtension(formFileMimeType, formFileName);
        const storageKey = id + ext;
        await formStorage.uploadTemplate(storageKey, formFileBuffer);
        await formRepository.create({
          name: formName.trim(),
          storage_key: storageKey,
          placeholders,
          extracted_content: extracted_content || null,
          created_by_telegram_user_id: context.user_id || null,
        });
        return { success: true, messageForUser: 'Đã lưu form với tên "' + formName.trim() + '" (' + placeholders.length + ' trường cần điền).' };
      } catch (err) {
        console.error('Router add_form error:', err);
        return { success: false, messageForUser: 'Lỗi thêm form: ' + (err.message || err) };
      }
    }

    case 'fill_form': {
      const formId = (slots && slots.form_id) || context.form_id;
      const formUserFileBuffer = context.formUserFileBuffer;
      const formUserMimeType = context.formUserMimeType;
      const supplementValues = context.formSupplementValues || {};
      const confirmDuplicate = (slots && slots.confirm_duplicate) || context.confirm_duplicate;

      if (!formId) {
        const forms = await formRepository.listAll();
        const formList = (forms || []).map(f => ({ id: f.id, name: f.name }));
        return { success: true, messageForUser: 'Chọn form cần điền:', formList, formAction: 'fill_form' };
      }

      const formRow = await formRepository.getById(formId);
      if (formRow && formRow.storage_key && !formRow.storage_key.toLowerCase().endsWith('.docx')) {
        return { success: false, messageForUser: 'Form này là ảnh/PDF, chức năng điền form hiện chỉ hỗ trợ template .docx. Vui lòng thêm form bằng file .docx để có thể điền.' };
      }

      if (!formUserFileBuffer || formUserFileBuffer.length === 0) {
        return { success: true, messageForUser: 'Gửi file Word hoặc PDF chứa dữ liệu để điền vào form.' };
      }

      const fileHash = crypto.createHash('sha256').update(formUserFileBuffer).digest('hex');
      const existingHash = await formUploadHashRepository.findByHash(fileHash);
      if (existingHash && !confirmDuplicate) {
        return {
          success: false,
          messageForUser: 'File trùng với lần upload trước. Xử lý lại như tài liệu mới?',
          duplicateHash: true,
          formId,
          formUserFileBuffer,
          formUserMimeType,
        };
      }

      try {
        const result = await formFillWorker.run(formId, formUserFileBuffer, formUserMimeType, supplementValues);
        if (result.missingFields && result.missingFields.length > 0) {
          return {
            success: false,
            messageForUser: 'Còn thiếu trường: ' + result.missingFields.join(', ') + '. Vui lòng gửi bổ sung (theo thứ tự hoặc ghi rõ trường).',
            missingFields: result.missingFields,
            formId,
            formValues: result.values,
            formSupplementNeeded: true,
          };
        }
        await formUploadHashRepository.create(fileHash, context.conversation_id || null);
        if (result.outputBuffer && result.success && ctx) {
          await ctx.replyWithDocument(
            { source: result.outputBuffer, filename: 'form-filled.docx' },
            { caption: 'Form đã điền xong.' }
          );
        }
        return { success: true, messageForUser: result.success ? 'Đã gửi file form đã điền.' : 'Có lỗi khi điền form.' };
      } catch (err) {
        console.error('Router fill_form error:', err);
        return { success: false, messageForUser: 'Lỗi điền form: ' + (err.message || err) };
      }
    }

    case 'reply_only':
    default:
      return { success: true, messageForUser: '' };
  }
}

module.exports = {
  execute,
};
