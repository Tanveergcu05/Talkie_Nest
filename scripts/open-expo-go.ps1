param(
    [int]$WaitSeconds = 18
)

$root = Split-Path $PSScriptRoot -Parent
$adb = Join-Path $root "tools\platform-tools\adb.exe"

Start-Sleep -Seconds $WaitSeconds

if (-not (Test-Path $adb)) { exit 0 }

Write-Host "Opening Expo Go on phone..." -ForegroundColor Cyan
& $adb shell am start -a android.intent.action.VIEW -d "exp://127.0.0.1:8081" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "Expo Go manually kholein aur URL enter karein: exp://127.0.0.1:8081" -ForegroundColor Yellow
}
