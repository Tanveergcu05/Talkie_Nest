# TalkieNest - Expo / EAS one-time setup
# Usage: npm run eas:setup

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

Write-Host ""
Write-Host "=== TalkieNest Expo / EAS Setup ===" -ForegroundColor Cyan
Write-Host ""

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "[ok] Created mobile/.env from .env.example"
} else {
  Write-Host "[ok] mobile/.env already exists"
}

function Get-ExistingProjectId {
  $id = $null
  if (Test-Path ".env") {
    $m = Select-String -Path ".env" -Pattern "^\s*EAS_PROJECT_ID=([^\s#]+)" -ErrorAction SilentlyContinue
    if ($m -and $m.Matches.Groups[1].Value.Trim().Length -gt 8) {
      $id = $m.Matches.Groups[1].Value.Trim()
    }
  }
  if (-not $id -and (Test-Path "app.json")) {
    $raw = Get-Content "app.json" -Raw
    if ($raw -match '"projectId"\s*:\s*"([^"]+)"') {
      $id = $Matches[1]
    }
  }
  return $id
}

$existingId = Get-ExistingProjectId
if ($existingId) {
  Write-Host "[ok] Already linked. EAS_PROJECT_ID=$existingId" -ForegroundColor Green
  Write-Host "[ok] Owner: adeel90"
  Write-Host "[ok] Project: https://expo.dev/accounts/adeel90/projects/talkienest"
  Write-Host ""
  Write-Host "=== EAS setup already complete ===" -ForegroundColor Green
  Write-Host "Next free step: Firebase google-services.json"
  Write-Host ""
  exit 0
}

Write-Host ""
Write-Host "Checking Expo login (may take ~15s)..."
$whoamiOut = & npx eas-cli whoami 2>&1 | Out-String
$loggedIn = ($LASTEXITCODE -eq 0) -and ($whoamiOut -notmatch "Not logged in")

if (-not $loggedIn) {
  Write-Host ""
  Write-Host "NOT LOGGED IN." -ForegroundColor Yellow
  Write-Host "Step 1: Open https://expo.dev/signup and create/login account"
  Write-Host "Step 2: Run this command:  npx eas-cli login"
  Write-Host "Step 3: After login run again:  npm run eas:setup"
  Write-Host ""
  try { Start-Process "https://expo.dev/signup" } catch {}
  exit 1
}

Write-Host "[ok] Logged in as: $($whoamiOut.Trim())"

Write-Host ""
Write-Host "Linking EAS project..."
& npx eas-cli init --force --non-interactive
if ($LASTEXITCODE -ne 0) {
  Write-Host "Note: dynamic app.config.ts may need manual projectId." -ForegroundColor Yellow
}

$projectId = Get-ExistingProjectId

if ($projectId) {
  $content = Get-Content ".env" -Raw
  if ($content -match "EAS_PROJECT_ID=") {
    $content = $content -replace "EAS_PROJECT_ID=.*", "EAS_PROJECT_ID=$projectId"
  } else {
    $content = "EAS_PROJECT_ID=$projectId`r`n" + $content
  }
  Set-Content -Path ".env" -Value $content -NoNewline
  Write-Host ""
  Write-Host "[ok] EAS_PROJECT_ID saved to mobile/.env: $projectId" -ForegroundColor Green
} else {
  Write-Host ""
  Write-Host "Project may be linked, but projectId was not auto-detected." -ForegroundColor Yellow
  Write-Host "Expo dashboard -> Project settings -> copy Project ID"
  Write-Host "Then put in mobile/.env:  EAS_PROJECT_ID=your-id-here"
}

Write-Host ""
Write-Host "=== EAS setup done ===" -ForegroundColor Green
Write-Host "Next: Firebase google-services.json"
Write-Host ""
