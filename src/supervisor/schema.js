/**
 * Supervisor output schema (JSON).
 * action: enum; reply_text: string (bắt buộc khi reply_only hoặc cần hỏi lại); slots: object.
 */
const ACTIONS = [
  'reply_only',
  'create_post_from_url',
  'create_post_from_brief',
  'edit_content',
  'edit_image',
  'approve_post',
  'reject_post',
  'cancel',
  'add_form',
  'delete_form',
  'list_forms',
  'fill_form',
];

const SLOT_KEYS = [
  'url',
  'brief',
  'channel',
  'post_ref',
  'edit_request',
  'reject_reason',
  'form_id',
  'form_name',
  'file_id',
  'confirm_duplicate',
];

/**
 * Parse raw LLM text thành { action, reply_text, slots }.
 * Nếu không parse được, trả action=reply_only, reply_text fallback.
 * @param {string} raw
 * @returns {{ action: string, reply_text: string, slots: Object }}
 */
function parseSupervisorOutput(raw) {
  const fallback = {
    action: 'reply_only',
    reply_text: 'Xin lỗi, tôi chưa hiểu. Bạn nói rõ hơn được không?',
    slots: {},
  };
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  try {
    let jsonStr = trimmed;
    const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
    if (jsonMatch) jsonStr = jsonMatch[0];
    const parsed = JSON.parse(jsonStr);
    const action = parsed.action && ACTIONS.includes(parsed.action) ? parsed.action : 'reply_only';
    const reply_text =
      typeof parsed.reply_text === 'string' && parsed.reply_text.length > 0
        ? parsed.reply_text
        : fallback.reply_text;
    const slots = parsed.slots && typeof parsed.slots === 'object' ? parsed.slots : {};
    return { action, reply_text, slots };
  } catch (e) {
    return fallback;
  }
}

module.exports = {
  ACTIONS,
  SLOT_KEYS,
  parseSupervisorOutput,
};
