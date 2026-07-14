$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $Root 'mobile')

Write-Host '=== TalkieNest EAS Production Setup ===' -ForegroundColor Cyan

if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js/npx required.' -ForegroundColor Red
  exit 1
}

Write-Host '[1/5] Validating EAS config...'
Set-Location $Root
node scripts/validate-eas-config.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }
Set-Location (Join-Path $Root 'mobile')

Write-Host '[2/5] Installing mobile dependencies...'
npm install

Write-Host '[3/5] Checking EAS CLI...'
npx eas-cli --version

Write-Host '[4/5] Next steps (run manually if not done):'
Write-Host '  npx eas login'
Write-Host '  npx eas init'
Write-Host '  npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.YOURDOMAIN.com'
Write-Host '  npx eas secret:create --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value https://api.YOURDOMAIN.com/privacy-policy'
Write-Host '  npx eas secret:create --name EXPO_PUBLIC_TERMS_OF_SERVICE_URL --value https://api.YOURDOMAIN.com/terms-of-service'
Write-Host '  npx eas secret:create --name EXPO_PUBLIC_SUPPORT_EMAIL --value support@talkienest.com'

Write-Host '[5/5] Build commands:'
Write-Host '  npm run eas:production'
Write-Host ''
Write-Host 'See docs/PHASE12-DEPLOYMENT.md and mobile/store/submit-checklist.md' -ForegroundColor Green
