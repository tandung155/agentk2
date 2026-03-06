# Backend + API + Telegram bot (Node)
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies (npm install để tránh lỗi lock file out of sync; dev deps cần cho scheduler tại runtime)
RUN npm install

# Copy source
COPY . .

# App đọc env từ process (docker-compose/env_file) hoặc .env
ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "src/index.js"]
