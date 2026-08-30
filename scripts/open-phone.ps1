# Fast path: open already-installed TalkieNest on USB phone (NO rebuild).
# For a fresh native APK: npm run phone:rebuild
$ErrorActionPreference = "Continue"
$root = Split-Path $PSScriptRoot -Parent

$adbCandidates = @(
    (Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"),
    "C:\Android\Sdk\platform-tools\adb.exe",
    (Join-Path $root "tools\platform-tools\adb.exe")
)
$adb = $adbCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $adb) {
    Write-Host "adb nahi mila. Phone USB + Android SDK platform-tools chahiye." -ForegroundColor Red
    exit 1
}

$env:PATH = "$(Split-Path $adb -Parent);$env:PATH"

Write-Host "TalkieNest USB launch..." -ForegroundColor Cyan
& $adb kill-server 2>$null | Out-Null
Start-Sleep -Milliseconds 400
& $adb start-server 2>$null | Out-Null

function Invoke-CurlOk {
    param(
        [Parameter(Mandatory = $true)][string]$Url,
        [int]$TimeoutSec = 3,
        [string]$BodyMatch = ''
    )
    try {
        if ($BodyMatch) {
            $body = & curl.exe -s -m $TimeoutSec $Url 2>$null
            return ($body -match $BodyMatch)
        }
        $code = & curl.exe -s -m $TimeoutSec -o NUL -w "%{http_code}" $Url 2>$null
        return ($code -eq '200')
    } catch {
        return $false
    }
}

function Invoke-AdbSoft {
    param(
        [Parameter(Mandatory = $true)][string]$Serial,
        [Parameter(Mandatory = $true)][string[]]$AdbArgs
    )
    # Some OEM shells write to stderr even on success; never fail the script for that.
    try {
        & $adb -s $Serial @AdbArgs 2>$null | Out-Null
    } catch {
        # ignore
    }
}

function Test-ApiReady {
    foreach ($path in @('/live', '/api/health', '/health')) {
        if (Invoke-CurlOk -Url "http://127.0.0.1:3000$path" -TimeoutSec 2) { return $true }
    }
    return $false
}

function Test-MetroReady {
    if (Invoke-CurlOk -Url "http://127.0.0.1:8081/status" -TimeoutSec 3) { return $true }
    return (Invoke-CurlOk -Url "http://127.0.0.1:8081/status" -TimeoutSec 3 -BodyMatch 'running')
}

function Stop-MetroListeners {
    $conns = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
        }
    }
    Start-Sleep -Seconds 1
}

function Start-MetroLan {
    Write-Host "Metro start (LAN / Dev Client)..." -ForegroundColor Cyan
    if (Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue) {
        if (Test-MetroReady) {
            Write-Host "  Metro already running on :8081" -ForegroundColor Green
            return $true
        }
        Write-Host "  Purana Metro respond nahi kar raha - restart..." -ForegroundColor DarkGray
        Stop-MetroListeners
    }

    New-Item -ItemType Directory -Force -Path (Join-Path $root ".tmp") | Out-Null
    $metroLog = Join-Path $root ".tmp\phone-metro.log"
    $metroErr = Join-Path $root ".tmp\phone-metro.err.log"

    $env:REACT_NATIVE_PACKAGER_HOSTNAME = "127.0.0.1"
    $env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:3000"

    Start-Process -FilePath "npx.cmd" `
        -ArgumentList "expo","start","--dev-client","--lan","--port","8081" `
        -WorkingDirectory (Join-Path $root "mobile") `
        -WindowStyle Hidden `
        -RedirectStandardOutput $metroLog `
        -RedirectStandardError $metroErr | Out-Null
    for ($i = 1; $i -le 90; $i++) {
        Start-Sleep -Seconds 1
        if (Test-MetroReady) {
            Write-Host "  Metro ready: http://127.0.0.1:8081" -ForegroundColor Green
            return $true
        }
        if ($i % 10 -eq 0) { Write-Host "  Waiting Metro ($i/90)..." -ForegroundColor DarkGray }
    }
    Write-Host "  Metro log: $metroLog" -ForegroundColor DarkGray
    return $false
}

$deviceLines = @(& $adb devices 2>$null | Select-String "`tdevice$")
if (-not $deviceLines -or $deviceLines.Count -eq 0) {
    Write-Host "Phone connected nahi. USB debugging on karein." -ForegroundColor Yellow
    & $adb devices
    exit 1
}

$deviceIds = @()
foreach ($line in $deviceLines) {
    $serial = ($line.ToString() -split "\s+")[0]
    if ($serial) { $deviceIds += $serial }
}

$anyInstalled = $false
foreach ($serial in $deviceIds) {
    $installed = (& $adb -s $serial shell pm path com.talkienest.app 2>$null | Out-String).Trim()
    if ($installed) { $anyInstalled = $true; break }
}
if (-not $anyInstalled) {
    Write-Host "TalkieNest install nahi. Pehle ek dafa: npm run phone:rebuild" -ForegroundColor Yellow
    exit 1
}

# Start API only if not already running
$apiStartedHere = $false
if (-not (Test-ApiReady)) {
    Write-Host "API start ho rahi hai..." -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path (Join-Path $root ".tmp") | Out-Null
    $apiLogOut = Join-Path $root ".tmp\phone-api.log"
    $apiLogErr = Join-Path $root ".tmp\phone-api.err.log"
    Start-Process -FilePath "npx.cmd" `
        -ArgumentList "tsx","server.ts" `
        -WorkingDirectory $root `
        -WindowStyle Hidden `
        -RedirectStandardOutput $apiLogOut `
        -RedirectStandardError $apiLogErr | Out-Null
    $apiStartedHere = $true
    $ready = $false
    for ($i = 1; $i -le 60; $i++) {
        Start-Sleep -Seconds 1
        if (Test-ApiReady) { $ready = $true; break }
        if ($i % 10 -eq 0) { Write-Host "  Waiting API ($i/60)..." -ForegroundColor DarkGray }
    }
    if (-not $ready) {
        Write-Host "API ready nahi hui. Pehle yeh chalao:" -ForegroundColor Red
        Write-Host "  cd C:\dev\Talkie_Nest" -ForegroundColor Yellow
        Write-Host "  npm run dev" -ForegroundColor Yellow
        Write-Host "Phir dobara: npm run phone" -ForegroundColor Yellow
        if (Test-Path $apiLogErr) {
            $tail = Get-Content $apiLogErr -Tail 5 -ErrorAction SilentlyContinue
            if ($tail) { Write-Host ($tail -join "`n") -ForegroundColor DarkGray }
        }
        exit 1
    }
    Write-Host "API ready: http://127.0.0.1:3000" -ForegroundColor Green
}

