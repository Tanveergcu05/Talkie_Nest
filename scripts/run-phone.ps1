$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

function Free-Port([int]$Port) {
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        if ($c.OwningProcess -gt 0) {
            Write-Host "  Freeing port $Port (PID $($c.OwningProcess))" -ForegroundColor DarkGray
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            & taskkill.exe /F /PID $c.OwningProcess 2>$null | Out-Null
        }
    }
}


# Android Studio Java
$javaHome = "C:\Program Files\Android\Android Studio\jbr"
if (-not (Test-Path "$javaHome\bin\java.exe")) {
    Write-Host "Android Studio Java nahi mila. Android Studio install karein." -ForegroundColor Red
    exit 1
}

# Prefer SDK with a complete NDK (clang present); fall back to partial installs
function Test-CompleteNdk($sdkRoot) {
    $ndk = Join-Path $sdkRoot "ndk\27.1.12297006"
    return (Test-Path (Join-Path $ndk "source.properties")) -and
      (Test-Path (Join-Path $ndk "toolchains\llvm\prebuilt\windows-x86_64\bin\clang.exe"))
}

$sdkCandidates = @(
    (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
    "C:\Android\Sdk"
)
$sdk = $sdkCandidates | Where-Object {
    (Test-Path "$_\platform-tools\adb.exe") -and
    (Test-Path "$_\build-tools") -and
    (Test-CompleteNdk $_)
} | Select-Object -First 1
if (-not $sdk) {
    $sdk = $sdkCandidates | Where-Object {
        (Test-Path "$_\platform-tools\adb.exe") -and (Test-Path "$_\build-tools")
    } | Select-Object -First 1
}
if (-not $sdk) {
    Write-Host "Android SDK incomplete. Install SDK + NDK 27.1.12297006 in Android Studio." -ForegroundColor Red
    exit 1
}
if (-not (Test-CompleteNdk $sdk)) {
    Write-Host "NDK 27.1.12297006 is incomplete at $sdk\ndk" -ForegroundColor Red
    Write-Host "Run: npm run phone:finish" -ForegroundColor Yellow
    exit 1
}

# NDK/CMake break when ANDROID_SDK path contains spaces (e.g. C:\Users\Geo Computer\...)
function Resolve-SdkPathNoSpaces([string]$sdkPath) {
    if ($sdkPath -notmatch '\s') { return $sdkPath }
    $junction = Join-Path $root "android-sdk-link"
    if (-not (Test-Path $junction)) {
        Write-Host "SDK path has spaces - creating junction: $junction" -ForegroundColor Yellow
        New-Item -ItemType Junction -Path $junction -Target $sdkPath | Out-Null
    }
    if (Test-Path (Join-Path $junction "platform-tools\adb.exe")) {
        Write-Host "Using SDK via junction (no spaces): $junction" -ForegroundColor Green
        return $junction
    }
    Write-Host "SDK junction failed. Copy Android SDK to C:\Android\Sdk without spaces in the path." -ForegroundColor Red
    exit 1
}
$sdk = Resolve-SdkPathNoSpaces $sdk

$env:JAVA_HOME = $javaHome
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:PATH = "$javaHome\bin;$sdk\platform-tools;$env:PATH"

$adb = Join-Path $sdk "platform-tools\adb.exe"
$deviceLines = @(& $adb devices | Select-String "`tdevice$")
if (-not $deviceLines -or $deviceLines.Count -eq 0) {
    Write-Host ""
    Write-Host "Phone not detected. Check:" -ForegroundColor Yellow
    Write-Host "  1. USB cable connected"
    Write-Host "  2. USB Debugging ON"
    Write-Host "  3. Allow USB debugging popup"
    Write-Host ""
    & $adb devices
    exit 1
}

# All connected device serials
$deviceIds = @()
foreach ($line in $deviceLines) {
    $serial = ($line.ToString() -split "\s+")[0]
    if ($serial) { $deviceIds += $serial }
}

$deviceLine = (& $adb devices -l | Select-String "device product:" | Select-Object -First 1).ToString()
$deviceName = $null
if ($deviceLine -match "model:(\S+)") { $deviceName = $Matches[1] }

# Generate native Android project if missing (android/ is gitignored)
$mobileAndroid = Join-Path $root "mobile\android"
if (-not (Test-Path (Join-Path $mobileAndroid "gradlew.bat"))) {
    Write-Host "Android project missing - running expo prebuild..." -ForegroundColor Cyan
    $prevJavaHome = $env:JAVA_HOME
    $prevAndroidHome = $env:ANDROID_HOME
    $prevAndroidSdkRoot = $env:ANDROID_SDK_ROOT
    $env:JAVA_HOME = $javaHome
    $env:ANDROID_HOME = $sdk
    $env:ANDROID_SDK_ROOT = $sdk
    Push-Location (Join-Path $root "mobile")
    if (-not (Test-Path "node_modules")) {
        Write-Host "Installing mobile dependencies..." -ForegroundColor Cyan
        & npm.cmd install
        if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
    }
    & npx.cmd expo prebuild --platform android --no-install
    $prebuildCode = $LASTEXITCODE
    Pop-Location
    $env:JAVA_HOME = $prevJavaHome
    $env:ANDROID_HOME = $prevAndroidHome
    $env:ANDROID_SDK_ROOT = $prevAndroidSdkRoot
    if ($prebuildCode -ne 0 -or -not (Test-Path (Join-Path $mobileAndroid "gradlew.bat"))) {
        Write-Host "expo prebuild failed. Run manually: cd mobile; npx expo prebuild --platform android" -ForegroundColor Red
        exit 1
    }
    Write-Host "Android project ready." -ForegroundColor Green
}

# local.properties for Gradle
$localProps = Join-Path $mobileAndroid "local.properties"
New-Item -ItemType Directory -Force -Path $mobileAndroid | Out-Null
Set-Content -Path $localProps -Value ("sdk.dir=" + $sdk.Replace('\', '\\')) -Encoding ASCII

Write-Host ""
Write-Host "Cleaning ports..." -ForegroundColor Cyan
# Stop Gradle first so Android builds are not left half-written
if (Test-Path (Join-Path $mobileAndroid "gradlew.bat")) {
    $prevJavaHome = $env:JAVA_HOME
    $prevAndroidHome = $env:ANDROID_HOME
    $env:JAVA_HOME = $javaHome
    $env:ANDROID_HOME = $sdk
    $env:ANDROID_SDK_ROOT = $sdk
    Push-Location $mobileAndroid
    & .\gradlew.bat --stop 2>$null | Out-Null
    Pop-Location
    $env:JAVA_HOME = $prevJavaHome
    $env:ANDROID_HOME = $prevAndroidHome
}
# Stop leftover node servers that hold 3000 / vite HMR (after Gradle stop)
Get-Process -Name node -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1
Free-Port 3000
Free-Port 8081
Free-Port 24678
Start-Sleep -Seconds 1

# Bake PC Wi-Fi IP into app so phone works WITHOUT USB (same Wi-Fi)
$lanIp = $null
try {
    $lanIp = Get-NetIPConfiguration |
        Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq 'Up' } |
        ForEach-Object { $_.IPv4Address.IPAddress } |
        Where-Object { $_ -and $_ -notlike '127.*' } |
        Select-Object -First 1
} catch {}
if (-not $lanIp) {
    $lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } |
        Select-Object -First 1 -ExpandProperty IPAddress)
}
if (-not $lanIp) { $lanIp = '192.168.1.1' }

