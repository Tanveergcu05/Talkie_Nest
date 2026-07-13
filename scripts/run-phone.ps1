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

Write-Host "Starting API server..." -ForegroundColor Cyan
$serverProc = Start-Process -FilePath "npm.cmd" -ArgumentList "run","dev" -WorkingDirectory $root -PassThru -NoNewWindow
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Seconds 1

    # 1) Port listening?
    $listening = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    if (-not $listening) { continue }

    # 2) HTTP health (127.0.0.1 avoids localhost/IPv6 issues)
    try {
        $r = Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/match/online-count" -UseBasicParsing -TimeoutSec 3
        if ($r.StatusCode -eq 200) { $ready = $true; break }
    } catch {}

    # 3) curl fallback
    try {
        $curlOut = & curl.exe -s -m 3 "http://127.0.0.1:3000/api/match/online-count" 2>$null
        if ($curlOut -match "count") { $ready = $true; break }
    } catch {}

    # 4) Port open + process alive = good enough
    if ($serverProc -and -not $serverProc.HasExited -and $listening) {
        $ready = $true
        break
    }
}
if (-not $ready) {
    Write-Host "API server start nahi hua (port 3000)." -ForegroundColor Red
    if ($serverProc -and -not $serverProc.HasExited) { Stop-Process -Id $serverProc.Id -Force -ErrorAction SilentlyContinue }
    exit 1
}
Write-Host "API server ready: http://127.0.0.1:3000  and  http://${lanIp}:3000" -ForegroundColor Green
Write-Host "Is terminal ko band mat karna (server yahi chalega)." -ForegroundColor Yellow
Write-Host ""


$mobileDir = Join-Path $root "mobile"
Write-Host "Building TalkieNest APK (JS embedded - no Metro needed on phone)..." -ForegroundColor Cyan
Write-Host "Pehli build 5-15 min; baad wali tez." -ForegroundColor Yellow

Set-Location $mobileDir

try {
    # debuggableVariants=[] in build.gradle embeds JS - Metro not required on phone
    $expoArgs = @("expo", "run:android", "--no-bundler")
    if ($deviceName) { $expoArgs += @("--device", $deviceName) }
    & npx @expoArgs
    $code = $LASTEXITCODE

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
} finally {
    Set-Location $root
}

if ($code -eq 0) {
    Write-Host ""
    Write-Host "DONE. Phones pe TalkieNest open karo." -ForegroundColor Green
    Write-Host "Match test: dono phones pe ALAG names se login, phir Start Searching." -ForegroundColor Cyan
}

exit $code
