# ✦ NOVA VANGUARD v9.1 — The Retro Roguelike Arcade Multiverse

[![Build & Release](https://img.shields.io/badge/Releases-macOS%20.dmg%20%7C%20Windows%20Setup.exe%20%7C%20Linux%20.deb-00ffdd?style=flat-square&logo=githubactions)](.github/workflows/ci-release.yml)
[![Docs & Codex](https://img.shields.io/badge/Live%20Docs-GitHub%20Pages-ffd447?style=flat-square)](https://farmergamer34yt.github.io/nova-vanguard/)
[![License: MIT](https://img.shields.io/badge/License-MIT-38e8ff?style=flat-square)](LICENSE)

**Nova Vanguard** is a crash-proof, hyper-optimized, cross-platform **Retro Roguelike Arcade Multiverse** built natively for **macOS**, **Windows**, and **Linux** — fusing **3 complete playable arcade genres** into one unified progression Citadel!

---

## Three Full-Fledged Playable Game Modes

| Mode | Genre | Highlights |
| :--- | :--- | :--- |
| **🚀 Orbital Assault** | Galaga Roguelike | **6 Unique Galaxies**, **11 Multi-Phase Bosses** (including the full-width **`ASTRAL ECLIPSE`** final boss), **17 Classes** (incl. *Swarm Armada*, *Void Necromancer*, *Chain Warden*), **18 Vehicles**, **24 Weapons**, **140 Power-Ups**, **66 Relics**, **28 Synergies**, Boss Cutscenes, Ascension `0→10`, & Adaptive Boss HP Scaling |
| **🛞 Planetary Descent** | Contra 2D Rover Worlds | **3-Layer Vertical + Horizontal Alien Worlds** (*Sky Islands*, *Biome Surface Landmarks*, & *Underground Deep-Core Caverns*), Spring Jump Pads, Gravity Lift Beams, Secret Cracked Walls, **6 Rovers**, 8-way/Mouse aiming, Flying Weapon Pods (`[S/M/L/F/H/T]`), **12 Ancient Treasures**, 2D World Radar, & Surface Warden Bosses |
| **🟡 Project Labyrinth** | Pac-Man Roguelike *(NEW!)* | **Huge Scrollable Mega-Maze** (`37×29` tiles) with Fog-of-War Minimap, Warp Tunnels, **16 Maze Power-Ups**, **Phase Dash (`Shift`)**, **Plasma Chomp (`E`)**, mid-run Maze Vault Drafts, and **Interactive Boss Chambers** (**7 Unique Bosses:** *Neon Warden, Phantom Hydra, Cryo Sentinel, Cyber Spider, Void Devourer, Chrono Phantom & Maze Architect*) with circuit-switch challenges! |

* **📖 12-Chapter Hybrid Story Campaign:** Alternates Orbital Space Assaults & Planetary Rover Raids across all 6 Galaxies with animated Boss Cutscenes.
* **✦ 3 Separate Interactive 2D Constellation Skill Webs (107 Total Nodes!):** Dedicated pannable, zoomable cosmic skill webs for **Orbital (41)**, **Rover (33)**, and **Labyrinth (33)** with cross-branch bridges and 13 Capstones.
* **🎵 25 Full Multi-Movement Musical Scores (26s–45s each)** with smooth dual-deck crossfading + **48 Synthesized SFX**.
* **🌌 Coming Soon — `THE CONVERGENCE CAMPAIGN`:** An overarching multi-mode Galactic War linking Orbital Assault, Planetary Descent Rover, Project Labyrinth & Project Subterra!
* **⛏ Coming Next — `PROJECT SUBTERRA`:** A deep underground gem-excavation roguelike where you carve custom tunnels, ping Seismic Sonar, and outsmart subterranean burrower monsters!

---

## Native Installers (macOS, Windows & Linux)

Download ready-to-run installers from **[GitHub Releases](https://github.com/Farmergamer34yt/nova-vanguard/releases)**, or build locally from source:

* **macOS (`.dmg` + `.app`):**
  ```bash
  ./scripts/build-macos-dmg.sh
  open "dist/Nova Vanguard.app"
  ```
* **Windows x64 (`Setup.exe` + Portable `.zip`):** *(Requires .NET 8 SDK & Inno Setup 6)*
  ```powershell
  .\scripts\build-windows-installer.ps1
  ```
* **Linux x64 (`.deb` + Universal `.tar.gz`):**
  ```bash
  sudo apt-get update && sudo apt-get install -y g++ pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev
  ./scripts/build-linux-deb.sh
  sudo apt install ./dist/nova-vanguard_*_amd64.deb
  ```

---

## Mod Anything You Want!
Nova Vanguard v9.1 includes a full **Additive Mod Pack Engine** — you can add brand-new **Classes, Vehicles, Rovers, Weapons, Power-Ups, Relics, Synergies, Galaxies, Bosses, Cosmetics, Sprites, Music, SFX, and custom JavaScript Plugins** without overwriting core files.
See **[docs/MODDING.md](docs/MODDING.md)** and the starter template in `assets/custom/mods/_example_mod/`.

---

## Controls & Shortcuts
* **Orbital Mode:** `←/→` or `A/D` Move • `Space` Fire • `E` Class Skill • `B` Nova Bomb • `P` Pause
* **Rover Mode:** `A/D` Drive • `W/↑` Jump (Double/Triple) • `Space/Click` 8-Way Fire • `Shift` Turbo Dash • `E` Orbital Strike • `B` Mega Mortar
* **Labyrinth Mode:** `WASD / Arrows` Maze Movement • `Shift / Space` Phase Dash • `E` Plasma Chomp Cannon • `P` Pause
* **Tools:** `F8` In-App Bug Reporter • `F9` Developer Debug Sandbox • `Cmd+R / Ctrl+R` Hot-Reload Mods
