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

# PowerShell pipes would damage binary data, so the archive is made in the container and copied out.
$mediaFile = Join-Path $OutDir "talkienest_media_$stamp.tar.gz"
Write-Host "Backing up media → $mediaFile"
$compose = @('compose', '--env-file', '.env.production', '-f', 'docker-compose.prod.yml')
docker @compose exec -T app tar -C /app/data -czf /tmp/media.tar.gz media
docker @compose cp app:/tmp/media.tar.gz $mediaFile
docker @compose exec -T app rm /tmp/media.tar.gz

Write-Host "Backup complete: $file"
