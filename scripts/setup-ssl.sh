#!/usr/bin/env bash
# Obtain Let's Encrypt certs and copy into deploy/nginx/certs/
# Usage: sudo bash scripts/setup-ssl.sh api.yourdomain.com
set -euo pipefail

DOMAIN="${1:-}"
if [ -z "$DOMAIN" ]; then
  if [ -f .env.production ]; then
    DOMAIN=$(grep -E '^API_DOMAIN=' .env.production | cut -d= -f2- | tr -d '\r' || true)
  fi
fi
if [ -z "$DOMAIN" ]; then
  echo "Usage: sudo bash scripts/setup-ssl.sh <api.yourdomain.com>"
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CERT_DIR="$ROOT/deploy/nginx/certs"
mkdir -p "$CERT_DIR"

echo "=== SSL setup for $DOMAIN ==="

if ! command -v certbot >/dev/null 2>&1; then
  echo "Installing certbot..."
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update && apt-get install -y certbot
  elif command -v yum >/dev/null 2>&1; then
    yum install -y certbot
  else
    echo "Install certbot manually, then re-run this script."
    exit 1
  fi
fi

COMPOSE="docker compose --env-file $ROOT/.env.production -f $ROOT/docker-compose.prod.yml --profile with-nginx"
# certbot remembers these and runs them again at every renewal (its own timer does that twice a day).
# Port 80 has to be free for a few seconds, and nginx has to pick up the new certificate.
COPY="cp /etc/letsencrypt/live/$DOMAIN/fullchain.pem /etc/letsencrypt/live/$DOMAIN/privkey.pem $CERT_DIR/ && chmod 600 $CERT_DIR/privkey.pem"

CONTACT=(--register-unsafely-without-email)
if [ -n "${CERTBOT_EMAIL:-}" ]; then CONTACT=(-m "$CERTBOT_EMAIL"); fi

echo "[1/3] Requesting certificate..."
certbot certonly --standalone -d "$DOMAIN" --non-interactive --agree-tos \
  "${CONTACT[@]}" \
  --pre-hook "$COMPOSE stop nginx || true" \
  --deploy-hook "$COPY" \
  --post-hook "$COMPOSE start nginx || true" || {
  echo "Certbot failed. Ensure DNS points to this server and port 80 is open."
  exit 1
}

echo "[2/3] Copying certs..."
# The deploy hook only runs for a new certificate, not when a valid one was already there.
bash -c "$COPY"

echo "[3/3] Generating Nginx config..."
node "$ROOT/scripts/configure-nginx.mjs" --domain "$DOMAIN"

echo ""
echo "SSL ready. Start stack with HTTPS:"
echo "  npm run docker:prod:nginx"
echo "The certificate renews by itself. To test that: sudo certbot renew --dry-run"
