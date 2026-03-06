/**
 * LLM Factory – Supervisor và Worker (content) mỗi loại dùng model + API key riêng từ env.
 * Supervisor: SUPERVISOR_PROVIDER, SUPERVISOR_MODEL, SUPERVISOR_API_KEY
 * Content worker: CONTENT_LLM_PROVIDER, CONTENT_LLM_MODEL, CONTENT_LLM_API_KEY (fallback LLM_*, GEMINI_*, OPENAI_*)
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const envLocalPath = path.resolve(process.cwd(), '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
} else {
  dotenv.config();
}

function _createGeminiClient(apiKey, modelName, options) {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature: options.temperature != null ? options.temperature : 0.7,
      maxOutputTokens: options.maxOutputTokens != null ? options.maxOutputTokens : 2048,
    },
  });
  return {
    async invoke(messages) {
      const parts = [];
      for (const m of messages) {
        if (m.role === 'system') parts.push({ text: '[System] ' + m.content });
        else if (m.role === 'user') parts.push({ text: m.content });
      }
      const text = parts.map(p => p.text).join('\n\n');
      const result = await model.generateContent(text);
      const response = result.response;
      if (!response || !response.text) throw new Error('Gemini không trả về text');
      return response.text();
    },
  };
}

function _createOpenAIClient(apiKey, modelName, options) {
  const { OpenAI } = require('openai');
  const openai = new OpenAI({ apiKey });
  return {
    async invoke(messages) {
      const apiMessages = messages.map(m => ({ role: m.role, content: m.content }));
      const res = await openai.chat.completions.create({
        model: modelName,
        messages: apiMessages,
        temperature: options.temperature != null ? options.temperature : 0.7,
        max_tokens: options.maxTokens != null ? options.maxTokens : 2048,
      });
      const content = res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content;
      if (content == null) throw new Error('OpenAI không trả về content');
      return content;
    },
  };
}

/**
 * Content worker LLM – dùng CONTENT_LLM_* (fallback LLM_*, GEMINI_*, OPENAI_*).
 * @param {Object} [options] - { provider?, model?, temperature?, maxTokens? } override env
 * @returns {Object} { invoke(messages): Promise<string> }
 */
function getChatModel(options) {
  options = options || {};
  const provider = (options.provider || process.env.CONTENT_LLM_PROVIDER || process.env.LLM_PROVIDER || 'gemini').toLowerCase();

  if (provider === 'gemini') {
    const apiKey = options.apiKey || process.env.CONTENT_LLM_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey) throw new Error('CONTENT_LLM_API_KEY hoặc GEMINI_API_KEY cần thiết cho content worker (gemini)');
    const modelName = options.model || process.env.CONTENT_LLM_MODEL || process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    return _createGeminiClient(apiKey, modelName, options);
  }

  if (provider === 'openai') {
    const apiKey = options.apiKey || process.env.CONTENT_LLM_API_KEY || process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('CONTENT_LLM_API_KEY hoặc OPENAI_API_KEY cần thiết cho content worker (openai)');
    const modelName = options.model || process.env.CONTENT_LLM_MODEL || process.env.OPENAI_MODEL || 'gpt-4.1-nano';
    return _createOpenAIClient(apiKey, modelName, options);
  }

  throw new Error('CONTENT_LLM_PROVIDER/LLM_PROVIDER không hỗ trợ: ' + provider + '. Dùng gemini hoặc openai.');
}

/**
 * Supervisor LLM – dùng SUPERVISOR_PROVIDER, SUPERVISOR_MODEL, SUPERVISOR_API_KEY (fallback GEMINI_*).
 * @returns {Object} { invoke(messages): Promise<string> }
 */
function getSupervisorModel() {
  const provider = (process.env.SUPERVISOR_PROVIDER || 'gemini').toLowerCase();
  const modelName = process.env.SUPERVISOR_MODEL || (provider === 'openai' ? 'gpt-4.1-nano' : 'gemini-2.0-pro');
  const apiKey = process.env.SUPERVISOR_API_KEY || (provider === 'openai' ? process.env.OPENAI_API_KEY : (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY));
  if (!apiKey) throw new Error('SUPERVISOR_API_KEY (hoặc GEMINI_API_KEY/OPENAI_API_KEY) cần thiết cho Supervisor');

  const opts = { temperature: 0.3, maxOutputTokens: 2048 };
  if (provider === 'gemini') return _createGeminiClient(apiKey, modelName, opts);
  if (provider === 'openai') return _createOpenAIClient(apiKey, modelName, opts);
  throw new Error('SUPERVISOR_PROVIDER không hỗ trợ: ' + provider + '. Dùng gemini hoặc openai.');
}

/**
 * Gọi LLM với system + user message.
 * @param {Object} chatModel - { invoke(messages) } từ getChatModel()
 * @param {string} systemContent
 * @param {string} userContent
 * @returns {Promise<string>}
 */
async function invokeWithSystemUser(chatModel, systemContent, userContent) {
  const messages = [
    { role: 'system', content: systemContent },
    { role: 'user', content: userContent },
  ];
  return chatModel.invoke(messages);
}

module.exports = {
  getChatModel,
  getSupervisorModel,
  invokeWithSystemUser,
};
