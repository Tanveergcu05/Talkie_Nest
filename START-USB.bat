@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d C:\dev\Talkie_Nest
title TalkieNest USB Start

echo.
echo === TalkieNest USB Start ===
echo.

echo [1/5] Cleaning stuck node/adb...
taskkill /F /IM node.exe /T >nul 2>&1
taskkill /F /IM adb.exe /T >nul 2>&1
timeout /t 2 /nobreak >nul

if not exist .tmp mkdir .tmp

echo [2/5] Starting API server (port 3000)...
start "TalkieNest-API" /MIN cmd /c "cd /d C:\dev\Talkie_Nest && npm run dev"

echo Waiting for API...
set API_OK=0
for /L %%i in (1,1,45) do (
  curl.exe -s -m 2 -o NUL -w "%%{http_code}" http://127.0.0.1:3000/live > .tmp\api-code.txt 2>nul
  set /p CODE=<.tmp\api-code.txt
  if "!CODE!"=="200" (
    set API_OK=1
    goto api_done
  )
  timeout /t 1 /nobreak >nul
)
:api_done
if "!API_OK!"=="1" (
  echo API ready: http://127.0.0.1:3000
) else (
  echo WARNING: API not ready yet. Wait, then check http://127.0.0.1:3000/live
)

echo [3/5] Starting Metro (port 8081)...
start "TalkieNest-Metro" /MIN cmd /c "cd /d C:\dev\Talkie_Nest\mobile && set REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1&& set EXPO_PUBLIC_API_URL=http://127.0.0.1:3000&& npx expo start --dev-client --lan --port 8081"

echo Waiting for Metro...
set METRO_OK=0
for /L %%i in (1,1,70) do (
  curl.exe -s -m 2 http://127.0.0.1:8081/status > .tmp\metro-status.txt 2>nul
  findstr /I "running" .tmp\metro-status.txt >nul 2>&1
  if not errorlevel 1 (
    set METRO_OK=1
    goto metro_done
  )
  timeout /t 1 /nobreak >nul
)
:metro_done
if "!METRO_OK!"=="1" (
  echo Metro ready: http://127.0.0.1:8081
) else (
  echo WARNING: Metro not ready yet. App may still open after a few seconds.
)

echo [4/5] USB reverse (phone connected + USB debugging ON)...
set ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe
if not exist "%ADB%" set ADB=C:\Android\Sdk\platform-tools\adb.exe
"%ADB%" kill-server >nul 2>&1
"%ADB%" start-server >nul 2>&1
echo Devices:
"%ADB%" devices
"%ADB%" reverse tcp:3000 tcp:3000
"%ADB%" reverse tcp:8081 tcp:8081

echo [5/5] Opening TalkieNest on phone...
call npm run phone

echo.
echo DONE.
echo - API + Metro minimize windows mein chal rahe hain
echo - Phone pe app khulni chahiye
echo - Is window band kar sakte ho
pause
