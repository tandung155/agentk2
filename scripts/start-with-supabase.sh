#!/usr/bin/env bash
# Một lệnh start: Supabase DB (local) + App (Docker).
# Chạy: ./scripts/start-with-supabase.sh   hoặc  bash scripts/start-with-supabase.sh
set -e
cd "$(dirname "$0")/.."

echo "==> 1. Khởi động Supabase (local Docker)..."
if ! command -v supabase &>/dev/null; then
  echo "Cần cài Supabase CLI: https://supabase.com/docs/guides/cli"
  exit 1
fi
supabase start

echo ""
echo "==> 2. Kiểm tra .env cho Docker..."
if [ ! -f .env ]; then
  if [ -f .env.example ]; then
    cp .env.example .env
    echo "Đã tạo .env từ .env.example. Hãy sửa .env: SUPABASE_URL và keys từ 'supabase status'."
  else
    echo "Thiếu .env. Tạo file .env với SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY."
    exit 1
  fi
fi
# App trong Docker cần trỏ Supabase trên host
if ! grep -q 'SUPABASE_URL=.*host.docker.internal' .env 2>/dev/null; then
  echo "Gợi ý: Trong .env đặt SUPABASE_URL=http://host.docker.internal:54321 khi chạy app bằng Docker."
fi

echo ""
echo "==> 3. Build và chạy app (Docker)..."
docker compose up -d --build

echo ""
echo "Xong. API: http://localhost:3000"
echo "Supabase Studio: chạy 'supabase status' để xem URL (thường http://127.0.0.1:54323)"
