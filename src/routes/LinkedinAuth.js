const express = require('express');
const router = express.Router();
const linkedinService = require('../services/linkedinService');
const fs = require('fs');
const path = require('path');

// Route để redirect đến LinkedIn login
router.get('/auth', (req, res) => {
  const authUrl = linkedinService.getAuthorizationUrl();
  res.redirect(authUrl);
});

// Route callback sau khi login LinkedIn
router.get('/callback', async (req, res) => {
  try {
    const { code } = req.query;
    const accessToken = await linkedinService.authenticate(code);
    
    // Lưu token vào .env.local
    const envPath = path.join(process.cwd(), '.env.local');
    let envContent = fs.readFileSync(envPath, 'utf8');
    
    if (envContent.includes('LINKEDIN_ACCESS_TOKEN=')) {
      envContent = envContent.replace(
        /LINKEDIN_ACCESS_TOKEN=.*/,
        `LINKEDIN_ACCESS_TOKEN=${accessToken}`
      );
    } else {
      envContent += `\nLINKEDIN_ACCESS_TOKEN=${accessToken}\n`;
    }
    
    fs.writeFileSync(envPath, envContent);
    
    res.send('Đã xác thực thành công với LinkedIn! Bạn có thể đóng tab này.');
  } catch (error) {
    console.error('Lỗi xác thực:', error);
    res.status(500).send('Xác thực thất bại: ' + error.message);
  }
});

module.exports = router;
