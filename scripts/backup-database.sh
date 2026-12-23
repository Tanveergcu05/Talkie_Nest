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

STAMP=$(date +%Y%m%d_%H%M%S)
FILE="$OUT_DIR/talkienest_${STAMP}.sql.gz"

echo "Backing up database → $FILE"

docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' \
  | gzip > "$FILE"

MEDIA_FILE="$OUT_DIR/talkienest_media_${STAMP}.tar.gz"
echo "Backing up media → $MEDIA_FILE"
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T app \
  tar -C /app/data -czf - media > "$MEDIA_FILE"

# Keep two weeks, so that backups never fill the disk.
find "$OUT_DIR" -maxdepth 1 -name 'talkienest_*.gz' -mtime +14 -delete

echo "Backup complete: $FILE ($(du -h "$FILE" | cut -f1))"
