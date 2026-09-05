$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '=== TalkieNest Phase 12 — Full Production Deploy ===' -ForegroundColor Cyan

if (-not (Test-Path '.env.production')) {
  Write-Host 'Missing .env.production' -ForegroundColor Red
  Write-Host 'Run: node scripts/generate-production-env.mjs --domain api.yourdomain.com'
  Write-Host 'Then edit GOOGLE_PLAY_SERVICE_ACCOUNT_PATH and other credentials.'
  exit 1
}

# Configure Nginx if domain set
$domain = (Select-String -Path '.env.production' -Pattern '^API_DOMAIN=(.+)$' | Select-Object -First 1)
if ($domain) {
  Write-Host '[0/5] Configuring Nginx for' $domain.Matches.Groups[1].Value
  node scripts/configure-nginx.mjs
}

Write-Host '[1/6] Validating deployment readiness...'
npm run validate:deploy
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '[2/6] Validating production config...'
npm run validate:production
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '[3/6] Building and starting Docker stack...'
npm run build
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
if ($LASTEXITCODE -ne 0) { exit 1 }

$port = 3000
$match = Select-String -Path '.env.production' -Pattern '^APP_PORT=(.+)$' | Select-Object -First 1
if ($match) { $port = [int]$match.Matches.Groups[1].Value }

Write-Host '[4/6] Waiting for health check...'
$healthy = $false
for ($i = 1; $i -le 45; $i++) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:$port/health" -UseBasicParsing -TimeoutSec 5
    if ($r.StatusCode -eq 200) { $healthy = $true; break }
  } catch { Start-Sleep -Seconds 2 }
}
if (-not $healthy) {
  Write-Host 'Health check failed. Logs: docker compose -f docker-compose.prod.yml logs app' -ForegroundColor Red
  exit 1
}

Write-Host '[5/6] Running smoke tests...'
node scripts/smoke-test-production.mjs --url "http://localhost:$port"
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host '[6/6] Optional HTTPS:'
Write-Host '  npm run ssl:setup:sh api.yourdomain.com   # on Linux VPS'
Write-Host '  npm run docker:prod:nginx'
Write-Host ''
Write-Host 'Phase 12 server deploy complete.' -ForegroundColor Green
Write-Host 'Next: mobile EAS build + Play Store — see docs/PHASE12-DEPLOYMENT.md'
