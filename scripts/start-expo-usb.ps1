$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent

$adbCandidates = @(
    (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"),
    "C:\Android\Sdk\platform-tools\adb.exe",
    (Join-Path $root "tools\platform-tools\adb.exe")
)
$adb = $adbCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($adb) {
    $env:PATH = "$(Split-Path $adb -Parent);$env:PATH"
    $devices = @(& $adb devices 2>$null | Select-String "`tdevice$")
    foreach ($line in $devices) {
        $serial = ($line.ToString() -split "\s+")[0]
        if ($serial) {
            & $adb -s $serial reverse tcp:3000 tcp:3000 2>$null | Out-Null
            & $adb -s $serial reverse tcp:8081 tcp:8081 2>$null | Out-Null
            Write-Host "USB reverse OK: $serial (3000 + 8081)" -ForegroundColor Green
        }
    }
    if (-not $devices -or $devices.Count -eq 0) {
        Write-Host "Phone not on USB yet. Connect cable and allow USB debugging." -ForegroundColor Yellow
    }
} else {
    Write-Host "adb not found. Run: npm run phone:setup" -ForegroundColor Yellow
}

$env:REACT_NATIVE_PACKAGER_HOSTNAME = "127.0.0.1"
$env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:3000"

Set-Location (Join-Path $root "mobile")
npx expo start --dev-client --lan --port 8081
