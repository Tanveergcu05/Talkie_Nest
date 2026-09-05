$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$OutDir = if ($args[0]) { $args[0] } else { Join-Path $Root 'backups' }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

if (-not (Test-Path '.env.production')) {
  Write-Host 'Missing .env.production' -ForegroundColor Red
  exit 1
}

$envVars = @{}
Get-Content '.env.production' | ForEach-Object {
  if ($_ -match '^([^#=]+)=(.*)$') { $envVars[$Matches[1].Trim()] = $Matches[2].Trim() }
}

$user = if ($envVars['POSTGRES_USER']) { $envVars['POSTGRES_USER'] } else { 'talkienest' }
$db = if ($envVars['POSTGRES_DB']) { $envVars['POSTGRES_DB'] } else { 'talkienest' }
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$file = Join-Path $OutDir "talkienest_$stamp.sql"

Write-Host "Backing up $db → $file"
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T postgres pg_dump -U $user $db | Set-Content -Encoding utf8 $file
Write-Host "Backup complete: $file"
