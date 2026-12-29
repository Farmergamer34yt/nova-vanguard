# ✦ NOVA VANGUARD — Galactic Roguelike Odyssey

[![Build & Release](https://img.shields.io/badge/CI-macOS%20%7C%20Linux%20%7C%20Windows-00ffdd?style=flat-square&logo=githubactions)](.github/workflows/ci-release.yml)
[![Docs](https://img.shields.io/badge/Docs-GitHub%20Pages-38e8ff?style=flat-square&logo=readthedocs)](docs/index.html)
[![License: MIT](https://img.shields.io/badge/License-MIT-ffe44d?style=flat-square)](LICENSE)

**Nova Vanguard** is a hyper-optimized, crash-proof, cross-platform **Galactic Roguelike Shoot-'Em-Up** running natively on **macOS**, **Linux**, and **Windows** — engineered to hit a locked **60+ FPS on toaster hardware** while scaling up to lush **ULTRA GPU** galaxy nebulae and bloom on high-end rigs.

---

## Highlights

| Feature | Count | Details |
| :--- | :---: | :--- |
| **Unique Galaxies** | **6** | *Verdant Ooze (Acid), Crimson Forge, Cryon Expanse, Neon Cybergrid, Abyssal Rift, Celestial Citadel* — each with custom monsters, atmosphere & music |
| **Multi-Phase Bosses** | **10** | 3-phase boss gauntlets with destructible turrets/pylons and **unique smoothly crossfaded music per boss** |
| **Playable Classes** | **16** | Including *Void Necromancer, Chain Warden, Titan Behemoth, Wild Gambler, Rail Assassin, Mirror Twin* + Per-Class Mastery (Lv.1–10) |
| **Vehicles / Chassis** | **18** | From the tiny 6px *Micro-Probe X* to the colossal 7-HP *Titan Leviathan* |
| **Power-Ups & Weapons** | **104** | 20 stackable weapons + 32 bullet mutations + 32 niche perks/auras/curses + 20 tactical boosts |
| **Relics & Synergies** | **52 / 20** | 4-card drafts with **Reroll**, **Banish**, and live animated visual demos |
| **Skill Tree & Modes** | **24 / 3** | 4-branch Constellation Tree + 4 Capstones • *Galactic Odyssey*, *Endless Swarm*, *Boss Rush* + *Daily Mutators* & *Infinite Bounties* |
| **Native Audio Tracks** | **52** | 33 SFX + 19 BGM tracks with dual-deck crossfading & full `assets/custom/` modding support |

---

## Quick Start (Build Natively on Your OS)

### macOS (Apple Silicon & Intel)
```bash
git clone https://github.com/YOUR_USERNAME/nova-vanguard.git
cd nova-vanguard
./scripts/build-macos.sh
open "dist/Nova Vanguard.app"
```

### Linux (Ubuntu / Debian / Fedora / Arch)
```bash
# Ubuntu / Debian dependencies:
sudo apt-get update && sudo apt-get install -y g++ pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev

./scripts/build-linux.sh
./dist/NovaVanguard-Linux-x64/NovaVanguard
```

### Windows 10 / 11 (x64)
Requires [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0) and Microsoft Edge WebView2 Runtime (preinstalled on Windows 11).
```powershell
.\scripts\build-windows.ps1
.\dist\NovaVanguard-Windows-x64\NovaVanguard.exe
```

---

## Controls
* **Move:** `←` / `→` or `A` / `D`
* **Fire (Hold):** `Space`, `Z`, or `↑`
* **Class Active Skill:** `E` or `Q`
* **Nova Smart Bomb:** `B` or `Shift`
* **Draft Selection:** Click card or press `1` / `2` / `3` / `4`
* **Pause / Fullscreen:** `P` (`Esc` for menu) • `Ctrl+Cmd+F` (macOS) / `F11` (Windows & Linux)
* **Hot-Reload Custom Mods:** `Cmd+R` (macOS) / `Ctrl+R` (Windows & Linux)

---

## Documentation
* **[Interactive Docs Portal](docs/index.html)** *(auto-deployed to GitHub Pages via `.github/workflows/pages.yml`)*
* **[Architecture & Engine Optimization](docs/ARCHITECTURE.md)**
* **[Building for macOS, Linux & Windows](docs/BUILDING.md)**
* **[Gameplay, Modes & Mechanics Guide](docs/GAMEPLAY.md)**
* **[Custom Modding Guide](docs/MODDING.md)**
* **[Complete Compendium (All 104 Power-Ups, 52 Relics, 16 Classes, 18 Ships, 10 Bosses)](docs/COMPENDIUM.md)**

---

## Automated GitHub Releases
Pushing any version tag (e.g., `git tag v6.1.0 && git push origin v6.1.0`) triggers `.github/workflows/ci-release.yml` to compile and publish downloadable binaries for **macOS**, **Linux**, and **Windows** directly to your repository's **Releases** page.
