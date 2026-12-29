$ErrorActionPreference = "Stop"
$Root = Resolve-Path (Join-Path $PSScriptRoot "..")
$Proj = Join-Path $Root "host\windows\NovaVanguard.csproj"
$Out  = Join-Path $Root "dist\NovaVanguard-Windows-x64"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Building NOVA VANGUARD (Windows Native .NET 8 + WebView2)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if (Test-Path $Out) { Remove-Item -Recurse -Force $Out }
New-Item -ItemType Directory -Force -Path $Out | Out-Null

Write-Host "[1/3] Publishing self-contained win-x64 native executable..."
dotnet publish $Proj -c Release -r win-x64 --self-contained true `
  -p:PublishSingleFile=false `
  -p:DebugType=None `
  -p:DebugSymbols=false `
  -o $Out

Write-Host "[2/3] Bundling web engine & game assets..."
Copy-Item -Recurse -Force (Join-Path $Root "src") (Join-Path $Out "web")
Copy-Item -Recurse -Force (Join-Path $Root "assets") (Join-Path $Out "assets")

Write-Host "[3/3] Built: $Out\NovaVanguard.exe" -ForegroundColor Green
