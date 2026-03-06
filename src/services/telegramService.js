const { Telegraf } = require('telegraf');
const googleSheetsService = require('./googleSheetsService');
const contentGeneratorService = require('./contentGenerator');
const linkedinService = require('./linkedinService');
const facebookService = require('./facebookService');
const schedulerService = require('./scheduler');
const conversationService = require('./conversationService');
const supervisorService = require('./supervisorService');
const supervisorRouter = require('./supervisorRouter');
const pendingPostRepository = require('../repositories/pendingPostRepository');
const postRecordRepository = require('../repositories/postRecordRepository');
const conversationRepository = require('../repositories/conversationRepository');
const { Markup } = require('telegraf');

// Sử dụng dotenv một cách rõ ràng để đọc cả .env và .env.local
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

// Đọc biến môi trường từ .env.local (ưu tiên)
const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

/**
 * Service để tương tác với Telegram Bot API
 */
class TelegramService {
  constructor() {
    // Khởi tạo bot với token
    this.bot = new Telegraf(process.env.TELEGRAM_BOT_TOKEN);
    // Chuyển đổi danh sách group IDs thành mảng
    this.groupIds = (process.env.TELEGRAM_GROUP_ID || '')
      .split(',')
      .map(id => id.trim())
      .filter(id => id); // Lọc ra các ID không rỗng
    console.log('Group IDs:', this.groupIds);
    // Loại bỏ ký tự @ đầu tiên trong danh sách allowedUsernames nếu có
    this.allowedUsernames = (process.env.TELEGRAM_ALLOWED_USERNAMES || '')
      .split(',')
      .map(username => username.trim().replace(/^@/, ''));
    console.log('Allowed usernames:', this.allowedUsernames);
    this.pendingPosts = {}; // Lưu trữ các bài viết đang chờ phê duyệt dạng object thay vì Map
    this.userStates = {}; // Lưu trạng thái hội thoại của người dùng
    
    // Thêm đối tượng để theo dõi trạng thái chỉnh sửa của bài viết
    this.editHistory = {}; // Lưu lịch sử đã chỉnh sửa của bài viết
    this.pendingEdits = {}; // Lưu trữ thông tin chỉnh sửa đang thực hiện
    // Sprint 03: form flow – buffer tạm (không lưu DB)
    this.pendingFormAdd = {};   // { [conversationId]: { buffer } }
    this.pendingFormFill = {};  // { [conversationId]: { formId, formUserFileBuffer, formUserMimeType, values, fileHash? } }
    
    // Khởi tạo bot commands
    this.initBot();
  }