$hostFile = Join-Path $root "mobile\src\serverHost.json"
Set-Content -Path $hostFile -Value "{`n  `"host`": `"$lanIp`",`n  `"port`": 3000,`n  `"useHttps`": false`n}`n" -Encoding ASCII

netsh advfirewall firewall delete rule name="TalkieNest API" 2>$null | Out-Null
netsh advfirewall firewall add rule name="TalkieNest API" dir=in action=allow protocol=TCP localport=3000 2>$null | Out-Null

Write-Host "Phones: $($deviceIds.Count) connected" -ForegroundColor Green
Write-Host "Primary: $deviceName" -ForegroundColor Green
Write-Host "Java:  $javaHome" -ForegroundColor Green
Write-Host "SDK:   $sdk" -ForegroundColor Green
Write-Host "Wi-Fi: $lanIp" -ForegroundColor Green

foreach ($id in $deviceIds) {
    & $adb -s $id reverse tcp:3000 tcp:3000 | Out-Null
    & $adb -s $id reverse tcp:8081 tcp:8081 | Out-Null
}
Write-Host "USB reverse ready on all phones (3000 + 8081)" -ForegroundColor Green
Write-Host ""

Set-Location $root

function Test-ApiReady {
    # Prefer /live (no deps) then /health then match count
    foreach ($path in @('/live', '/health', '/api/match/online-count')) {
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:3000$path" -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -eq 200) { return $true }
        } catch {}
        try {
            $curlOut = & curl.exe -s -m 2 -o NUL -w "%{http_code}" "http://127.0.0.1:3000$path" 2>$null
            if ($curlOut -eq '200') { return $true }
        } catch {}
    }
    return $false
}

