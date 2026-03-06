/**
 * Node: generate_images – tạo N ảnh từ optimizedImagePrompt (imageProvider), N = imageCount.
 */
const imageProvider = require('../../config/imageProvider');

/**
 * @param {Object} state - { optimizedImagePrompt, sheetData, defaultConfig }
 * @returns {Promise<{ imageUrls: Array<string|Buffer> }>}
 */
async function generateImagesNode(state) {
  const prompt = state.optimizedImagePrompt || '';
  const sheetData = state.sheetData || {};
  const defaultConfig = state.defaultConfig || {};
  const imageConfig = defaultConfig.image || {};
  const imageCount = Math.max(1, parseInt(sheetData.imageCount, 10) || imageConfig.count || 1);

  const imageUrls = [];
  for (let i = 0; i < imageCount; i++) {
    const urlOrBuffer = await imageProvider.generateImage(prompt);
    imageUrls.push(urlOrBuffer);
  }
  return { imageUrls };
}

module.exports = { generateImagesNode };
