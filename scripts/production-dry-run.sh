#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "=== TalkieNest Production Dry Run (Phases 2–12) ==="

FAILED=0
TOTAL=14
COMPOSE=(docker compose --env-file .env.production -f docker-compose.prod.yml)

step() { echo ""; echo "[$1/$TOTAL] $2"; }

step 1 "Phase 9 ship manifest + readiness..."
node scripts/verify-ship.mjs --manifest-only || FAILED=1
npm run validate:ship || FAILED=1

step 2 "Production QA automation (Phase 10)..."
npm run validate:qa || FAILED=1

step 3 "Production dry-run automation (Phase 11)..."
npm run validate:dry-run || FAILED=1

step 4 "Deployment automation (Phase 12)..."
npm run validate:deploy || FAILED=1

step 5 "CI/CD + Dockerfile validation (Phase 7)..."
npm run validate:workflows || FAILED=1

step 6 "Validating secrets gitignore..."
node scripts/validate-secrets-gitignore.mjs || FAILED=1

step 7 "npm audit gate (production runtime)..."
node scripts/validate-audit.mjs || FAILED=1

step 8 "Validating mobile / EAS release (Phase 8)..."
npm run validate:mobile || FAILED=1

step 9 "Checking .env.production.example..."
test -f .env.production.example || { echo "Missing .env.production.example"; FAILED=1; }

step 10 "Building production bundle + boot smoke..."
npm run build || FAILED=1
npm run verify:prod-bundle || FAILED=1
npm run verify:bundle || FAILED=1

CLEANUP_ENV=0
if [ ! -f .env.production ]; then
  echo "No .env.production — creating temporary dry-run file..."
  JWT=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
  ADMIN=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
  PG=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
  REDIS=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
  cat > .env.production <<EOF
POSTGRES_USER=talkienest
POSTGRES_PASSWORD=$PG
POSTGRES_DB=talkienest
APP_PORT=3000
NODE_ENV=production
PORT=3000
APP_URL=http://localhost:3000
DATABASE_URL=postgresql://talkienest:$PG@postgres:5432/talkienest
REDIS_URL=redis://redis:6379
REDIS_PASSWORD=$REDIS
JWT_SECRET=$JWT
ADMIN_KEY=$ADMIN
DOCUMENT_ENCRYPTION_KEY=$(openssl rand -hex 32)
CORS_ORIGIN=http://localhost:3000
TRUST_PROXY=true
LOG_LEVEL=info
EOF
  CLEANUP_ENV=1
fi

step 11 "Validating .env.production..."
node scripts/validate-production-env.mjs || FAILED=1

if command -v docker >/dev/null 2>&1; then
  step 12 "Building Docker image..."
  "${COMPOSE[@]}" build app || FAILED=1

  step 13 "Starting Postgres + Redis + App..."
  "${COMPOSE[@]}" up -d || FAILED=1

  step 14 "Health check + production smoke tests..."
  PORT=3000
  if grep -q '^APP_PORT=' .env.production 2>/dev/null; then
    PORT=$(grep '^APP_PORT=' .env.production | cut -d= -f2)
  fi

  HEALTHY=0
  for i in $(seq 1 45); do
    if curl -sf "http://localhost:${PORT}/health" >/tmp/tn-health.json 2>/dev/null; then
      cat /tmp/tn-health.json
      DB=$(node -e "console.log(JSON.parse(require('fs').readFileSync('/tmp/tn-health.json','utf8')).checks.database)")
      RD=$(node -e "console.log(JSON.parse(require('fs').readFileSync('/tmp/tn-health.json','utf8')).checks.redis)")
      if [ "$DB" = "ok" ] && [ "$RD" = "ok" ]; then
        HEALTHY=1
      else
        echo "FAIL: database=$DB redis=$RD"
        FAILED=1
      fi
      break
    fi
    sleep 2
  done
  if [ "$HEALTHY" -eq 0 ] && [ "$FAILED" -eq 0 ]; then
    echo "Health check timed out"
    FAILED=1
  fi

  if [ "$HEALTHY" -eq 1 ]; then
    node scripts/smoke-test-production.mjs --url "http://localhost:${PORT}" || FAILED=1
  fi

  if [ "$CLEANUP_ENV" -eq 1 ]; then
    "${COMPOSE[@]}" down 2>/dev/null || true
    rm -f .env.production
  fi
else
  step 12 "Docker not installed — skip"
  step 13 "Skipped"
  step 14 "Skipped"
fi

echo ""
if [ "$FAILED" -ne 0 ]; then
  echo "Dry run FAILED"
  exit 1
fi
echo "Dry run PASSED (Phases 2–12 — deployment readiness verified)."
