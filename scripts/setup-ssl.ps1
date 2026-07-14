$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$Domain = $args[0]
if (-not $Domain -and (Test-Path '.env.production')) {
  $line = Select-String -Path '.env.production' -Pattern '^API_DOMAIN=(.+)$' | Select-Object -First 1
  if ($line) { $Domain = $line.Matches.Groups[1].Value.Trim() }
}
if (-not $Domain) {
  Write-Host 'Usage: scripts/setup-ssl.ps1 api.yourdomain.com' -ForegroundColor Red
  Write-Host 'Note: Let''s Encrypt on Windows VPS — run setup-ssl.sh on Linux server instead.'
  exit 1
}

$CertDir = Join-Path $Root 'deploy\nginx\certs'
New-Item -ItemType Directory -Force -Path $CertDir | Out-Null

Write-Host "=== SSL setup for $Domain ===" -ForegroundColor Cyan
Write-Host ''
Write-Host 'On Linux VPS (recommended), run:' -ForegroundColor Yellow
Write-Host "  sudo bash scripts/setup-ssl.sh $Domain"
Write-Host ''
Write-Host 'Manual steps if certs already exist:' -ForegroundColor Yellow
Write-Host "  1. Copy fullchain.pem and privkey.pem to deploy/nginx/certs/"
Write-Host "  2. node scripts/configure-nginx.mjs --domain $Domain"
Write-Host '  3. npm run docker:prod:nginx'

node scripts/configure-nginx.mjs --domain $Domain
