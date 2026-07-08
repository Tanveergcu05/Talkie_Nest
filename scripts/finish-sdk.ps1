$ErrorActionPreference = "Stop"
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$ndkZip = Join-Path $env:TEMP "ndk-r27b.zip"
$ndkDir = Join-Path $sdk "ndk\27.1.12297006"

if (Test-Path "$ndkDir\source.properties") {
    Write-Host "NDK already installed." -ForegroundColor Green
    exit 0
}

if (-not (Test-Path $ndkZip)) {
    Write-Host "NDK zip not found. Downloading..." -ForegroundColor Yellow
    curl.exe -L --retry 5 -C - -o $ndkZip "https://dl.google.com/android/repository/android-ndk-r27b-windows.zip"
}

$sizeMB = [math]::Round((Get-Item $ndkZip).Length / 1MB, 1)
Write-Host "NDK zip size: $sizeMB MB (need ~745 MB)" -ForegroundColor Cyan
if ((Get-Item $ndkZip).Length -lt 700MB) {
    Write-Host "Download incomplete. Resume:" -ForegroundColor Yellow
    Write-Host "  curl.exe -L --retry 5 -C - -o `"$ndkZip`" `"https://dl.google.com/android/repository/android-ndk-r27b-windows.zip`""
    exit 1
}

Write-Host "Extracting NDK (2-5 min)..." -ForegroundColor Cyan
$tmp = Join-Path $sdk "ndk\_tmp"
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
tar -xf $ndkZip -C $tmp
$inner = Get-ChildItem $tmp -Directory | Select-Object -First 1
New-Item -ItemType Directory -Force -Path (Join-Path $sdk "ndk") | Out-Null
if (Test-Path $ndkDir) { Remove-Item $ndkDir -Recurse -Force }
Move-Item $inner.FullName $ndkDir
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue

if (-not (Test-Path "$ndkDir\source.properties")) {
    Write-Host "NDK extract failed." -ForegroundColor Red
    exit 1
}

Write-Host "NDK ready. Ab chalao: npm run phone" -ForegroundColor Green
