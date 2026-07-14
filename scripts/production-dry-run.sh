#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "=== TalkieNest Phase 11 — Production Dry Run ==="

FAILED=0
step() { echo ""; echo "[$1/6] $2"; }

step 1 "Validating secrets gitignore..."
node scripts/validate-secrets-gitignore.mjs || FAILED=1

step 2 "Validating EAS config..."
node scripts/validate-eas-config.mjs || FAILED=1

step 3 "Checking .env.production.example..."
test -f .env.production.example || { echo "Missing .env.production.example"; FAILED=1; }

step 4 "Building production bundle..."
npm run build || FAILED=1

CLEANUP_ENV=0
if command -v docker >/dev/null 2>&1; then
  if [ ! -f .env.production ]; then
    echo "No .env.production — creating temporary dry-run file..."
    JWT=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
    ADMIN=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
    PG=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
    cat > .env.production <<EOF
POSTGRES_USER=talkienest
POSTGRES_PASSWORD=$PG
POSTGRES_DB=talkienest
APP_PORT=3000
NODE_ENV=production
PORT=3000
APP_URL=http://localhost:3000
JWT_SECRET=$JWT
ADMIN_KEY=$ADMIN
CORS_ORIGIN=http://localhost:3000
TRUST_PROXY=true
LOG_LEVEL=info
EOF
    CLEANUP_ENV=1
  fi

  step 5 "Building Docker image..."
  docker compose -f docker-compose.prod.yml build app || FAILED=1

  step 6 "Starting Postgres + Redis + App..."
  docker compose -f docker-compose.prod.yml up -d || FAILED=1

  PORT=3000
  if grep -q '^APP_PORT=' .env.production 2>/dev/null; then
    PORT=$(grep '^APP_PORT=' .env.production | cut -d= -f2)
  fi

  HEALTHY=0
  for i in $(seq 1 45); do
    if curl -sf "http://localhost:${PORT}/health" >/tmp/tn-health.json 2>/dev/null; then
      cat /tmp/tn-health.json
      HEALTHY=1
      break
    fi
    sleep 2
  done
  if [ "$HEALTHY" -eq 0 ]; then
    echo "Health check timed out"
    FAILED=1
  fi

  [ "$CLEANUP_ENV" -eq 1 ] && rm -f .env.production
else
  step 5 "Docker not installed — skip"
  step 6 "Skipped"
fi

echo ""
if [ "$FAILED" -ne 0 ]; then
  echo "Dry run FAILED"
  exit 1
fi
echo "Dry run PASSED."
echo "See docs/PHASE11-PRODUCTION-QA-CHECKLIST.md"
