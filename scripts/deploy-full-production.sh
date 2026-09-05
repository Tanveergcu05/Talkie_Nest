#!/usr/bin/env bash
# Phase 12 — full production deploy with smoke tests
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "=== TalkieNest Phase 12 — Full Production Deploy ==="

if [ ! -f .env.production ]; then
  echo "Missing .env.production"
  echo "Run: node scripts/generate-production-env.mjs --domain api.yourdomain.com"
  exit 1
fi

if grep -q '^API_DOMAIN=' .env.production 2>/dev/null; then
  echo "[0/5] Configuring Nginx..."
  node scripts/configure-nginx.mjs
fi

echo "[1/6] Validating deployment readiness..."
npm run validate:deploy

echo "[2/6] Validating production config..."
npm run validate:production

echo "[3/6] Building and starting Docker stack..."
npm run build
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build

PORT=$(grep -E '^APP_PORT=' .env.production 2>/dev/null | cut -d= -f2 || echo 3000)

echo "[4/6] Waiting for health check..."
for i in $(seq 1 45); do
  if curl -sf "http://localhost:${PORT}/health" | grep -q '"healthy":true'; then
    break
  fi
  sleep 2
  if [ "$i" -eq 45 ]; then
    echo "Health check failed."
    docker compose -f docker-compose.prod.yml logs app
    exit 1
  fi
done

echo "[5/6] Running smoke tests..."
node scripts/smoke-test-production.mjs --url "http://localhost:${PORT}"

echo "[6/6] Optional HTTPS:"
echo "  sudo bash scripts/setup-ssl.sh api.yourdomain.com"
echo "  npm run docker:prod:nginx"
echo ""
echo "Phase 12 server deploy complete."
echo "Next: mobile EAS build + Play Store — see docs/PHASE12-DEPLOYMENT.md"
