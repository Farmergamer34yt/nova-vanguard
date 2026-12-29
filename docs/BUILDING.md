# Building from Source (macOS, Linux & Windows)

## macOS
**Requirements:** macOS 11+ and Xcode Command Line Tools (`xcode-select --install`).
```bash
./scripts/build-macos.sh
open "dist/Nova Vanguard.app"
```
To install permanently into `/Applications`:
```bash
make install
```
*(If `swiftc` is absent, the script automatically falls back to a zero-dependency native JXA Cocoa/NSSound launcher.)*

---

## Linux (x86_64 / ARM64)
**Requirements:** `g++` (C++17), `pkg-config`, GTK 3, and WebKit2GTK 4.1 (or 4.0).

* **Ubuntu 24.04 / Debian 12+:**
  ```bash
  sudo apt-get update && sudo apt-get install -y g++ pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev
  ```
* **Fedora 40+:**
  ```bash
  sudo dnf install -y gcc-c++ pkgconfig gtk3-devel webkit2gtk4.1-devel
  ```
* **Arch Linux:**
  ```bash
  sudo pacman -S gcc pkgconf gtk3 webkit2gtk-4.1
  ```

**Compile & Run:**
```bash
./scripts/build-linux.sh
./dist/NovaVanguard-Linux-x64/NovaVanguard
```
Save location: `~/.local/share/NovaVanguard/save.json` (respects `$XDG_DATA_HOME`).

---

## Windows 10 / 11 (x64)
**Requirements:** [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) (WebView2 Runtime is built into Windows 11 and auto-present on updated Windows 10).

**Compile & Run (PowerShell):**
```powershell
.\scripts\build-windows.ps1
.\dist\NovaVanguard-Windows-x64\NovaVanguard.exe
```
Save location: `%APPDATA%\NovaVanguard\save.json`.

---

## Publishing to GitHub & Automated Multi-OS Releases
Run the included publish helper from the project root:
```bash
./scripts/publish-github.sh nova-vanguard public
```
Then enable **GitHub Pages** in your repo (**Settings → Pages → Source: GitHub Actions**) so your documentation portal at `https://YOUR_USERNAME.github.io/nova-vanguard/` deploys automatically on every push to `main`!
