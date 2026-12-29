param(
  [string]$Version = "8.2.1"
)
$ErrorActionPreference = "Stop"
$Version = $Version.TrimStart('v', 'V')
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Iss  = Join-Path $Root "installers\windows\NovaVanguard.iss"
$Out  = Join-Path $Root "dist\NovaVanguard-Windows-x64"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Building NOVA VANGUARD v$Version — Windows Native Installer" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

& (Join-Path $PSScriptRoot "build-windows.ps1")

$isccCandidates = @(
  (Get-Command iscc -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue),
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "${env:ProgramFiles}\Inno Setup 6\ISCC.exe",
  "C:\ProgramData\chocolatey\bin\ISCC.exe"
)
$iscc = $isccCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $iscc) {
  if (Get-Command choco -ErrorAction SilentlyContinue) {
    Write-Host "[Installer] Installing Inno Setup 6 via Chocolatey..."
    choco install innosetup -y --no-progress | Out-Host
    $iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
  }
}

if (-not ($iscc -and (Test-Path $iscc))) {
  throw "Inno Setup 6 (ISCC.exe) not found! Install via 'choco install innosetup'."
}

Write-Host "[Installer] Compiling Setup.exe with $iscc (Version=$Version)..."
& $iscc "/DAppVersion=$Version" $Iss
if ($LASTEXITCODE -ne 0) { throw "ISCC.exe failed with exit code $LASTEXITCODE" }

Compress-Archive -Path $Out -DestinationPath (Join-Path $Root "dist\NovaVanguard-Windows-x64.zip") -Force
Write-Host "[DONE] Windows Setup.exe + Portable ZIP ready in dist\" -ForegroundColor Green
