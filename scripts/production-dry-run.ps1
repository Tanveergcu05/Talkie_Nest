$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '=== TalkieNest Production Dry Run (Phases 2–12) ===' -ForegroundColor Cyan

$failed = $false
$Total = 14
$ComposeBase = @('compose', '--env-file', '.env.production', '-f', 'docker-compose.prod.yml')

function Step($n, $msg) {
  Write-Host "`n[$n/$Total] $msg" -ForegroundColor Yellow
}

function Test-ProductionHealth($port) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:$port/health" -UseBasicParsing -TimeoutSec 5
    if ($r.StatusCode -ne 200) { return $null }
    return $r.Content | ConvertFrom-Json
  } catch {
    return $null
  }
}

Step 1 'Phase 9 ship manifest + readiness...'
node scripts/verify-ship.mjs --manifest-only
if ($LASTEXITCODE -ne 0) { $failed = $true }
npm run validate:ship
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 2 'Production QA automation (Phase 10)...'
npm run validate:qa
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 3 'Production dry-run automation (Phase 11)...'
npm run validate:dry-run
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 4 'Deployment automation (Phase 12)...'
npm run validate:deploy
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 5 'CI/CD + Dockerfile validation (Phase 7)...'
npm run validate:workflows
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 6 'Validating secrets gitignore...'
node scripts/validate-secrets-gitignore.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 7 'npm audit gate (production runtime)...'
node scripts/validate-audit.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 8 'Validating mobile / EAS release (Phase 8)...'
npm run validate:mobile
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 9 'Checking .env.production.example...'
if (-not (Test-Path '.env.production.example')) {
  Write-Host '  Missing .env.production.example' -ForegroundColor Red
  $failed = $true
} else {
  Write-Host '  OK' -ForegroundColor Green
}

Step 10 'Building production bundle + boot smoke (verify:bundle)...'
npm run build
if ($LASTEXITCODE -ne 0) { $failed = $true }
npm run verify:prod-bundle
if ($LASTEXITCODE -ne 0) { $failed = $true }
npm run verify:bundle
if ($LASTEXITCODE -ne 0) { $failed = $true }

$cleanupEnv = $false
if (-not (Test-Path '.env.production')) {
  Write-Host '  No .env.production — creating temporary dry-run file...' -ForegroundColor Yellow
  $jwt = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  $admin = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
  $docKey = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  $pg = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
  $redis = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
  @"
POSTGRES_USER=talkienest
POSTGRES_PASSWORD=$pg
POSTGRES_DB=talkienest
APP_PORT=3000
NODE_ENV=production
PORT=3000
APP_URL=http://localhost:3000
DATABASE_URL=postgresql://talkienest:$pg@postgres:5432/talkienest
REDIS_URL=redis://redis:6379
REDIS_PASSWORD=$redis
JWT_SECRET=$jwt
ADMIN_KEY=$admin
DOCUMENT_ENCRYPTION_KEY=$docKey
CORS_ORIGIN=http://localhost:3000
TRUST_PROXY=true
LOG_LEVEL=info
"@ | Set-Content -Encoding utf8 '.env.production'
  $cleanupEnv = $true
}

Step 11 'Validating .env.production (Redis/Postgres/auth)...'
node scripts/validate-production-env.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Step 12 'Docker not installed — skip stack test'
  Step 13 'Skipped'
  Step 14 'Skipped'
} else {
  Step 12 'Building Docker image...'
  docker @ComposeBase build app
  if ($LASTEXITCODE -ne 0) { $failed = $true }

  Step 13 'Starting Postgres + Redis + App (production mode)...'
  docker @ComposeBase up -d
  if ($LASTEXITCODE -ne 0) { $failed = $true }

  Step 14 'Health check + production smoke tests...'
  $port = 3000
  $match = Select-String -Path '.env.production' -Pattern '^APP_PORT=(.+)$' | Select-Object -First 1
  if ($match) { $port = [int]$match.Matches.Groups[1].Value }

  $healthy = $false
  for ($i = 1; $i -le 45; $i++) {
    $body = Test-ProductionHealth $port
    if ($body) {
      Write-Host "  Health: $($body | ConvertTo-Json -Compress)" -ForegroundColor Green
      if (-not $body.healthy) {
        Write-Host '  Warning: health endpoint returned degraded status' -ForegroundColor Yellow
        $failed = $true
      } elseif ($body.checks.database -ne 'ok' -or $body.checks.redis -ne 'ok') {
        Write-Host "  FAIL: database=$($body.checks.database) redis=$($body.checks.redis)" -ForegroundColor Red
        $failed = $true
      } else {
        $healthy = $true
      }
      break
    }
    Start-Sleep -Seconds 2
  }
  if ($healthy) {
    node scripts/smoke-test-production.mjs --url "http://localhost:$port"
    if ($LASTEXITCODE -ne 0) { $failed = $true }
  }
  if (-not $healthy -and -not $failed) {
    Write-Host '  Health check timed out. Logs: docker compose --env-file .env.production -f docker-compose.prod.yml logs app' -ForegroundColor Red
    $failed = $true
  }

  if ($cleanupEnv) {
    docker @ComposeBase down 2>$null
    Remove-Item '.env.production' -Force -ErrorAction SilentlyContinue
  }
}

Write-Host ''
if ($failed) {
  Write-Host 'Dry run FAILED — fix errors above.' -ForegroundColor Red
  exit 1
}

Write-Host 'Dry run PASSED (Phases 2–12 — deployment readiness verified).' -ForegroundColor Green
Write-Host 'Next: set real domain in .env.production, then:'
Write-Host '  npm run deploy:full'
Write-Host '  npm run mobile:eas:production'
