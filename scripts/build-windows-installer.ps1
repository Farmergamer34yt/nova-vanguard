$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Iss  = Join-Path $Root "installers\windows\NovaVanguard.iss"
$Out  = Join-Path $Root "dist\NovaVanguard-Windows-x64"
$Zip  = Join-Path $Root "dist\NovaVanguard-Windows-x64.zip"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Building NOVA VANGUARD v9.2.0 — Windows Native Installer" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# Clean stale older Windows installers & zips first
New-Item -ItemType Directory -Force -Path (Join-Path $Root "dist") | Out-Null
Get-ChildItem (Join-Path $Root "dist") -Filter "NovaVanguard-*-Windows-x64-Setup.exe" -ErrorAction SilentlyContinue | Remove-Item -Force
if (Test-Path $Zip) { Remove-Item -Force $Zip }

# 1. Build self-contained Windows app binary + assets
& (Join-Path $PSScriptRoot "build-windows.ps1")

# 2. Always package portable ZIP first so it's guaranteed ready
Compress-Archive -Path $Out -DestinationPath $Zip -Force
Write-Host "[Installer] Portable ZIP ready: $Zip" -ForegroundColor Green

# 3. Locate Inno Setup 6 Compiler (ISCC.exe) — auto-install via choco if needed
$isccCandidates = @(
  (Get-Command iscc -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue),
  "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
  "${env:ProgramFiles}\Inno Setup 6\ISCC.exe",
  "C:\ProgramData\chocolatey\bin\ISCC.exe"
)
$iscc = $isccCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1

if (-not $iscc -and (Get-Command choco -ErrorAction SilentlyContinue)) {
  Write-Host "[Installer] Installing Inno Setup 6 via Chocolatey..."
  choco install innosetup -y --no-progress | Out-Host
  $iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
}

if ($iscc -and (Test-Path $iscc)) {
  Write-Host "[Installer] Compiling Setup.exe with $iscc..."
  & $iscc $Iss
  Write-Host "[Installer] Built Windows Setup.exe in dist\" -ForegroundColor Green
} else {
  Write-Warning "Inno Setup 6 (ISCC.exe) not found; portable ZIP was still built."
}
