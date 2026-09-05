#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "=== TalkieNest Production Deploy ==="

if [ ! -f .env.production ]; then
  echo "Missing .env.production — copy from .env.production.example and fill values."
  exit 1
fi

echo "[1/5] Building production bundle..."
npm run build

echo "[2/5] Validating production env..."
node scripts/validate-production-env.mjs

echo "[3/5] Starting Postgres + Redis + App..."
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build

echo "[4/5] Waiting for health check..."
for i in $(seq 1 30); do
  if curl -sf "http://localhost:${APP_PORT:-3000}/health" >/dev/null 2>&1; then
    echo "Server is healthy."
    break
  fi
  sleep 2
  if [ "$i" -eq 30 ]; then
    echo "Health check timed out. Run: docker compose --env-file .env.production -f docker-compose.prod.yml logs app"
    exit 1
  fi
done

echo "[5/5] Running smoke tests..."
node scripts/smoke-test-production.mjs --url "http://localhost:${APP_PORT:-3000}" || exit 1

echo ""
echo "Optional: start Nginx with HTTPS"
echo "  sudo bash scripts/setup-ssl.sh api.yourdomain.com"
echo "  npm run docker:prod:nginx"
echo ""
echo "Deploy complete. API: http://localhost:${APP_PORT:-3000}"
echo "Health: http://localhost:${APP_PORT:-3000}/health"
