const axios = require('axios');
const { supabase } = require('../config/supabase');
require('dotenv').config();

/**
 * Service để thu thập dữ liệu từ các nguồn web
 */
class ScraperService {
  /**
   * Thu thập dữ liệu từ một nguồn cụ thể
   * @param {UUID} sourceId - ID của nguồn
   * @param {Array} keywords - Từ khóa để tìm kiếm
   * @returns {Promise<Object>} - Dữ liệu đã thu thập
   */
  async scrapeSource(sourceId, keywords = []) {
    try {
      // Lấy thông tin nguồn từ Supabase
      const { data: source, error } = await supabase
        .from('sources')
        .select('*')
        .eq('id', sourceId)
        .eq('is_active', true)
        .single();

      if (error || !source) {
        throw new Error('Nguồn không tồn tại hoặc không hoạt động');
      }

      // Trong thực tế, chúng ta sẽ sử dụng Puppeteer ở đây
      // Hiện tại, chúng ta sẽ sử dụng axios để lấy nội dung HTML
      const response = await axios.get(source.url);
      
      // Giả lập việc trích xuất dữ liệu từ HTML
      const scrapedData = {
        sourceId: source.id,
        sourceName: source.name,
        sourceUrl: source.url,
        timestamp: new Date().toISOString(),
        content: `Dữ liệu thu thập từ ${source.name} với các từ khóa: ${keywords.join(', ')}`,
        // Trong thực tế, chúng ta sẽ phân tích HTML và trích xuất dữ liệu thực tế
      };

      return scrapedData;
    } catch (error) {
      console.error(`Lỗi khi thu thập dữ liệu từ nguồn ${sourceId}:`, error);
      throw error;
    }
  }

  /**
   * Thu thập dữ liệu từ nhiều nguồn
   * @param {Array} sourceIds - Danh sách ID nguồn
   * @param {Array} keywords - Từ khóa để tìm kiếm
   * @returns {Promise<Array>} - Dữ liệu đã thu thập
   */
  async scrapeMultipleSources(sourceIds, keywords = []) {
    try {
      const scrapingPromises = sourceIds.map(id => this.scrapeSource(id, keywords));
      return await Promise.all(scrapingPromises);
    } catch (error) {
      console.error('Lỗi khi thu thập dữ liệu từ nhiều nguồn:', error);
      throw error;
    }
  }
}

module.exports = new ScraperService(); 