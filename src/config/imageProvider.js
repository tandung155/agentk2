/**
 * Image provider – tạo ảnh theo IMAGE_PROVIDER (openai | gemini).
 * Trả về URL string hoặc Buffer thống nhất cho Telegram/LinkedIn/Facebook.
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

/**
 * @param {string} prompt - Mô tả hình ảnh
 * @param {Object} [options] - { enhancePrompt?: boolean }
 * @returns {Promise<string|Buffer>} URL hoặc Buffer
 */
async function generateImage(prompt, options = {}) {
  const provider = (process.env.IMAGE_PROVIDER || 'openai').toLowerCase();

  const enhancedPrompt = (options.enhancePrompt === undefined || options.enhancePrompt === true)
    ? `Infographic or quote-style image: ${prompt}. Thiết kế dưới dạng infographic hoặc hình chứa quote, hiển thị rõ ràng các số liệu chính và trích dẫn nguồn. Phong cách chuyên nghiệp, hiện đại, phù hợp mạng xã hội doanh nghiệp.`
    : prompt;

  if (provider === 'openai') {
    return generateImageOpenAI(enhancedPrompt);
  }

  if (provider === 'gemini') {
    console.warn('IMAGE_PROVIDER=gemini chưa triển khai, dùng OpenAI.');
    return generateImageOpenAI(enhancedPrompt);
  }

  return generateImageOpenAI(enhancedPrompt);
}

async function generateImageOpenAI(prompt) {
  const { OpenAI } = require('openai');
  const apiKey = process.env.IMAGE_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('IMAGE_API_KEY hoặc OPENAI_API_KEY cần thiết cho IMAGE_PROVIDER=openai');
  }
  const model = process.env.IMAGE_MODEL || 'gpt-image-1';
  const openai = new OpenAI({ apiKey });
  const response = await openai.images.generate({
    model,
    prompt,
    n: 1,
    size: '1024x1024',
    background: 'auto',
    output_format: 'png',
    output_compression: 100,
    moderation: 'auto',
    quality: 'auto',
  });
  const imageData = response.data[0];
  if (imageData.url) return imageData.url;
  if (imageData.b64_json) return Buffer.from(imageData.b64_json, 'base64');
  throw new Error('OpenAI Image API không trả về url hoặc b64_json');
}

async function generateImageWithFallback(prompt, options = {}) {
  try {
    return await generateImage(prompt, options);
  } catch (err) {
    console.warn('Lỗi tạo hình ảnh, dùng ảnh mặc định:', err.message);
    return `https://picsum.photos/800/600?random=${Date.now()}&text=${encodeURIComponent(String(prompt).substring(0, 30))}`;
  }
}

module.exports = {
  generateImage: generateImageWithFallback,
};
