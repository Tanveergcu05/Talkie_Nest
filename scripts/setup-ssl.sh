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

echo "[1/4] Stopping services on port 80 if needed..."
docker compose -f "$ROOT/docker-compose.prod.yml" --profile with-nginx down 2>/dev/null || true

echo "[2/4] Requesting certificate..."
certbot certonly --standalone -d "$DOMAIN" --non-interactive --agree-tos -m "${CERTBOT_EMAIL:-admin@$DOMAIN}" || {
  echo "Certbot failed. Ensure DNS points to this server and port 80 is open."
  exit 1
}

echo "[3/4] Copying certs..."
cp "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" "$CERT_DIR/fullchain.pem"
cp "/etc/letsencrypt/live/$DOMAIN/privkey.pem" "$CERT_DIR/privkey.pem"
chmod 644 "$CERT_DIR/fullchain.pem"
chmod 600 "$CERT_DIR/privkey.pem"

echo "[4/4] Generating Nginx config..."
node "$ROOT/scripts/configure-nginx.mjs" --domain "$DOMAIN"

echo ""
echo "SSL ready. Start stack with HTTPS:"
echo "  npm run docker:prod:nginx"
echo ""
echo "Renewal (add to crontab):"
echo "  0 3 * * * certbot renew --quiet && cp /etc/letsencrypt/live/$DOMAIN/*.pem $CERT_DIR/ && docker compose -f $ROOT/docker-compose.prod.yml restart nginx"
