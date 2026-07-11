$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $Root 'mobile')

Write-Host '=== TalkieNest EAS Production Setup ===' -ForegroundColor Cyan

if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js/npx required.' -ForegroundColor Red
  exit 1
}

Write-Host '[1/4] Installing mobile dependencies...'
npm install

Write-Host '[2/4] Checking EAS CLI...'
npx eas-cli --version

Write-Host '[3/4] Next steps (run manually if not done):'
Write-Host '  npx eas login'
Write-Host '  npx eas init'
Write-Host '  npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.YOURDOMAIN.com'
Write-Host '  npx eas secret:create --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value https://api.YOURDOMAIN.com/privacy-policy'

Write-Host '[4/4] Build production AAB:'
Write-Host '  npm run eas:production'
Write-Host ''
Write-Host 'See mobile/store/README.md and submit-checklist.md' -ForegroundColor Green
