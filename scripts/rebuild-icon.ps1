$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$mobileDir = Join-Path $root "mobile"

$javaHome = "C:\Program Files\Android\Android Studio\jbr"
if (-not (Test-Path "$javaHome\bin\java.exe")) {
    $alt = Join-Path $env:LOCALAPPDATA "Programs\Android\Android Studio\jbr"
    if (Test-Path "$alt\bin\java.exe") { $javaHome = $alt }
}
if (-not (Test-Path "$javaHome\bin\java.exe")) {
    Write-Host "JAVA_HOME: Android Studio Java nahi mila." -ForegroundColor Red
    Write-Host "Android Studio install karein, phir dubara try karein." -ForegroundColor Yellow
    exit 1
}

$sdkCandidates = @(
    "C:\Android\Sdk",
    (Join-Path $env:LOCALAPPDATA "Android\Sdk")
)
$sdk = $sdkCandidates | Where-Object {
    (Test-Path "$_\platform-tools\adb.exe") -and (Test-Path "$_\build-tools")
} | Select-Object -First 1
if (-not $sdk) {
    Write-Host "Android SDK nahi mila. Android Studio se SDK install karein." -ForegroundColor Red
    exit 1
}

$env:JAVA_HOME = $javaHome
$env:ANDROID_HOME = $sdk
$env:ANDROID_SDK_ROOT = $sdk
$env:PATH = "$javaHome\bin;$sdk\platform-tools;$env:PATH"

Write-Host "JAVA_HOME = $javaHome" -ForegroundColor DarkGray
Write-Host "ANDROID_HOME = $sdk" -ForegroundColor DarkGray
Write-Host ""
Write-Host "TalkieNest icon rebuild + Android install..." -ForegroundColor Cyan
Write-Host "Pehle phone se purani app uninstall karein (icon cache)." -ForegroundColor Yellow
Write-Host ""

Set-Location $mobileDir
npm run icon:assets
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npx expo prebuild --platform android --no-install
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

npx expo run:android --no-bundler
exit $LASTEXITCODE
