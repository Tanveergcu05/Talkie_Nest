#!/usr/bin/env bash
# Backup the PostgreSQL database and the photos, videos and voice notes from production Docker stack
# Usage: bash scripts/backup-database.sh [output-dir]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
OUT_DIR="${1:-$ROOT/backups}"
mkdir -p "$OUT_DIR"

if [ ! -f .env.production ]; then
  echo "Missing .env.production"
  exit 1
fi

# shellcheck disable=SC1091
set -a
source .env.production
set +a

STAMP=$(date +%Y%m%d_%H%M%S)
FILE="$OUT_DIR/talkienest_${STAMP}.sql.gz"

echo "Backing up ${POSTGRES_DB:-talkienest} → $FILE"

docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U "${POSTGRES_USER:-talkienest}" "${POSTGRES_DB:-talkienest}" \
  | gzip > "$FILE"

MEDIA_FILE="$OUT_DIR/talkienest_media_${STAMP}.tar.gz"
echo "Backing up media → $MEDIA_FILE"
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T app \
  tar -C /app/data -czf - media > "$MEDIA_FILE"

echo "Backup complete: $FILE ($(du -h "$FILE" | cut -f1))"
