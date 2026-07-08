$ndkZip = Join-Path $env:TEMP "ndk-r27b.zip"
$totalMB = 745

Write-Host ""
Write-Host "NDK download progress (Ctrl+C se band)" -ForegroundColor Cyan
Write-Host "File: $ndkZip" -ForegroundColor DarkGray
Write-Host ""

while ($true) {
  if (Test-Path $ndkZip) {
    $mb = [math]::Round((Get-Item $ndkZip).Length / 1MB, 1)
    $pct = [math]::Min(100, [math]::Round($mb / $totalMB * 100, 1))
    $barLen = 40
    $filled = [int][math]::Floor($barLen * $pct / 100)
    $bar = ("#" * $filled) + ("-" * ($barLen - $filled))
    $remain = [math]::Max(0, [math]::Round($totalMB - $mb, 1))

    $curl = Get-Process curl -ErrorAction SilentlyContinue
    $status = if ($curl) { "DOWNLOADING" } else { "PAUSED/STOPPED" }

    Write-Host ("`r[{0}] {1,5}% | {2,6} MB / {3} MB | left {4,6} MB | {5}   " -f $bar, $pct, $mb, $totalMB, $remain, $status) -NoNewline

    if ($mb -ge 650) {
      Write-Host ""
      Write-Host ""
      Write-Host "DOWNLOAD COMPLETE (or almost done)!" -ForegroundColor Green
      Write-Host "Ab yeh chalao:" -ForegroundColor Yellow
      Write-Host "  npm run phone:finish"
      Write-Host "  npm run phone"
      break
    }
  } else {
    Write-Host "`rNDK file not found yet... waiting...                    " -NoNewline
  }
  Start-Sleep -Seconds 2
}