Write-Host "Starting API server (logs: .tmp\phone-api.log)..." -ForegroundColor Cyan
$tmpDir = Join-Path $root ".tmp"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
$apiLogOut = Join-Path $tmpDir "phone-api.log"
$apiLogErr = Join-Path $tmpDir "phone-api.err.log"
# Start tsx directly — npm.cmd often exits while node/tsx keeps running (false "not ready")
# Redirect API logs so Gradle/Expo progress is readable in this terminal
$serverProc = Start-Process -FilePath "npx.cmd" `
  -ArgumentList "tsx","server.ts" `
  -WorkingDirectory $root `
  -PassThru `
  -WindowStyle Hidden `
  -RedirectStandardOutput $apiLogOut `
  -RedirectStandardError $apiLogErr
$ready = $false
$waitSeconds = 60
for ($i = 1; $i -le $waitSeconds; $i++) {
    Start-Sleep -Seconds 1

    if (Test-ApiReady) {
        $ready = $true
        break
    }

    $listening = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    if ($listening -and $i -ge 5) {
        # Port open for a few seconds — accept even if HTTP probe flaked once
        if (Test-ApiReady) { $ready = $true; break }
    }

    if ($i % 10 -eq 0) {
        Write-Host "  Waiting for API on :3000 ($i/$waitSeconds)..." -ForegroundColor DarkGray
    }
}
# Final chance (handles race where listen+HTTP flip in the same second)
if (-not $ready) {
    Start-Sleep -Seconds 2
    $ready = Test-ApiReady
}
if (-not $ready) {
    Write-Host "API server start nahi hua (port 3000)." -ForegroundColor Red
    Write-Host "Check: pehle se koi server / antivirus / firewall block?" -ForegroundColor Yellow
    Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue |
        Format-Table LocalAddress,LocalPort,OwningProcess -AutoSize
    # Kill listener on 3000 if we started a broken process tree
    Free-Port 3000
    if ($serverProc -and -not $serverProc.HasExited) {
        Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue
    }
    exit 1
}
Write-Host "API server ready: http://127.0.0.1:3000  and  http://${lanIp}:3000" -ForegroundColor Green
Write-Host "Is terminal ko band mat karna (server yahi chalega)." -ForegroundColor Yellow
Write-Host ""


$mobileDir = Join-Path $root "mobile"
Write-Host "Building TalkieNest APK (JS embedded - no Metro needed on phone)..." -ForegroundColor Cyan
Write-Host "Pehli build 5-15 min; baad wali tez." -ForegroundColor Yellow

