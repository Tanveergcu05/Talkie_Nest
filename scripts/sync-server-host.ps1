$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$hostFile = Join-Path $root "mobile\src\serverHost.json"

$lanIp = $null
try {
    $lanIp = Get-NetIPConfiguration |
        Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
        ForEach-Object { $_.IPv4Address.IPAddress } |
        Where-Object { $_ -and $_ -notlike '169.254*' } |
        Select-Object -First 1
} catch {}

if (-not $lanIp) {
    $lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
        Where-Object { $_.IPAddress -notlike '127.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
        Select-Object -First 1).IPAddress
}

if (-not $lanIp) { $lanIp = '192.168.1.1' }

Set-Content -Path $hostFile -Value "{`n  `"host`": `"$lanIp`",`n  `"port`": 3000,`n  `"useHttps`": false`n}`n" -Encoding ASCII
Write-Host "serverHost.json -> $lanIp" -ForegroundColor Green
Write-Host "Rebuild app if using standalone APK: npm run icon:rebuild" -ForegroundColor Yellow
