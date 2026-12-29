$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Iss  = Join-Path $Root "installers\windows\NovaVanguard.iss"
$Out  = Join-Path $Root "dist\NovaVanguard-Windows-x64"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Building NOVA VANGUARD v8.2.0 — Windows Native Installer" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 1. Build self-contained Windows app binary + assets
& (Join-Path $PSScriptRoot "build-windows.ps1")

# 2. Locate Inno Setup 6 Compiler (ISCC.exe) — auto-install via choco if needed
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

if ($iscc -and (Test-Path $iscc)) {
  Write-Host "[Installer] Compiling Setup.exe with $iscc..."
  & $iscc $Iss
  Write-Host "[Installer] Built Windows Setup.exe in dist\" -ForegroundColor Green
} else {
  Write-Warning "Inno Setup 6 (ISCC.exe) not found. Install from https://jrsoftware.org/isdl.php or via 'choco install innosetup'."
  exit 1
}

# 3. Also package portable ZIP alongside Setup.exe
Compress-Archive -Path $Out -DestinationPath (Join-Path $Root "dist\NovaVanguard-Windows-x64.zip") -Force
Write-Host "[Installer] Portable ZIP ready: dist\NovaVanguard-Windows-x64.zip" -ForegroundColor Green