Set-Location $mobileDir

# Force local API over USB reverse — ignore any stale yourdomain.com in shell env
$env:APP_VARIANT = "development"
$env:EXPO_PUBLIC_API_URL = "http://127.0.0.1:3000"
$env:EXPO_PUBLIC_PRIVACY_POLICY_URL = "http://127.0.0.1:3000/privacy-policy"
$env:EXPO_PUBLIC_TERMS_OF_SERVICE_URL = "http://127.0.0.1:3000/terms-of-service"
Write-Host "API URL for this build: $($env:EXPO_PUBLIC_API_URL) (USB reverse)" -ForegroundColor Cyan

# Auto-load embedded JS when Metro is not running (avoids Dev Launcher text screen)
# Prefer node.exe — some installs have no node.cmd shim
$nodeExe = $null
foreach ($cand in @(
    (Get-Command node -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    "C:\Program Files\nodejs\node.exe",
    (Join-Path $env:LOCALAPPDATA "Programs\nodejs\node.exe")
)) {
    if ($cand -and (Test-Path $cand)) { $nodeExe = $cand; break }
}
if (-not $nodeExe) {
    Write-Host "Node.js nahi mila. Install from https://nodejs.org then retry." -ForegroundColor Red
    exit 1
}
& $nodeExe "scripts\patch-dev-launcher-embedded.cjs"
if ($LASTEXITCODE -ne 0) {
    Write-Host "Dev launcher patch failed." -ForegroundColor Red
    exit 1
}

try {
    # debuggableVariants=[] in build.gradle embeds JS - Metro not required on phone
    $expoArgs = @("expo", "run:android", "--no-bundler")
    if ($deviceName) { $expoArgs += @("--device", $deviceName) }
    & npx @expoArgs
    $code = $LASTEXITCODE

    # Keep USB reverse after install (expo/adb can drop it during build)
    foreach ($id in $deviceIds) {
        & $adb -s $id reverse tcp:3000 tcp:3000 | Out-Null
        & $adb -s $id reverse tcp:8081 tcp:8081 | Out-Null
    }

    # Install on every connected phone
    $apk = Join-Path $mobileDir "android\app\build\outputs\apk\debug\app-debug.apk"
    if ((Test-Path $apk) -and $deviceIds.Count -gt 1) {
        Write-Host "Installing on all phones..." -ForegroundColor Cyan
        foreach ($id in $deviceIds) {
            Write-Host "  -> $id"
            & $adb -s $id install -r $apk | Out-Null
            & $adb -s $id reverse tcp:3000 tcp:3000 | Out-Null
            & $adb -s $id shell am start -n com.talkienest.app/.MainActivity | Out-Null
        }
    }

    # expo run:android opens Metro :8081 even with --no-bundler. That URL is not
    # running, so relaunch the embedded APK from the home-screen intent instead.
    Write-Host "Opening embedded TalkieNest (not Metro 8081)..." -ForegroundColor Cyan
    foreach ($id in $deviceIds) {
        & $adb -s $id shell am force-stop com.talkienest.app | Out-Null
        & $adb -s $id shell run-as com.talkienest.app rm -f /data/data/com.talkienest.app/shared_prefs/expo.modules.devlauncher.recentyopenedapps.xml 2>$null | Out-Null
        & $adb -s $id reverse tcp:3000 tcp:3000 | Out-Null
        & $adb -s $id shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n com.talkienest.app/.MainActivity | Out-Null
    }
} finally {
    Set-Location $root
}

if ($code -eq 0) {
    Write-Host ""
    Write-Host "DONE. Phones pe TalkieNest open karo." -ForegroundColor Green
    Write-Host "Match test: dono phones pe ALAG names se login, phir Start Searching." -ForegroundColor Cyan
}

exit $code