  /**
   * Khởi tạo các lệnh cho bot
   */
  initBot() {
    const self = this;
    const crypto = require('crypto');
    const formUploadHashRepository = require('../repositories/formUploadHashRepository');
    const formFillWorker = require('../skills/formFill/formFillWorker');

    // --- Sprint 03: callback_query (form chọn, duplicate confirm) ---
    this.bot.on('callback_query', async (ctx) => {
      const data = ctx.callbackQuery?.data || '';
      const chatId = ctx.chat?.id || ctx.callbackQuery?.message?.chat?.id;
      const userId = ctx.from?.id;
      if (!this.isAllowedUser(ctx.from?.username)) {
        await ctx.answerCbQuery();
        return;
      }
      const conv = await conversationService.getOrCreateSession(userId, chatId);
      const meta = (conv.metadata && typeof conv.metadata === 'object') ? conv.metadata : {};

      if (data.startsWith('form_delete:')) {
        const formId = data.replace('form_delete:', '');
        const routerResult = await supervisorRouter.execute('delete_form', { form_id: formId }, {
          ctx,
          conversation_id: conv.id,
          chat_id: chatId,
          user_id: userId,
          username: ctx.from?.username,
        }, { telegramService: this });
        await ctx.answerCbQuery();
        await ctx.reply(routerResult.messageForUser || 'Đã xóa form.');
        if (conv.id && routerResult.messageForUser) await conversationService.addAssistantMessage(conv.id, routerResult.messageForUser);
        await conversationRepository.updateConversation(conv.id, { metadata: {} });
        return;
      }

      if (data.startsWith('form_fill:')) {
        const formId = data.replace('form_fill:', '');
        await conversationRepository.updateConversation(conv.id, { metadata: { ...meta, form_state: 'fill_form_waiting_file', form_id: formId } });
        await ctx.answerCbQuery();
        await ctx.reply('Gửi file Word hoặc PDF chứa dữ liệu để điền vào form.');
        return;
      }

      if (data === 'duplicate_yes') {
        const pending = self.pendingFormFill[conv.id];
        await ctx.answerCbQuery();
        if (!pending || !pending.formUserFileBuffer) {
          await ctx.reply('Phiên đã hết. Vui lòng gửi lại file.');
          return;
        }
        const routerResult = await supervisorRouter.execute('fill_form', { form_id: pending.formId, confirm_duplicate: true }, {
          ctx,
          conversation_id: conv.id,
          chat_id: chatId,
          user_id: userId,
          form_id: pending.formId,
          formUserFileBuffer: pending.formUserFileBuffer,
          formUserMimeType: pending.formUserMimeType,
        }, { telegramService: self });
        delete self.pendingFormFill[conv.id];
        await conversationRepository.updateConversation(conv.id, { metadata: {} });
        if (routerResult.messageForUser) await ctx.reply(routerResult.messageForUser);
        if (routerResult.formSupplementNeeded && routerResult.missingFields) {
          self.pendingFormFill[conv.id] = { formId: pending.formId, formUserFileBuffer: pending.formUserFileBuffer, formUserMimeType: pending.formUserMimeType, values: routerResult.formValues || {}, missingFields: routerResult.missingFields, createdAt: Date.now() };
          await conversationRepository.updateConversation(conv.id, { metadata: { form_state: 'fill_form_waiting_supplement', form_id: pending.formId } });
        }
        return;
      }

      if (data === 'duplicate_no') {
        await ctx.answerCbQuery();
        delete self.pendingFormFill[conv.id];
        await conversationRepository.updateConversation(conv.id, { metadata: {} });
        await ctx.reply('Đã hủy. Gửi file khác nếu cần.');
        return;
      }

      await ctx.answerCbQuery();
    });

    // --- Sprint 03: document (thêm form / điền form) ---
    this.bot.on('document', async (ctx) => {
      if (!this.isAllowedUser(ctx.from?.username)) return;
      const chatId = ctx.chat.id;
      const userId = ctx.from.id;
      const conv = await conversationService.getOrCreateSession(userId, chatId);
      const meta = (conv.metadata && typeof conv.metadata === 'object') ? conv.metadata : {};
      const doc = ctx.message.document;
      if (!doc || !doc.file_id) return;

      const state = meta.form_state;
      if (state === 'add_form_waiting_file') {
        try {
          const link = await ctx.telegram.getFileLink(doc.file_id);
          const fetch = require('node-fetch');
          const res = await fetch(link.href);
          const buffer = Buffer.from(await res.arrayBuffer());
          this.pendingFormAdd[conv.id] = {
            buffer,
            mimeType: doc.mime_type || '',
            fileName: doc.file_name || '',
            createdAt: Date.now(),
          };
          await conversationRepository.updateConversation(conv.id, { metadata: { ...meta, form_state: 'add_form_waiting_name' } });
          await ctx.reply('Đã nhận file. Gửi tên form (ví dụ: Mẫu đơn A).');
        } catch (e) {
          console.error('Document add_form download error:', e);
          await ctx.reply('Không tải được file. Thử lại.');
        }
        return;
      }

      if (state === 'fill_form_waiting_file') {
        const formId = meta.form_id;
        if (!formId) {
          await ctx.reply('Chọn lại form cần điền.');
          return;
        }
        try {
          const link = await ctx.telegram.getFileLink(doc.file_id);
          const fetch = require('node-fetch');
          const res = await fetch(link.href);
          const buffer = Buffer.from(await res.arrayBuffer());
          const mimeType = doc.mime_type || 'application/octet-stream';
          const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
          const existing = await formUploadHashRepository.findByHash(fileHash);
          if (existing) {
            this.pendingFormFill[conv.id] = { formId, formUserFileBuffer: buffer, formUserMimeType: mimeType, fileHash, createdAt: Date.now() };
            await ctx.reply('File trùng với lần upload trước. Xử lý lại như tài liệu mới?', Markup.inlineKeyboard([
              [Markup.button.callback('Có', 'duplicate_yes'), Markup.button.callback('Không', 'duplicate_no')],
            ]));
            return;
          }
          const routerResult = await supervisorRouter.execute('fill_form', { form_id: formId }, {
            ctx,
            conversation_id: conv.id,
            chat_id: chatId,
            user_id: userId,
            form_id: formId,
            formUserFileBuffer: buffer,
            formUserMimeType: mimeType,
          }, { telegramService: this });
          await conversationRepository.updateConversation(conv.id, { metadata: {} });
          if (routerResult.messageForUser) await ctx.reply(routerResult.messageForUser);
          if (routerResult.formSupplementNeeded && routerResult.missingFields) {
            this.pendingFormFill[conv.id] = { formId, formUserFileBuffer: buffer, formUserMimeType: mimeType, values: routerResult.formValues || {}, missingFields: routerResult.missingFields, createdAt: Date.now() };
            await conversationRepository.updateConversation(conv.id, { metadata: { form_state: 'fill_form_waiting_supplement', form_id: formId } });
          }
        } catch (e) {
          console.error('Document fill_form error:', e);
          await ctx.reply('Lỗi xử lý file: ' + (e.message || e));
        }
        return;
      }
    });

    // Đổi cách tiếp cận: sử dụng bot.on('message') để bắt tất cả tin nhắn thay vì hears hoặc command
    this.bot.on('message', async (ctx) => {
      try {
        const text = ctx.message.text || '';
        const username = ctx.from.username;
        const isReply = !!ctx.message.reply_to_message;
        const chatId = ctx.chat.id;
        const messageId = ctx.message.message_id;
        const replyToMessageId = ctx.message.reply_to_message?.message_id;
        
        // Log chi tiết mọi tin nhắn để debug
        console.log('\n--- Nhận tin nhắn mới ---');
        console.log('Text:', text);
        console.log('Username:', username);
        console.log('Chat ID:', chatId);
        console.log('Message ID:', messageId);
        console.log('Is Reply:', isReply);
        console.log('Reply to Message ID:', replyToMessageId);
        console.log('Pending posts keys:', Object.keys(this.pendingPosts));
        
        // Kiểm tra nếu là lệnh posts
        const postsMatch = text.match(/^\/posts(@\w+)?(\s+.*)?$/);
        if (postsMatch) {
          console.log('Đã xác định lệnh posts!');
          
          // Kiểm tra quyền người dùng
          if (!this.isAllowedUser(username)) {
            return ctx.reply('Bạn không có quyền sử dụng lệnh này.');
          }
          
          // Lưu trạng thái đang chờ input từ người dùng
          const userId = ctx.from.id;
          this.userStates[userId] = {
            stage: 'waiting_for_content',
            chatId: ctx.chat.id,
            username
          };
          
          // Hướng dẫn người dùng
          await ctx.reply(
            'Vui lòng gửi thông tin để tạo bài viết theo một trong hai cách sau:\n\n' +
            '1. Text: Một brief mô tả nội dung bài viết bạn muốn tạo\n' +
            '2. Link: URL của trang web có nội dung bạn muốn tham khảo\n\n' +
            'Để hủy, gõ /cancel'
          );
          return;
        }
        
        // Kiểm tra nếu là lệnh cancel
        const cancelMatch = text.match(/^\/cancel(@\w+)?(\s+.*)?$/);
        if (cancelMatch) {
          console.log('Đã xác định lệnh cancel!');
          
          const userId = ctx.from.id;
          
          if (this.userStates[userId]) {
            delete this.userStates[userId];
            await ctx.reply('Đã hủy yêu cầu tạo bài viết.');
          } else {
            await ctx.reply('Không có yêu cầu nào đang xử lý.');
          }
          return;
        }

        // Kiểm tra nếu là lệnh editcontent (chỉnh sửa nội dung)
        const editContentMatch = text.match(/^\/editcontent(@\w+)?(\s+.*)?$/);
        if (editContentMatch) {
          console.log('Đã xác định lệnh editcontent!');
          
          // Kiểm tra quyền người dùng
          if (!this.isAllowedUser(username)) {
            return ctx.reply('Bạn không có quyền chỉnh sửa bài viết.');
          }
          
          // Kiểm tra xem có phải là reply không
          if (!isReply) {
            return ctx.reply('⚠️ Bạn phải REPLY vào bài viết cần chỉnh sửa khi sử dụng lệnh /editcontent');
          }
          
          // Tạo tất cả các khóa có thể có để tìm kiếm
          const possibleKeys = [
            replyToMessageId,
            replyToMessageId?.toString(),
            `${chatId}:${replyToMessageId}`
          ];
          
          console.log('Tìm kiếm bài viết với các khóa:', possibleKeys);
          
          // Tìm bài viết trong pendingPosts
          let postData = null;
          let matchedKey = null;
          
          for (const key of possibleKeys) {
            if (key && this.pendingPosts[key]) {
              postData = this.pendingPosts[key];
              matchedKey = key;
              console.log('Tìm thấy bài viết với khóa:', key);
              break;
            }
          }
          
          if (!postData) {
            console.log('Không tìm thấy bài viết với các khóa đã thử');
            return ctx.reply('Không tìm thấy bài viết cần chỉnh sửa. Có thể đã được xử lý hoặc ID không hợp lệ.');
          }
          
          // Kiểm tra xem bài viết đã được chỉnh sửa trước đó chưa
          if (this.editHistory[matchedKey]) {
            return ctx.reply('Bài viết này đã được chỉnh sửa trước đó. Mỗi bài chỉ được chỉnh sửa một lần.');
          }
          
          // Lưu thông tin bài viết cần chỉnh sửa và trạng thái người dùng
          const userId = ctx.from.id;
          this.pendingEdits[userId] = {
            type: 'content',
            postData,
            matchedKey,
            originalMessageId: replyToMessageId,
            chatId
          };
          
          this.userStates[userId] = {
            stage: 'waiting_for_edit_content',
            chatId: ctx.chat.id,
            username
          };
          
          // Hướng dẫn người dùng
          await ctx.reply(
            'Vui lòng nhập mô tả cách bạn muốn chỉnh sửa nội dung bài viết.\n\n' +
            'Ví dụ: "Thêm thông tin về X", "Giảm độ dài bài viết", "Thay đổi giọng điệu thành thân thiện hơn", v.v.\n\n' +
            'Để hủy, gõ /cancel'
          );
          return;
        }
        
        // Kiểm tra nếu là lệnh editimage (chỉnh sửa hình ảnh)
        const editImageMatch = text.match(/^\/editimage(@\w+)?(\s+.*)?$/);
        if (editImageMatch) {
          console.log('Đã xác định lệnh editimage!');
          
          // Kiểm tra quyền người dùng
          if (!this.isAllowedUser(username)) {
            return ctx.reply('Bạn không có quyền chỉnh sửa bài viết.');
          }
          
          // Kiểm tra xem có phải là reply không
          if (!isReply) {
            return ctx.reply('⚠️ Bạn phải REPLY vào bài viết cần chỉnh sửa khi sử dụng lệnh /editimage');
          }
          
          // Tạo tất cả các khóa có thể có để tìm kiếm
          const possibleKeys = [
            replyToMessageId,
            replyToMessageId?.toString(),
            `${chatId}:${replyToMessageId}`
          ];
          
          console.log('Tìm kiếm bài viết với các khóa:', possibleKeys);
          
          // Tìm bài viết trong pendingPosts
          let postData = null;
          let matchedKey = null;
          
          for (const key of possibleKeys) {
            if (key && this.pendingPosts[key]) {
              postData = this.pendingPosts[key];
              matchedKey = key;
              console.log('Tìm thấy bài viết với khóa:', key);
              break;
            }
          }
          
          if (!postData) {
            console.log('Không tìm thấy bài viết với các khóa đã thử');
            return ctx.reply('Không tìm thấy bài viết cần chỉnh sửa. Có thể đã được xử lý hoặc ID không hợp lệ.');
          }
          
          // Kiểm tra xem bài viết đã được chỉnh sửa trước đó chưa
          if (this.editHistory[matchedKey]) {
            return ctx.reply('Bài viết này đã được chỉnh sửa trước đó. Mỗi bài chỉ được chỉnh sửa một lần.');
          }
          
          // Lưu thông tin bài viết cần chỉnh sửa và trạng thái người dùng
          const userId = ctx.from.id;
          this.pendingEdits[userId] = {
            type: 'image',
            postData,
            matchedKey,
            originalMessageId: replyToMessageId,
            chatId
          };
          
          this.userStates[userId] = {
            stage: 'waiting_for_edit_image',
            chatId: ctx.chat.id,
            username
          };
          
          // Hướng dẫn người dùng
          await ctx.reply(
            'Vui lòng nhập mô tả cách bạn muốn chỉnh sửa hình ảnh cho bài viết.\n\n' +
            'Ví dụ: "Thêm màu sắc hơn", "Đổi sang phong cách minimalist", "Thêm người vào hình", v.v.\n\n' +
            'Để hủy, gõ /cancel'
          );
          return;
        }

        // Kiểm tra nếu là lệnh approve
        const approveMatch = text.match(/^\/approve(@\w+)?(\s+.*)?$/);
        const approveLinkedinMatch = text.match(/^\/approvelinkedin(@\w+)?(\s+.*)?$/);
        const approveFacebookMatch = text.match(/^\/approvefacebook(@\w+)?(\s+.*)?$/);
        
        if (isReply && (approveMatch || approveLinkedinMatch || approveFacebookMatch)) {
          console.log('Đã xác định lệnh approve!');
          
          // Xác định loại lệnh approve
          const isApproveAll = !!approveMatch;
          const isApproveLinkedin = !!approveLinkedinMatch;
          const isApproveFacebook = !!approveFacebookMatch;
          
          // Hiển thị loại lệnh để debug
          console.log(`Loại lệnh: ${isApproveAll ? 'approve tất cả' : isApproveLinkedin ? 'approve LinkedIn' : 'approve Facebook'}`);
          
          if (!this.isAllowedUser(username)) {
            return ctx.reply('Bạn không có quyền phê duyệt bài viết.');
          }

          // Ưu tiên tìm bài trong Supabase (pending_posts)
          const pendingFromDb = await pendingPostRepository.getByTelegramMessageId(chatId, replyToMessageId);
          if (pendingFromDb) {
            const postData = {
              title: pendingFromDb.title,
              content: pendingFromDb.content,
              summary: pendingFromDb.summary,
              imageUrls: Array.isArray(pendingFromDb.image_urls) ? pendingFromDb.image_urls : (pendingFromDb.image_urls ? [pendingFromDb.image_urls] : []),
              sourceData: pendingFromDb.source_data || {},
            };
            await ctx.reply(`Đang đăng bài viết "${postData.title}"...`);
            let linkedinResult = null;
            let facebookResult = null;
            const orgId = process.env.LINKEDIN_ORGANIZATION_ID || 'default_org_id';
            if (isApproveAll || isApproveLinkedin) {
              try { linkedinResult = await linkedinService.publishPost(postData, orgId); } catch (e) { console.error(e); }
            }
            if (isApproveAll || isApproveFacebook) {
              try { facebookResult = await facebookService.publishPost(postData); } catch (e) { console.error(e); }
            }
            const channel = linkedinResult && facebookResult ? 'LinkedIn, Facebook' : linkedinResult ? 'LinkedIn' : facebookResult ? 'Facebook' : 'Không có kênh đăng thành công';
            await postRecordRepository.create({
              title: pendingFromDb.title,
              channel,
              approved_by: username,
              linkedin_post_url: linkedinResult && linkedinResult.url ? linkedinResult.url : '',
              facebook_post_url: facebookResult && facebookResult.url ? facebookResult.url : '',
              pending_post_id: pendingFromDb.id,
              telegram_message_id: String(replyToMessageId),
            });
            await pendingPostRepository.updateStatus(pendingFromDb.id, 'approved');
            let msg = '';
            if (linkedinResult) msg += 'Đã đăng LinkedIn: ' + linkedinResult.url + '\n';
            if (facebookResult) msg += 'Đã đăng Facebook: ' + facebookResult.url;
            if (!msg) msg = 'Không có bài nào đăng thành công.';
            await ctx.reply(msg);
            return;
          }
          
          const possibleKeys = [
            replyToMessageId,
            replyToMessageId != null ? replyToMessageId.toString() : null,
            chatId != null && replyToMessageId != null ? `${chatId}:${replyToMessageId}` : null
          ].filter(Boolean);
          
          let postData = null;
          let matchedKey = null;
          for (const key of possibleKeys) {
            if (key && this.pendingPosts[key]) {
              postData = this.pendingPosts[key];
              matchedKey = key;
              break;
            }
          }
          
          if (!postData) {
            return ctx.reply('Không tìm thấy bài viết cần phê duyệt. Có thể đã được xử lý hoặc ID không hợp lệ.');
          }
          
          // Gửi thông báo đang xử lý dựa vào loại lệnh
          let processingMessage = '';
          if (isApproveAll) {
            processingMessage = `Đang đăng bài viết "${postData.title}" lên tất cả các kênh...`;
          } else if (isApproveLinkedin) {
            processingMessage = `Đang đăng bài viết "${postData.title}" lên LinkedIn...`;
          } else {
            processingMessage = `Đang đăng bài viết "${postData.title}" lên Facebook...`;
          }
          await ctx.reply(processingMessage);
          
          try {
            // Biến lưu kết quả đăng bài
            let linkedinResult = null;
            let facebookResult = null;
            
            // Đăng bài lên LinkedIn nếu là approve tất cả hoặc approvelinkedin
            if (isApproveAll || isApproveLinkedin) {
              const organizationId = process.env.LINKEDIN_ORGANIZATION_ID || 'default_org_id';
              
              if (postData.imageUrls && postData.imageUrls.length > 0) {
                await ctx.reply('Đang xử lý hình ảnh cho bài viết, quá trình này có thể mất vài giây...');
              }
              
              // Đăng bài lên LinkedIn
              linkedinResult = await linkedinService.publishPost(postData, organizationId);
              console.log('Đã đăng bài LinkedIn thành công:', linkedinResult);
            }
            
            // Đăng bài lên Facebook nếu là approve tất cả hoặc approvefacebook
            if (isApproveAll || isApproveFacebook) {
              try {
                await ctx.reply('Đang đăng bài viết lên Facebook Page...');
                facebookResult = await facebookService.publishPost(postData);
                console.log('Đã đăng bài Facebook thành công:', facebookResult);
              } catch (facebookError) {
                console.error('Lỗi khi đăng bài lên Facebook:', facebookError);
                await ctx.reply(`Cảnh báo: Không thể đăng bài lên Facebook. Lỗi: ${facebookError.message}`);
              }
            }
            
            // Lưu vào Supabase post_records (Sprint 02); Google Sheet deprecated cho luồng đăng bài
            try {
              let channel = '';
              if (linkedinResult && facebookResult) channel = 'LinkedIn, Facebook';
              else if (linkedinResult) channel = 'LinkedIn';
              else if (facebookResult) channel = 'Facebook';
              else channel = 'Không có kênh đăng thành công';
              await postRecordRepository.create({
                title: postData.title,
                channel,
                approved_by: username,
                linkedin_post_url: (linkedinResult && linkedinResult.url) ? linkedinResult.url : '',
                facebook_post_url: (facebookResult && facebookResult.url) ? facebookResult.url : '',
                pending_post_id: null,
                telegram_message_id: replyToMessageId != null ? String(replyToMessageId) : null,
              });
              console.log('Đã lưu bài đăng vào Supabase post_records.');
            } catch (dbError) {
              console.error('Lỗi lưu post_records:', dbError);
            }
            
            // Xóa khỏi pendingPosts - xóa cả key đã khớp và các khóa có thể khác
            for (const key of possibleKeys) {
              if (key) {
                delete this.pendingPosts[key];
                console.log('Đã xóa bài viết với khóa:', key);
              }
            }
            
            // Tạo thông báo thành công dựa trên kết quả đăng bài
            let successMessage = '';
            
            if (linkedinResult) {
              successMessage += `Đã đăng bài viết lên LinkedIn thành công!\nXem bài viết: ${linkedinResult.url}\n\n`;
            }
            
            if (facebookResult) {
              successMessage += `Đã đăng bài viết lên Facebook thành công!\nXem bài viết: ${facebookResult.url}`;
            }
            
            if (successMessage) {
              await ctx.reply(successMessage.trim());
            } else {
              await ctx.reply('Không có bài viết nào được đăng thành công.');
            }
          } catch (error) {
            console.error('Lỗi khi đăng bài:', error);
            
            // Xóa khỏi pendingPosts để tránh lỗi tiếp
            for (const key of possibleKeys) {
              if (key) {
                delete this.pendingPosts[key];
              }
            }
            
            // Gửi thông báo lỗi chi tiết
            let errorMessage = 'Có lỗi xảy ra khi đăng bài viết.';
            if (error.response && error.response.data) {
              errorMessage += `\nLỗi: ${JSON.stringify(error.response.data)}`;
            } else {
              errorMessage += `\nLỗi: ${error.message}`;
            }
            await ctx.reply(errorMessage);
          }
          return;
        }
        
        const rejectMatch = text.match(/^\/reject(@\w+)?(\s+.*)?$/);
        if (isReply && rejectMatch) {
          if (!this.isAllowedUser(username)) {
            return ctx.reply('Bạn không có quyền từ chối bài viết.');
          }
          const rejectReason = text.split(/\/reject(@\w+)?/).pop().trim();
          if (!rejectReason) {
            return ctx.reply('Bạn phải cung cấp lý do từ chối. Ví dụ: /reject Nội dung chưa phù hợp');
          }

          const pendingReject = await pendingPostRepository.getByTelegramMessageId(chatId, replyToMessageId);
          if (pendingReject) {
            await postRecordRepository.create({
              title: pendingReject.title,
              channel: 'Rejected',
              approved_by: username,
              reject_reason: rejectReason,
              pending_post_id: pendingReject.id,
              telegram_message_id: replyToMessageId != null ? String(replyToMessageId) : null,
            });
            await pendingPostRepository.updateStatus(pendingReject.id, 'rejected');
            await ctx.reply(`Đã từ chối bài viết "${pendingReject.title}" với lý do: ${rejectReason}`);
            return;
          }
          
          const possibleKeys = [
            replyToMessageId,
            replyToMessageId != null ? replyToMessageId.toString() : null,
            chatId != null && replyToMessageId != null ? `${chatId}:${replyToMessageId}` : null
          ].filter(Boolean);
          let postData = null;
          for (const key of possibleKeys) {
            if (key && this.pendingPosts[key]) {
              postData = this.pendingPosts[key];
              break;
            }
          }
          if (!postData) {
            return ctx.reply('Không tìm thấy bài viết cần từ chối. Có thể đã được xử lý hoặc ID không hợp lệ.');
          }
          try {
            await postRecordRepository.create({
              title: postData.title,
              channel: 'Rejected',
              approved_by: username,
              reject_reason: rejectReason,
              pending_post_id: null,
              telegram_message_id: replyToMessageId != null ? String(replyToMessageId) : null,
            });
          } catch (e) { console.error(e); }
          for (const key of possibleKeys) {
            if (key) delete this.pendingPosts[key];
          }
          await ctx.reply(`Đã từ chối bài viết "${postData.title}" với lý do: ${rejectReason}\nĐang tạo bài viết mới...`);
          
          // Lên lịch tạo bài viết mới sau 1 phút
          setTimeout(async () => {
            try {
              // Tạo bài viết mới
              const { scrapedData, topic } = postData.sourceData;
              
              // Tạo thêm context với lý do từ chối
              const enhancedScrapedData = [
                ...scrapedData, 
                {
                  sourceName: 'Phản hồi từ chối',
                  sourceUrl: 'internal',
                  content: `Bài viết trước đã bị từ chối vì lý do: ${rejectReason}. Hãy cải thiện nội dung và tạo một bài viết khác hoàn toàn.`
                }
              ];
              
              // Gọi lại hàm tạo bài viết với dữ liệu cũ + phản hồi
              const newPost = await this.createAndSendPost(enhancedScrapedData, topic);
              await ctx.reply('Đã tạo và gửi bài viết mới để duyệt!');
            } catch (error) {
              console.error('Lỗi khi tạo bài viết mới:', error);
              await ctx.reply('Có lỗi xảy ra khi tạo bài viết mới.');
            }
          }, 60000); // Chờ 1 phút trước khi tạo bài mới
          return;
        }

        // Chat-first: tin nhắn thường (không phải command) từ user được phép -> Supervisor LLM
        const isCommand = !!(postsMatch || cancelMatch || editContentMatch || editImageMatch ||
          (isReply && (approveMatch || approveLinkedinMatch || approveFacebookMatch)) || (isReply && rejectMatch));
        if (!isCommand && this.isAllowedUser(username) && text && text.trim().length > 0) {
          try {
            const conv = await conversationService.getOrCreateSession(ctx.from.id, chatId);
            const meta = (conv.metadata && typeof conv.metadata === 'object') ? conv.metadata : {};

            // Sprint 03: đang chờ tên form (sau khi user đã gửi file)
            if (meta.form_state === 'add_form_waiting_name' && this.pendingFormAdd[conv.id]) {
              const formName = text.trim();
              const pending = this.pendingFormAdd[conv.id];
              const routerResult = await supervisorRouter.execute('add_form', { form_name: formName }, {
                ctx,
                conversation_id: conv.id,
                chat_id: chatId,
                user_id: ctx.from.id,
                username,
                formFileBuffer: pending.buffer,
                formFileMimeType: pending.mimeType,
                formFileName: pending.fileName,
              }, { telegramService: this });
              delete this.pendingFormAdd[conv.id];
              await conversationRepository.updateConversation(conv.id, { metadata: {} });
              await ctx.reply(routerResult.messageForUser || 'Đã thêm form.');
              if (conv.id) await conversationService.addAssistantMessage(conv.id, routerResult.messageForUser);
              return;
            }

            // Sprint 03: đang chờ bổ sung trường thiếu (điền form)
            if (meta.form_state === 'fill_form_waiting_supplement' && this.pendingFormFill[conv.id]) {
              const pending = this.pendingFormFill[conv.id];
              const missingFields = pending.missingFields || [];
              const supplementValues = { ...(pending.values || {}) };
              if (missingFields.length > 0) supplementValues[missingFields[0]] = text.trim();
              const formFillWorker = require('../skills/formFill/formFillWorker');
              const result = await formFillWorker.run(pending.formId, pending.formUserFileBuffer, pending.formUserMimeType, supplementValues);
              if (result.missingFields && result.missingFields.length > 0) {
                this.pendingFormFill[conv.id] = { ...pending, values: result.values || supplementValues, missingFields: result.missingFields };
                await ctx.reply('Còn thiếu: ' + result.missingFields.join(', ') + '. Gửi giá trị cho trường tiếp theo.');
                return;
              }
              const formUploadHashRepository = require('../repositories/formUploadHashRepository');
              const crypto = require('crypto');
              const fileHash = crypto.createHash('sha256').update(pending.formUserFileBuffer).digest('hex');
              await formUploadHashRepository.create(fileHash, conv.id);
              if (result.outputBuffer && result.success) {
                await ctx.replyWithDocument({ source: result.outputBuffer, filename: 'form-filled.docx' }, { caption: 'Form đã điền xong.' });
              }
              delete this.pendingFormFill[conv.id];
              await conversationRepository.updateConversation(conv.id, { metadata: {} });
              if (conv.id) await conversationService.addAssistantMessage(conv.id, 'Đã gửi file form đã điền.');
              return;
            }

            console.log('[Chat-first] Bắt đầu xử lý tin nhắn thường (Supervisor)');
            await ctx.sendChatAction('typing');
            await conversationService.addUserMessage(conv.id, text.trim(), messageId);
            const lastMessages = await conversationService.getContextForSupervisor(conv.id, 10);
            let replyToPostSummary = null;
            if (isReply && replyToMessageId != null) {
              const pending = await pendingPostRepository.getByTelegramMessageId(chatId, replyToMessageId);
              if (pending) replyToPostSummary = pending.title;
            }
            const out = await supervisorService.invoke(text.trim(), {
              conversationId: conv.id,
              lastMessages,
              replyToMessageId,
              replyToPostSummary,
            });
            console.log('[Chat-first] Supervisor out: action=%s, reply_text (len)=%s', out.action, (out.reply_text || '').length);
            const toSend = out.reply_text || '';
            if (out.action === 'reply_only' || !out.action || out.action === '') {
              if (toSend) await ctx.reply(toSend);
              if (conv.id && toSend) await conversationService.addAssistantMessage(conv.id, toSend);
              return;
            }
            const routerResult = await supervisorRouter.execute(out.action, out.slots || {}, {
              ctx,
              conversation_id: conv.id,
              reply_to_message_id: replyToMessageId,
              chat_id: chatId,
              user_id: ctx.from.id,
              username,
            }, { telegramService: this });
            console.log('[Chat-first] Router done: success=%s', routerResult.success);
            const msgForUser = routerResult.messageForUser || toSend || (routerResult.success ? 'Đã xử lý.' : 'Có lỗi xảy ra.');

            if (routerResult.formList && routerResult.formList.length > 0) {
              const formAction = routerResult.formAction === 'delete_form' ? 'form_delete' : 'form_fill';
              const buttons = routerResult.formList.map(f => [Markup.button.callback(f.name, `${formAction}:${f.id}`)]);
              await ctx.reply(msgForUser, Markup.inlineKeyboard(buttons));
            } else if (msgForUser) {
              await ctx.reply(msgForUser);
            }
            if (conv.id) await conversationService.addAssistantMessage(conv.id, msgForUser);

            if (out.action === 'add_form' && msgForUser && msgForUser.indexOf('Gửi file Word') !== -1) {
              await conversationRepository.updateConversation(conv.id, { metadata: { ...meta, form_state: 'add_form_waiting_file' } });
            }
          } catch (err) {
            console.error('Supervisor/Router error:', err);
            await ctx.reply('Đang lỗi xử lý, bạn thử lại sau nhé.');
          }
          return;
        }
        
        // Xử lý tin nhắn từ người dùng cho các luồng chỉnh sửa
        const userId = ctx.from.id;
        const userState = this.userStates[userId];
        
        if (userState) {
          // Kiểm tra nếu là lệnh thì bỏ qua
          if (text.startsWith('/')) {
            return;
          }
          
          // Xử lý chỉnh sửa nội dung
          if (userState.stage === 'waiting_for_edit_content') {
            await ctx.reply('Đang xử lý yêu cầu chỉnh sửa nội dung của bạn, vui lòng chờ...');
            
            try {
              const editData = this.pendingEdits[userId];
              if (!editData) {
                return ctx.reply('Không tìm thấy thông tin bài viết cần chỉnh sửa.');
              }
              
              const { postData, matchedKey } = editData;
              
              // Chuẩn bị prompt cho việc chỉnh sửa nội dung
              const editRequest = text;
              const originalContent = postData.content;
              const originalTitle = postData.title;
              
              // Tạo nội dung mới dựa trên nội dung cũ và yêu cầu chỉnh sửa
              await ctx.reply('Đang tạo lại nội dung dựa trên yêu cầu chỉnh sửa...');
              
              // Giữ lại imageUrls và imagePrompt từ bài viết gốc
              const originalImageUrls = postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []);
              const originalImagePrompt = postData.imagePrompt;
              
              // Tạo nội dung mới từ content generator service
              const editPrompt = `
                Dưới đây là nội dung bài viết hiện tại:
                
                Tiêu đề: ${originalTitle}
                
                Nội dung:
                ${originalContent}
                
                Yêu cầu chỉnh sửa của người dùng:
                ${editRequest}
                
                Hãy viết lại bài viết để đáp ứng yêu cầu chỉnh sửa này, giữ nguyên định dạng chung.
              `;
              
              // Tạo nội dung mới với prompt chỉnh sửa
              const generatedContent = await contentGeneratorService.editArticle(
                editPrompt,
                postData.sourceData.topic
              );
              
              // Tạo bài viết mới với nội dung đã chỉnh sửa, giữ nguyên hình ảnh
              const editedPostData = {
                title: generatedContent.title || originalTitle,
                content: generatedContent.content,
                summary: generatedContent.summary || postData.summary,
                imageUrls: originalImageUrls, // Giữ nguyên URLs hình ảnh cũ
                imagePrompt: originalImagePrompt, // Giữ nguyên prompt hình ảnh cũ
                topicId: postData.topicId,
                sourceData: postData.sourceData, // Giữ nguyên dữ liệu nguồn
                isEdited: true, // Đánh dấu là bài viết đã chỉnh sửa
                editType: 'content', // Loại chỉnh sửa
                editRequest: editRequest, // Yêu cầu chỉnh sửa
                originalPostKey: matchedKey // Khóa của bài viết gốc
              };
              
              // Gửi bài viết đã chỉnh sửa vào group để phê duyệt
              await ctx.reply('Đã tạo nội dung mới dựa trên yêu cầu chỉnh sửa.');
              const result = await this.sendEditedPostForApproval(editedPostData);
              
              // Đánh dấu bài viết gốc đã được chỉnh sửa
              this.editHistory[matchedKey] = {
                editType: 'content',
                timestamp: new Date().toISOString(),
                username: username,
                editRequest: editRequest
              };
              
              await ctx.reply('Đã gửi bài viết đã chỉnh sửa vào group để phê duyệt!');
              
              // Xóa trạng thái chỉnh sửa
              delete this.userStates[userId];
              delete this.pendingEdits[userId];
            } catch (error) {
              console.error('Lỗi khi xử lý chỉnh sửa nội dung:', error);
              await ctx.reply('Có lỗi xảy ra khi xử lý chỉnh sửa nội dung. Vui lòng thử lại sau.');
              delete this.userStates[userId];
              delete this.pendingEdits[userId];
            }
            return;
          }
          
          // Xử lý chỉnh sửa hình ảnh
          if (userState.stage === 'waiting_for_edit_image') {
            await ctx.reply('Đang xử lý yêu cầu chỉnh sửa hình ảnh của bạn, vui lòng chờ...');
            
            try {
              const editData = this.pendingEdits[userId];
              if (!editData) {
                return ctx.reply('Không tìm thấy thông tin bài viết cần chỉnh sửa.');
              }
              
              const { postData, matchedKey } = editData;
              
              // Chuẩn bị prompt cho việc tạo hình ảnh mới
              const editRequest = text;
              
              // Giữ nguyên nội dung từ bài viết gốc
              const originalContent = postData.content;
              const originalTitle = postData.title;
              const originalSummary = postData.summary;
              
              // Tạo prompt cho hình ảnh mới dựa trên yêu cầu chỉnh sửa và nội dung bài viết
              const newImagePrompt = `
                Tôi cần một hình ảnh cho bài viết với tiêu đề: "${originalTitle}"
                
                Tóm tắt nội dung: ${originalSummary || originalContent.substring(0, 200)}
                
                Yêu cầu chỉnh sửa hình ảnh: ${editRequest}
              `;
              
              await ctx.reply('Đang tạo hình ảnh mới dựa trên yêu cầu chỉnh sửa...');
              
              // Tạo hình ảnh mới
              const newImageUrls = await contentGeneratorService.generateImages(newImagePrompt);
              
              // Tạo bài viết mới với hình ảnh đã chỉnh sửa, giữ nguyên nội dung
              const editedPostData = {
                title: originalTitle,
                content: originalContent,
                summary: originalSummary,
                imageUrls: newImageUrls, // URLs hình ảnh mới
                imagePrompt: newImagePrompt, // Prompt hình ảnh mới
                topicId: postData.topicId,
                sourceData: postData.sourceData, // Giữ nguyên dữ liệu nguồn
                isEdited: true, // Đánh dấu là bài viết đã chỉnh sửa
                editType: 'image', // Loại chỉnh sửa
                editRequest: editRequest, // Yêu cầu chỉnh sửa
                originalPostKey: matchedKey // Khóa của bài viết gốc
              };
              
              // Gửi bài viết đã chỉnh sửa vào group để phê duyệt
              await ctx.reply('Đã tạo hình ảnh mới dựa trên yêu cầu chỉnh sửa.');
              const result = await this.sendEditedPostForApproval(editedPostData);
              
              // Đánh dấu bài viết gốc đã được chỉnh sửa
              this.editHistory[matchedKey] = {
                editType: 'image',
                timestamp: new Date().toISOString(),
                username: username,
                editRequest: editRequest
              };
              
              await ctx.reply('Đã gửi bài viết đã chỉnh sửa vào group để phê duyệt!');
              
              // Xóa trạng thái chỉnh sửa
              delete this.userStates[userId];
              delete this.pendingEdits[userId];
            } catch (error) {
              console.error('Lỗi khi xử lý chỉnh sửa hình ảnh:', error);
              await ctx.reply('Có lỗi xảy ra khi xử lý chỉnh sửa hình ảnh. Vui lòng thử lại sau.');
              delete this.userStates[userId];
              delete this.pendingEdits[userId];
            }
            return;
          }
          
          // Tiếp tục các xử lý message hiện có cho luồng tạo bài viết
          if (userState.stage === 'waiting_for_content') {
            // Thông báo đang xử lý
            await ctx.reply('Đang xử lý yêu cầu của bạn, vui lòng chờ...');
            
            try {
              // Phân biệt giữa link và text
              const isUrl = this.isValidUrl(text);
              
              if (isUrl) {
                await ctx.reply('Đã nhận URL. Đang trích xuất nội dung và tạo bài viết...');
                await this.processUrlContent(text, ctx);
              } else {
                await ctx.reply('Đã nhận brief. Đang tạo bài viết dựa trên thông tin của bạn...');
                await this.processTextContent(text, ctx);
              }
              
              // Xóa trạng thái sau khi xử lý xong
              delete this.userStates[userId];
            } catch (error) {
              console.error('Lỗi khi xử lý nội dung:', error);
              await ctx.reply('Có lỗi xảy ra khi xử lý nội dung. Vui lòng thử lại sau.');
              delete this.userStates[userId];
            }
          }
        }
      } catch (error) {
        console.error('Lỗi khi xử lý tin nhắn:', error);
        await ctx.reply('Có lỗi xảy ra khi xử lý tin nhắn.');
      }
    });

