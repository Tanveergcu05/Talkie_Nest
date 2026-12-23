#!/usr/bin/env bash
# Put a backup back: the database and the photos, videos and voice notes of the same moment.
# Everything that is in the database now is replaced.
# Usage: bash scripts/restore-backup.sh 20261223_020000 [backup-dir]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
STAMP="${1:?Usage: bash scripts/restore-backup.sh <date_time> [backup-dir]}"
DIR="${2:-$ROOT/backups}"
SQL="$DIR/talkienest_${STAMP}.sql.gz"
MEDIA="$DIR/talkienest_media_${STAMP}.tar.gz"
gzip -t "$SQL" "$MEDIA"

read -r -p "Replace the live data with the backup of $STAMP? Type yes: " ANSWER
[ "$ANSWER" = yes ] || exit 1

COMPOSE=(docker compose --env-file .env.production -f docker-compose.prod.yml)

"${COMPOSE[@]}" stop app
"${COMPOSE[@]}" exec -T postgres sh -c \
  'dropdb -U "$POSTGRES_USER" --if-exists --force --maintenance-db=template1 "$POSTGRES_DB"
   createdb -U "$POSTGRES_USER" --maintenance-db=template1 "$POSTGRES_DB"'
gunzip -c "$SQL" | "${COMPOSE[@]}" exec -T postgres \
  sh -c 'psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" "$POSTGRES_DB"' > /dev/null
"${COMPOSE[@]}" run --rm -T --no-deps app sh -c 'rm -rf /app/data/media/* && tar -C /app/data -xzf -' < "$MEDIA"
"${COMPOSE[@]}" start app
echo "Restored $STAMP."
