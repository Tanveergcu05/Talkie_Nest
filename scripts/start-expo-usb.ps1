$root = Split-Path $PSScriptRoot -Parent
$platformTools = Join-Path $root "tools\platform-tools"
$env:PATH = "$platformTools;$env:PATH"

Set-Location (Join-Path $root "mobile")
npx expo start --localhost
