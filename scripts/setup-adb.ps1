$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$toolsDir = Join-Path $root "tools"
$adb = Join-Path $toolsDir "platform-tools\adb.exe"

if (Test-Path $adb) {
    Write-Host "adb already installed:" $adb -ForegroundColor Green
    & $adb version
    exit 0
}

New-Item -ItemType Directory -Force -Path $toolsDir | Out-Null
$zip = Join-Path $env:TEMP "platform-tools.zip"
Write-Host "Downloading Android platform-tools (adb)..." -ForegroundColor Cyan
Invoke-WebRequest -Uri "https://dl.google.com/android/repository/platform-tools-latest-windows.zip" -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $toolsDir -Force
Remove-Item $zip -Force
Write-Host "Done:" $adb -ForegroundColor Green
& $adb version