foreach ($serial in $deviceIds) {
    Invoke-AdbSoft -Serial $serial -AdbArgs @("reverse","tcp:3000","tcp:3000")
    Invoke-AdbSoft -Serial $serial -AdbArgs @("reverse","tcp:8081","tcp:8081")
    Write-Host "USB reverse OK: $serial" -ForegroundColor Green
}

if (Test-MetroReady) {
    Write-Host "Metro pehle se chal raha hai (:8081)" -ForegroundColor Green
} else {
    if (-not (Start-MetroLan)) {
        Write-Host "Metro ready nahi hua. App Dev Client screen pe atak sakti hai." -ForegroundColor Red
        Write-Host "Manual: cd mobile" -ForegroundColor Yellow
        Write-Host "Phir: npx expo start --dev-client --lan" -ForegroundColor Yellow
        exit 1
    }
}

# Deep-link straight into the Metro bundle (skip Dev Client Connect screen)
$metroUrl = [System.Uri]::EscapeDataString("http://127.0.0.1:8081")
$deepLink = "exp+talkienest://expo-development-client/?url=$metroUrl"

Write-Host "App open ho rahi hai..." -ForegroundColor Cyan
foreach ($serial in $deviceIds) {
    $pkg = (& $adb -s $serial shell pm path com.talkienest.app 2>$null | Out-String).Trim()
    if (-not $pkg) {
        Write-Host "SKIP: $serial pe TalkieNest install nahi" -ForegroundColor Yellow
        continue
    }

    Invoke-AdbSoft -Serial $serial -AdbArgs @("shell","input","keyevent","224")
    Invoke-AdbSoft -Serial $serial -AdbArgs @("shell","wm","dismiss-keyguard")
    Invoke-AdbSoft -Serial $serial -AdbArgs @("shell","am","force-stop","com.talkienest.app")
    Start-Sleep -Milliseconds 500

    # Prefer deep link so JS loads automatically on every OEM
    $startOut = & $adb -s $serial shell am start -W -a android.intent.action.VIEW -d $deepLink com.talkienest.app 2>&1 | Out-String
    $pidApp = (& $adb -s $serial shell pidof com.talkienest.app 2>$null | Out-String).Trim()
    if (-not $pidApp) {
        $startOut = & $adb -s $serial shell am start -W -n com.talkienest.app/.MainActivity 2>&1 | Out-String
        $pidApp = (& $adb -s $serial shell pidof com.talkienest.app 2>$null | Out-String).Trim()
    }

    if ($pidApp) {
        Write-Host "OK: $serial pe TalkieNest chal rahi hai (pid $pidApp)" -ForegroundColor Green
    } else {
        Write-Host "WARN: $serial pe launch confirm nahi hua." -ForegroundColor Yellow
        if ($startOut) { Write-Host $startOut }
        Write-Host "Phone pe TalkieNest icon se kholo, ya: npm run phone:rebuild" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "DONE." -ForegroundColor Green
Write-Host "Rozana tez:     npm run phone" -ForegroundColor Cyan
Write-Host "Nayi APK build: npm run phone:rebuild  (slow)" -ForegroundColor DarkGray
if ($apiStartedHere) {
    Write-Host "API background mein chal rahi hai - PC band mat karna." -ForegroundColor Yellow
}
