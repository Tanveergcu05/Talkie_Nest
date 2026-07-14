$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '=== TalkieNest Phase 11 — Production Dry Run ===' -ForegroundColor Cyan

$failed = $false

function Step($n, $total, $msg) {
  Write-Host "`n[$n/$total] $msg" -ForegroundColor Yellow
}

Step 1 6 'Validating secrets gitignore...'
node scripts/validate-secrets-gitignore.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 2 6 'Validating EAS config...'
node scripts/validate-eas-config.mjs
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 3 6 'Checking .env.production.example...'
if (-not (Test-Path '.env.production.example')) {
  Write-Host '  Missing .env.production.example' -ForegroundColor Red
  $failed = $true
} else {
  Write-Host '  OK' -ForegroundColor Green
}

Step 4 6 'Building production bundle (npm run build)...'
npm run build
if ($LASTEXITCODE -ne 0) { $failed = $true }

Step 5 6 'Building Docker image...'
$cleanupEnv = $false
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host '  Docker not installed — skip image build' -ForegroundColor Yellow
  Step 6 6 'Skipped (no Docker)'
} else {
  if (-not (Test-Path '.env.production')) {
    Write-Host '  No .env.production — creating temporary dry-run file...' -ForegroundColor Yellow
    $jwt = node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
    $admin = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
    $pg = node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
    @"
POSTGRES_USER=talkienest
POSTGRES_PASSWORD=$pg
POSTGRES_DB=talkienest
APP_PORT=3000
NODE_ENV=production
PORT=3000
APP_URL=http://localhost:3000
JWT_SECRET=$jwt
ADMIN_KEY=$admin
CORS_ORIGIN=http://localhost:3000
TRUST_PROXY=true
LOG_LEVEL=info
"@ | Set-Content -Encoding utf8 '.env.production.dryrun'
    Copy-Item '.env.production.dryrun' '.env.production' -Force
    $cleanupEnv = $true
  }

  docker compose -f docker-compose.prod.yml build app
  if ($LASTEXITCODE -ne 0) { $failed = $true }

  Step 6 6 'Starting Postgres + Redis + App (production mode)...'
  docker compose -f docker-compose.prod.yml up -d
  if ($LASTEXITCODE -ne 0) { $failed = $true } else {
    $port = 3000
    $match = Select-String -Path '.env.production' -Pattern '^APP_PORT=(.+)$' | Select-Object -First 1
    if ($match) { $port = [int]$match.Matches.Groups[1].Value }

    $healthy = $false
    for ($i = 1; $i -le 45; $i++) {
      try {
        $r = Invoke-WebRequest -Uri "http://localhost:$port/health" -UseBasicParsing -TimeoutSec 5
        if ($r.StatusCode -eq 200) {
          $body = $r.Content | ConvertFrom-Json
          Write-Host "  Health: $($r.Content)" -ForegroundColor Green
          if (-not $body.healthy) {
            Write-Host '  Warning: health endpoint returned degraded status' -ForegroundColor Yellow
          }
          $healthy = $true
          break
        }
      } catch { Start-Sleep -Seconds 2 }
    }
    if (-not $healthy) {
      Write-Host '  Health check timed out. Logs: docker compose -f docker-compose.prod.yml logs app' -ForegroundColor Red
      $failed = $true
    }
  }

  if ($cleanupEnv) {
    Remove-Item '.env.production' -Force -ErrorAction SilentlyContinue
    Remove-Item '.env.production.dryrun' -Force -ErrorAction SilentlyContinue
  }
}

Write-Host ''
if ($failed) {
  Write-Host 'Dry run FAILED — fix errors above.' -ForegroundColor Red
  exit 1
}

Write-Host 'Dry run PASSED.' -ForegroundColor Green
Write-Host 'Next: copy .env.production.example, set real URLs/secrets, then:'
Write-Host '  npm run deploy:full            # full Phase 12 deploy + smoke'
Write-Host '  npm run mobile:eas:production  # Android production AAB'
Write-Host 'See docs/PHASE12-DEPLOYMENT.md'