    // Khởi tạo scheduler ngay khi start:bot (không cần đợi bot.launch thành công)
    console.log('>>> Khởi tạo scheduler service ngay lập tức');
    schedulerService.initAllSchedules();
    console.log('Scheduler service đã được khởi tạo (bỏ qua bot.launch)');
    // Sprint 03: cleanup form temp (buffer tạm) sau 4h
    const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
    this._formTempCleanupInterval = setInterval(() => this._cleanupFormTemp(FOUR_HOURS_MS), 60 * 60 * 1000);
    this._cleanupFormTemp(FOUR_HOURS_MS);
    // Khởi động bot với retry (trong Docker DNS có thể chưa sẵn sàng ngay → EAI_AGAIN)
    this._launchBotWithRetry(3, 5000);

    // Enable graceful stop
    process.once('SIGINT', () => this.bot.stop('SIGINT'));
    process.once('SIGTERM', () => this.bot.stop('SIGTERM'));
  }

  /**
   * Khởi động bot với retry (tránh EAI_AGAIN khi DNS trong Docker chưa sẵn sàng).
   * @param {number} maxAttempts - Số lần thử tối đa
   * @param {number} delayMs - Khoảng cách giữa các lần thử (ms)
   */
  _cleanupFormTemp(olderThanMs) {
    const now = Date.now();
    for (const id of Object.keys(this.pendingFormAdd)) {
      if (this.pendingFormAdd[id].createdAt && (now - this.pendingFormAdd[id].createdAt) > olderThanMs) delete this.pendingFormAdd[id];
    }
    for (const id of Object.keys(this.pendingFormFill)) {
      if (this.pendingFormFill[id].createdAt && (now - this.pendingFormFill[id].createdAt) > olderThanMs) delete this.pendingFormFill[id];
    }
  }

  _launchBotWithRetry(maxAttempts, delayMs) {
    const tryLaunch = (attempt) => {
      this.bot.launch()
        .then(() => {
          console.log('Telegram Bot đã khởi động!');
        })
        .catch((error) => {
          const msg = (error.message || '') + (error.cause && error.cause.message ? error.cause.message : '');
          const isRetryable = (error.code === 'EAI_AGAIN' || (error.cause && error.cause.code === 'EAI_AGAIN') || msg.indexOf('EAI_AGAIN') !== -1);
          if (isRetryable && attempt < maxAttempts) {
            console.warn('Telegram Bot lỗi DNS (EAI_AGAIN), thử lại sau', delayMs / 1000, 's... (lần', attempt + 1, '/', maxAttempts, ')');
            setTimeout(() => tryLaunch(attempt + 1), delayMs);
          } else {
            console.error('Lỗi khi khởi động Telegram Bot:', error);
          }
        });
    };
    tryLaunch(0);
  }

  /**
   * Kiểm tra user có được phép phê duyệt/từ chối hay không
   * @param {String} username - Telegram username
   * @returns {Boolean} - Kết quả kiểm tra
   */
  isAllowedUser(username) {
    const result = this.allowedUsernames.includes(username);
    console.log(`Username "${username}" được phép: ${result}`);
    return result;
  }

  /**
   * Gửi bài viết vào group Telegram để phê duyệt
   * @param {Object} postData - Dữ liệu bài viết
   * @returns {Promise<Object>} - Kết quả gửi
   */
  async sendPostForApproval(postData) {
    try {
      // Chuẩn bị nội dung tin nhắn
      let message = `<b>🆕 BÀI VIẾT MỚI CẦN DUYỆT</b>\n\n`;
      message += `<b>Tiêu đề:</b> ${postData.title}\n\n`;
      message += `<b>Nội dung:</b>\n${postData.content}\n\n`;
      message += `<b>Hướng dẫn:</b>\n`;
      message += `- Duyệt tất cả: Reply tin này với lệnh /approve\n`;
      message += `- Chỉ duyệt LinkedIn: Reply tin này với lệnh /approvelinkedin\n`;
      message += `- Chỉ duyệt Facebook: Reply tin này với lệnh /approvefacebook\n`;
      message += `- Từ chối: Reply tin này với lệnh /reject &lt;lý do&gt; (bắt buộc có lý do)\n`;
      message += `- Chỉnh sửa nội dung: Reply tin này với lệnh /editcontent\n`;
      message += `- Chỉnh sửa hình ảnh: Reply tin này với lệnh /editimage\n`;
      message += `<b>Lưu ý:</b> Bạn phải REPLY trực tiếp vào tin nhắn này khi sử dụng các lệnh trên.\n`;

      // Gửi tin nhắn đến tất cả các group trong danh sách
      let firstSentMessage = null;
      for (const groupId of this.groupIds) {
        try {
          console.log(`Đang gửi tin nhắn tới group ${groupId}`);
          const sentMessage = await this.bot.telegram.sendMessage(
            groupId,
            message,
            { parse_mode: 'HTML' }
          );
          
          if (!firstSentMessage) {
            firstSentMessage = sentMessage;
            firstGroupId = groupId;
          }
          
          // Nếu có imageUrls, gửi từng ảnh kèm caption
          if (Array.isArray(postData.imageUrls)) {
            for (const photo of postData.imageUrls) {
              if (Buffer.isBuffer(photo)) {
                await this.bot.telegram.sendPhoto(
                  groupId,
                  { source: photo },
                  { caption: 'Hình ảnh cho bài viết' }
                );
              } else if (typeof photo === 'string') {
                await this.bot.telegram.sendPhoto(
                  groupId,
                  photo,
                  { caption: 'Hình ảnh cho bài viết' }
                );
              }
            }
          } else if (postData.imageUrl) {
            await this.bot.telegram.sendPhoto(
              groupId,
              postData.imageUrl,
              { caption: 'Hình ảnh cho bài viết' }
            );
          }

          console.log('Gửi tin nhắn thành công: Chat ID:', groupId, 'Message ID:', sentMessage.message_id);

          this.pendingPosts[sentMessage.message_id] = {
            ...postData,
            imageUrls: postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []),
            sourceData: postData.sourceData
          };
          this.pendingPosts[sentMessage.message_id.toString()] = this.pendingPosts[sentMessage.message_id];
          this.pendingPosts[`${groupId}:${sentMessage.message_id}`] = this.pendingPosts[sentMessage.message_id];
        } catch (error) {
          console.error(`Lỗi khi gửi tin nhắn tới group ${groupId}:`, error);
        }
      }
      
      if (!firstSentMessage) {
        throw new Error('Không thể gửi tin nhắn đến bất kỳ nhóm nào');
      }

      // Ghi vào Supabase pending_posts để tra cứu khi approve/reject (Sprint 02)
      try {
        await pendingPostRepository.create({
          conversation_id: postData.conversation_id || null,
          telegram_user_id: postData.telegram_user_id != null ? postData.telegram_user_id : 0,
          telegram_chat_id: firstGroupId != null ? firstGroupId : this.groupIds[0],
          telegram_message_id: firstSentMessage.message_id,
          title: postData.title,
          content: postData.content,
          summary: postData.summary || null,
          image_urls: postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []),
          image_prompt: postData.imagePrompt || null,
          source_data: postData.sourceData || {},
        });
      } catch (dbErr) {
        console.error('Lỗi ghi pending_posts (Supabase):', dbErr);
      }

      console.log('Tất cả các keys trong pendingPosts:', Object.keys(this.pendingPosts));
      return firstSentMessage;
    } catch (error) {
      console.error('Lỗi khi gửi bài viết vào group Telegram:', error);
      throw error;
    }
  }

  /**
   * Gửi prompt đã tối ưu và hình ảnh cho nhóm Telegram chờ phê duyệt
   * @param {Object} generatedContent - Kết quả generateArticle (title, content, summary, imagePrompt)
   * @param {String} imageUrl - URL hình ảnh
   * @param {Array} scrapedData - Dữ liệu nguồn (mockScrapedData)
   * @param {Object} prompt - Đối tượng prompt chứa _rowIndex để cập nhật sau
   * @param {String} channel - Kênh (không dùng trực tiếp ở đây)
   * @returns {Promise<Object>} - Thông tin tin nhắn đã gửi
   */
  async sendContentForApproval(generatedContent, imageUrls, scrapedData, prompt, channel) {
    // Chuẩn bị dữ liệu để gửi và lưu vào pendingPosts
    const postData = {
      title: generatedContent.title,
      content: generatedContent.content,
      summary: generatedContent.summary,
      imageUrls: Array.isArray(imageUrls) ? imageUrls : [imageUrls],
      imagePrompt: generatedContent.imagePrompt,
      sourceData: scrapedData,
      prompt
    };
    // Gửi bài viết chờ phê duyệt
    return await this.sendPostForApproval(postData);
  }

  /**
   * Tạo bài viết từ dữ liệu thu thập và gửi vào group
   * @param {Array} scrapedData - Dữ liệu đã thu thập
   * @param {Object} topic - Chủ đề bài viết
   * @param {Boolean} isUserGenerated - Đánh dấu nếu bài viết được tạo từ lệnh /posts
   * @returns {Promise<Object>} - Kết quả gửi
   */
  async createAndSendPost(scrapedData, topic, isUserGenerated = false) {
    try {
      // Tạo nội dung bài viết với cờ isUserGenerated
      const generatedContent = await contentGeneratorService.generateArticle(
        scrapedData, 
        topic,
        isUserGenerated
      );

      // Tạo hình ảnh cho bài viết
      const imageUrl = await contentGeneratorService.generateImage(generatedContent.imagePrompt);

      // Chuẩn bị dữ liệu bài viết
      const postData = {
        title: generatedContent.title,
        content: generatedContent.content,
        summary: generatedContent.summary,
        imageUrl,
        imagePrompt: generatedContent.imagePrompt,
        topicId: topic.id,
        sourceData: { scrapedData, topic, isUserGenerated }
      };

      // Gửi bài viết vào group để phê duyệt
      const result = await this.sendPostForApproval(postData);
      return result;
    } catch (error) {
      console.error('Lỗi khi tạo và gửi bài viết:', error);
      throw error;
    }
  }

  /**
   * Gửi thông báo vào group Telegram
   * @param {String} message - Nội dung thông báo
   * @returns {Promise<Object>} - Kết quả gửi
   */
  async sendNotification(message) {
    try {
      let firstResult = null;
      for (const groupId of this.groupIds) {
        try {
          const result = await this.bot.telegram.sendMessage(groupId, message);
          if (!firstResult) {
            firstResult = result;
          }
        } catch (error) {
          console.error(`Lỗi khi gửi thông báo tới group ${groupId}:`, error);
        }
      }
      
      if (!firstResult) {
        throw new Error('Không thể gửi thông báo đến bất kỳ nhóm nào');
      }
      
      return firstResult;
    } catch (error) {
      console.error('Lỗi khi gửi thông báo vào group Telegram:', error);
      throw error;
    }
  }

  /**
   * Dừng bot
   */
  stopBot() {
    this.bot.stop();
    console.log('Đã dừng Telegram Bot.');
  }

  /**
   * Kiểm tra xem chuỗi có phải là URL hợp lệ không
   * @param {String} text - Chuỗi cần kiểm tra
   * @returns {Boolean} - Kết quả kiểm tra
   */
  isValidUrl(text) {
    try {
      new URL(text);
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Xử lý nội dung từ URL
   * @param {String} url - URL cần xử lý
   * @param {Object} ctx - Context của Telegram
   */
  async processUrlContent(url, ctx) {
    try {
      // Thực hiện scraping nội dung từ URL
      const axios = require('axios');
      const cheerio = require('cheerio');
      
      const response = await axios.get(url);
      const $ = cheerio.load(response.data);
      
      // Lấy tiêu đề trang
      const title = $('title').text() || 'Không có tiêu đề';
      
      // Lấy nội dung chính (ví dụ: tất cả các đoạn văn)
      let content = '';
      $('p').each((index, element) => {
        if ($(element).text().length > 50) { // Chỉ lấy đoạn văn có ý nghĩa
          content += $(element).text() + '\n\n';
        }
      });
      
      if (content.length === 0) {
        content = 'Không thể trích xuất nội dung rõ ràng từ URL.';
      }
      
      // Tạo topic từ URL
      const mockTopic = {
        id: 'url-topic-' + Date.now(),
        name: title,
        description: `Content extracted from ${url}`,
        keywords: title.split(' ').filter(word => word.length > 4),
        is_active: true
      };
      
      // Tạo nguồn dữ liệu từ URL
      const scrapedData = [{
        sourceId: 'url-source-' + Date.now(),
        sourceName: 'Web Content',
        sourceUrl: url,
        timestamp: new Date().toISOString(),
        content: content.substring(0, 4000) // Giới hạn độ dài nội dung
      }];
      
      await ctx.reply(`Đã trích xuất nội dung từ URL:\nTiêu đề: ${title}\nĐộ dài nội dung: ${content.length} ký tự`);
      
      // Tạo bài viết từ nội dung đã trích xuất - truyền isUserGenerated=true
      await this.createAndSendPost(scrapedData, mockTopic, true);
      
      await ctx.reply('Đã tạo bài viết từ nội dung URL và gửi vào group để duyệt!');
    } catch (error) {
      console.error('Lỗi khi xử lý nội dung từ URL:', error);
      await ctx.reply(`Không thể xử lý URL. Lỗi: ${error.message}`);
      throw error;
    }
  }

  /**
   * Xử lý nội dung text
   * @param {String} text - Nội dung text
   * @param {Object} ctx - Context của Telegram
   */
  async processTextContent(text, ctx) {
    try {
      // Tạo topic từ text
      const mockTopic = {
        id: 'text-topic-' + Date.now(),
        name: text.split('\n')[0].substring(0, 50) || 'Custom Content',
        description: text.substring(0, 200),
        keywords: text.split(' ')
          .filter(word => word.length > 4)
          .slice(0, 10),
        is_active: true
      };
      
      // Tạo nguồn dữ liệu từ text
      const scrapedData = [{
        sourceId: 'text-source-' + Date.now(),
        sourceName: 'User Input',
        sourceUrl: 'telegram-input',
        timestamp: new Date().toISOString(),
        content: text
      }];
      
      await ctx.reply(`Đã nhận brief với độ dài ${text.length} ký tự. Đang tạo bài viết...`);
      
      // Tạo bài viết từ nội dung người dùng nhập - truyền isUserGenerated=true
      await this.createAndSendPost(scrapedData, mockTopic, true);
      
      await ctx.reply('Đã tạo bài viết từ brief và gửi vào group để duyệt!');
    } catch (error) {
      console.error('Lỗi khi xử lý nội dung text:', error);
      await ctx.reply(`Không thể xử lý nội dung. Lỗi: ${error.message}`);
      throw error;
    }
  }

  /**
   * Gửi bài viết đã chỉnh sửa vào group Telegram để phê duyệt
   * @param {Object} postData - Dữ liệu bài viết đã chỉnh sửa
   * @returns {Promise<Object>} - Kết quả gửi
   */
  async sendEditedPostForApproval(postData) {
    try {
      // Chuẩn bị nội dung tin nhắn
      let message = `<b>🔄 BÀI VIẾT ĐÃ CHỈNH SỬA CẦN DUYỆT</b>\n\n`;
      message += `<b>Tiêu đề:</b> ${postData.title}\n\n`;
      message += `<b>Loại chỉnh sửa:</b> ${postData.editType === 'content' ? 'Nội dung' : 'Hình ảnh'}\n`;
      message += `<b>Yêu cầu chỉnh sửa:</b> ${postData.editRequest}\n\n`;
      message += `<b>Nội dung:</b>\n${postData.content}\n\n`;
      message += `<b>Hướng dẫn:</b>\n`;
      message += `- Duyệt tất cả: Reply tin này với lệnh /approve\n`;
      message += `- Chỉ duyệt LinkedIn: Reply tin này với lệnh /approvelinkedin\n`;
      message += `- Chỉ duyệt Facebook: Reply tin này với lệnh /approvefacebook\n`;
      message += `- Từ chối: Reply tin này với lệnh /reject &lt;lý do&gt; (bắt buộc có lý do)\n`;
      message += `<b>Lưu ý:</b> Bài viết này đã được chỉnh sửa, không thể chỉnh sửa thêm.\n`;
      message += `<b>Lưu ý:</b> Bạn phải REPLY trực tiếp vào tin nhắn này khi sử dụng các lệnh trên.\n`;

      // Gửi tin nhắn đến tất cả các group trong danh sách
      let firstSentMessage = null;
      let firstGroupId = null;
      for (const groupId of this.groupIds) {
        try {
          console.log(`Đang gửi tin nhắn tới group ${groupId}`);
          const sentMessage = await this.bot.telegram.sendMessage(
            groupId,
            message,
            { parse_mode: 'HTML' }
          );
          
          if (!firstSentMessage) {
            firstSentMessage = sentMessage;
            firstGroupId = groupId;
          }
          
          // Nếu có imageUrls, gửi từng ảnh kèm caption
          if (Array.isArray(postData.imageUrls)) {
            for (const photo of postData.imageUrls) {
              if (Buffer.isBuffer(photo)) {
                // Gửi Buffer
                await this.bot.telegram.sendPhoto(
                  groupId,
                  { source: photo },
                  { caption: 'Hình ảnh cho bài viết' }
                );
              } else if (typeof photo === 'string') {
                // Gửi URL
                await this.bot.telegram.sendPhoto(
                  groupId,
                  photo,
                  { caption: 'Hình ảnh cho bài viết' }
                );
              }
            }
          } else if (postData.imageUrl) {
            // fallback cho trường hợp cũ
            await this.bot.telegram.sendPhoto(
              groupId,
              postData.imageUrl,
              { caption: 'Hình ảnh cho bài viết' }
            );
          }

          // Log chi tiết về tin nhắn gửi và các khoá sẽ lưu
          console.log('Gửi tin nhắn thành công:');
          console.log('Chat ID:', groupId);
          console.log('Message ID:', sentMessage.message_id);

          // Lưu bài viết với nhiều khóa khác nhau để dễ tìm kiếm sau này
          // 1. Lưu với message_id dạng số
          this.pendingPosts[sentMessage.message_id] = {
            ...postData,
            imageUrls: postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []),
            sourceData: postData.sourceData
          };
          console.log('Đã lưu với key dạng số:', sentMessage.message_id);
          
          // 2. Lưu với message_id dạng chuỗi
          const messageIdStr = sentMessage.message_id.toString();
          this.pendingPosts[messageIdStr] = {
            ...postData,
            imageUrls: postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []),
            sourceData: postData.sourceData
          };
          console.log('Đã lưu với key dạng chuỗi:', messageIdStr);
          
          // 3. Lưu với composite key
          const compositeKey = `${groupId}:${sentMessage.message_id}`;
          this.pendingPosts[compositeKey] = {
            ...postData,
            imageUrls: postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []),
            sourceData: postData.sourceData
          };
          console.log('Đã lưu với composite key:', compositeKey);
        } catch (error) {
          console.error(`Lỗi khi gửi tin nhắn tới group ${groupId}:`, error);
        }
      }
      
      if (!firstSentMessage) {
        throw new Error('Không thể gửi tin nhắn đến bất kỳ nhóm nào');
      }

      try {
        await pendingPostRepository.create({
          conversation_id: null,
          telegram_user_id: 0,
          telegram_chat_id: firstGroupId != null ? firstGroupId : this.groupIds[0],
          telegram_message_id: firstSentMessage.message_id,
          title: postData.title,
          content: postData.content,
          summary: postData.summary || null,
          image_urls: postData.imageUrls || (postData.imageUrl ? [postData.imageUrl] : []),
          image_prompt: postData.imagePrompt || null,
          source_data: postData.sourceData || {},
        });
      } catch (e) { console.error('Lỗi ghi pending_posts (edited):', e); }

      console.log('Tất cả các keys trong pendingPosts:', Object.keys(this.pendingPosts));
      return firstSentMessage;
    } catch (error) {
      console.error('Lỗi khi gửi bài viết vào group Telegram:', error);
      throw error;
    }
  }
}

// Thêm phương thức để contentGeneratorService có thể chỉnh sửa bài viết
contentGeneratorService.editArticle = async function(editPrompt, topic) {
  // Sử dụng lại hàm generateArticle nhưng với prompt khác
  return await this.generateArticle([{ content: editPrompt, sourceName: 'Edit Request', sourceUrl: 'internal' }], topic, true);
};

module.exports = new TelegramService(); 