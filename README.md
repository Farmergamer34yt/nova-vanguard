# ✦ NOVA VANGUARD v9.5 — Echoes of the Past (Retro Roguelike Multiverse)

[![Build & Release](https://img.shields.io/badge/Releases-macOS%20.dmg%20%7C%20Windows%20Setup.exe%20%7C%20Linux%20.deb-00ffdd?style=flat-square&logo=githubactions)](https://github.com/Farmergamer34yt/nova-vanguard/releases)
[![Docs & Codex](https://img.shields.io/badge/Live%20Docs-GitHub%20Pages-ffd447?style=flat-square)](https://farmergamer34yt.github.io/nova-vanguard/)
[![License: MIT](https://img.shields.io/badge/License-MIT-38e8ff?style=flat-square)](LICENSE)

**Nova Vanguard** is a crash-proof, hyper-optimized, cross-platform **Retro Roguelike Arcade Multiverse** built natively for **macOS**, **Windows**, and **Linux** — combining **5 complete playable arcade genres** into one unified story campaign and progression Citadel!

---

## 🌌 Flagship Campaign: `ECHOES OF THE PAST`
An alien force projecting neon static illusions of "the good old days" threatens to freeze humanity in yesterday forever. Lead **5 distinct heroes** across **3 Acts, 20 Beats, 38 Missions**, and **6 Personal Moment Squad Interludes** featuring custom **Character Portraits** and **10 Animated Illustrated Cutscene Backdrops**:
* **🚀 The Pilot** *(Orbital Galaga Assault — 9 Playable Missions, culminating in the X2 Fighter Prototype & Astral Eclipse BBEG)*
* **🛞 The Soldier** *(Contra Rover Worlds — 7 Playable Missions across vertical + horizontal alien biomes)*
* **🟡 The Hacker** *(Project Labyrinth — 7 Playable Maze Missions culminating in The Maze Architect)*
* **⛏ The Miner** *(Project Subterra — strata digging, sonar, rock collapses & 7 bosses)*
* **🏎 The Driver** *(Arcade Drift — chain-drift nitro, EMP, rockets & 7 pursuit bosses)*

---

## Five Full-Fledged Playable Game Modes

| Mode | Genre | Highlights |
| :--- | :--- | :--- |
| **🚀 Orbital Assault** | Galaga Roguelike | **6 Unique Galaxies**, **11 Multi-Phase Bosses** (incl. full-width **`ASTRAL ECLIPSE`**), **17 Classes** (incl. *Swarm Armada*), **18 Vehicles**, **24 Weapons**, **140 Power-Ups**, **66 Relics**, **28 Synergies**, live **Engine Trail Cosmetics**, Warp Streaks, Ascension `0→10`, & Adaptive Boss HP |
| **🛞 Planetary Descent** | Contra 2D Rover Worlds | **3-Layer Vertical + Horizontal Alien Worlds** (*Sky Islands*, *Surface Landmarks*, & *Underground Caverns*), **Volumetric Rover Headlights**, Tire Dust, Floating Biome Ambience, Jump Pads, Lift Beams, Cracked Secret Walls, **6 Rovers**, Flying Weapon Pods (`[S/M/L/F/H/T]`), **12 Ancient Treasures**, & 2D World Radar |
| **🟡 Project Labyrinth** | Pac-Man Roguelike | **Huge Scrollable `37×29` Mega-Maze** with Synthwave Circuit Floor Grid, Double-Bevel Neon Walls, Fog-of-War Minimap, **16 Maze Power-Ups**, Phase Dash (`Shift`), Plasma Chomp (`E`), Neon Speed-Trails, and **7 Unique Multi-Mechanic Boss Chambers** (*Neon Warden, Phantom Hydra, Cryo Sentinel, Cyber Spider, Void Devourer, Chrono Phantom & Maze Architect*) |
| **⛏ Project Subterra** | Digging Roguelike | Free-form strata digging, **Drill Heat & Coolant**, **Seismic Sonar**, boulder collapses, Pressure Waves, 5 rigs, 16 power-ups & **7 Core Bosses** |
| **🏎 Arcade Drift** | OutRun Pursuit | Pseudo-3D highways, **chain-drift nitro**, slipstreaming, EMP, roof rockets, mirage barriers, convoy & escape runs, 5 cars, 16 mods & **7 pursuit bosses** |

* **✦ 5 Separate Interactive 2D Constellation Skill Webs (173 Total Nodes!):** Dedicated pannable, zoomable skill webs for **Orbital (41)**, **Rover**, **Labyrinth**, **Subterra** and **Drift** (33 each) with 21 Capstones.
* **🎵 31 Full Multi-Movement Musical Scores (26s–45s each)** with smooth dual-deck crossfading + **61 Synthesized SFX**.
* **🛠 Add Anything You Want Modding Engine:** Drop additive mod packs into `custom/mods/<pack>/mod.json` (plus optional `sprites/`, `audio/`, and `plugin.js`) to add new Classes, Vehicles, Rovers, Weapons, Power-Ups, Relics, Synergies, or Cosmetics. See **[docs/MODDING.md](docs/MODDING.md)**.

---

## Native Installers (macOS, Windows & Linux)

Download ready-to-run installers from **[GitHub Releases](https://github.com/Farmergamer34yt/nova-vanguard/releases)**, or build locally:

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

## Controls & Shortcuts
* **Orbital:** `←/→` or `A/D` Move • `Space` Fire • `E` Class Skill • `B` Nova Bomb • `P` Pause
* **Rover:** `A/D` Drive • `W/↑` Jump (Double/Triple) • `Space/Click` 8-Way Fire • `Shift` Turbo Dash • `E` Orbital Strike • `B` Mega Mortar
* **Labyrinth:** `WASD / Arrows` Maze Move • `Shift / Space` Phase Dash • `E` Plasma Chomp • `P` Pause
* **Cutscenes & Tools:** `Space` / Click Anywhere Advance • `F8` In-App Bug Reporter • `F9` Developer Debug Sandbox • `Cmd+R / Ctrl+R` Hot-Reload Mods
