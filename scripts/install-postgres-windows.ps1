# Unattended PostgreSQL 16 install for TalkieNest local testing (Windows).
# Requires Administrator PowerShell.
param(
  [string]$Installer = "c:\dev\Talkie_Nest\.local-deps\postgresql-16.6-1-windows-x64.exe",
  [string]$SuperPassword = "talkienest",
  [string]$InstallDir = "C:\Program Files\PostgreSQL\16"
)

$ErrorActionPreference = "Stop"

if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator
)) {
  Write-Host "Re-launching as Administrator..."
  Start-Process powershell -Verb RunAs -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$PSCommandPath`""
  ) -Wait
  exit $LASTEXITCODE
}

if (-not (Test-Path $Installer)) {
  throw "Installer not found: $Installer — wait for download to finish"
}

Write-Host "Installing PostgreSQL 16 (unattended)..."
$args = @(
  "--mode", "unattended",
  "--unattendedmodeui", "none",
  "--superpassword", $SuperPassword,
  "--servicename", "postgresql-x64-16",
  "--serviceaccount", "NT AUTHORITY\NetworkService",
  "--serverport", "5432",
  "--prefix", $InstallDir,
  "--datadir", "$InstallDir\data",
  "--locale", "English, United States"
)
$p = Start-Process -FilePath $Installer -ArgumentList $args -Wait -PassThru
if ($p.ExitCode -ne 0) {
  throw "PostgreSQL installer failed with exit $($p.ExitCode)"
}

$env:Path = "$InstallDir\bin;" + $env:Path
$env:PGPASSWORD = $SuperPassword

Write-Host "Creating talkienest role + database..."
& psql -U postgres -h localhost -p 5432 -c "DO `$`$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'talkienest') THEN CREATE ROLE talkienest LOGIN PASSWORD 'talkienest'; END IF; END `$`$;"
& psql -U postgres -h localhost -p 5432 -c "SELECT 1 FROM pg_database WHERE datname = 'talkienest'" | Out-Null
$dbExists = & psql -U postgres -h localhost -p 5432 -tAc "SELECT 1 FROM pg_database WHERE datname='talkienest'"
if ($dbExists.Trim() -ne "1") {
  & psql -U postgres -h localhost -p 5432 -c "CREATE DATABASE talkienest OWNER talkienest;"
} else {
  & psql -U postgres -h localhost -p 5432 -c "ALTER DATABASE talkienest OWNER TO talkienest;"
}
& psql -U postgres -h localhost -p 5432 -c "GRANT ALL PRIVILEGES ON DATABASE talkienest TO talkienest;"

Write-Host "PostgreSQL ready: postgresql://talkienest:talkienest@localhost:5432/talkienest"
Write-Host "Next: cd c:\dev\Talkie_Nest; npm run db:migrate; npm run dev"
