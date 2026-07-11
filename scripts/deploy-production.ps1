$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host '=== TalkieNest Production Deploy ===' -ForegroundColor Cyan

if (-not (Test-Path '.env.production')) {
  Write-Host 'Missing .env.production — copy from .env.production.example and fill values.' -ForegroundColor Red
  exit 1
}

Write-Host '[1/4] Building production bundle...'
npm run build

Write-Host '[2/4] Starting Postgres + Redis + App...'
docker compose -f docker-compose.prod.yml up -d --build

$port = 3000
if (Test-Path '.env.production') {
  $match = Select-String -Path '.env.production' -Pattern '^APP_PORT=(.+)$' | Select-Object -First 1
  if ($match) { $port = [int]$match.Matches.Groups[1].Value }
}

Write-Host '[3/4] Waiting for health check...'
$healthy = $false
for ($i = 1; $i -le 30; $i++) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:$port/health" -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -eq 200) { $healthy = $true; break }
  } catch { Start-Sleep -Seconds 2 }
}
if (-not $healthy) {
  Write-Host 'Health check timed out. Run: docker compose -f docker-compose.prod.yml logs app' -ForegroundColor Yellow
  exit 1
}

Write-Host '[4/4] Optional Nginx + HTTPS:'
Write-Host '  docker compose -f docker-compose.prod.yml --profile with-nginx up -d'
Write-Host ''
Write-Host "Deploy complete. Health: http://localhost:$port/health" -ForegroundColor Green
