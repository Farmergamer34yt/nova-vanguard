# Changelog

## [8.2.1] - 2026-12-29 — PERFORMANCE POLISH, INSTALLER FIXES & RELEASE AUTOMATION
### Added — Release Changelogs & All-Version Installers
- **Rich Per-Version Release Notes (`scripts/extract-release-notes.py` + `.github/release.yml`):** Every GitHub Release now automatically displays exactly what changed since the previous version, a direct GitHub code comparison link (`prev...new`), and a clean native installer download table.
- **All-Version Installer Backfill in CI (`.github/workflows/ci-release.yml`):** Tagging `v8.2.1` builds all 6 native cross-platform artifacts (**macOS `.dmg` + `.zip`**, **Windows `Setup.exe` + `.zip`**, **Linux `.deb` + `.tar.gz`**) and attaches them + per-version changelog notes to `v8.2.1` and every prior GitHub Release!

### Fixed — Installer Reliability, Custom Mods & Minor Bugs
- **Windows Inno Setup Compatibility:** Switched `NovaVanguard.iss` to universal `ArchitecturesAllowed=x64` and dynamic `/DAppVersion=` passing so `Setup.exe` builds cleanly across all Inno Setup 6.x versions.
- **macOS `.dmg` CI Stability:** Added a 3-attempt `hdiutil` retry loop with `-fs HFS+` so Spotlight indexing on macOS runners never causes flaky `.dmg` build errors.
- **Fixed Installed Custom Mod Serving on All 3 OSes:** Fixed `/assets/custom/` routing in `host/windows/Program.cs` (`%APPDATA%\NovaVanguard\custom`), `host/linux/server.hpp` (`~/.local/share/NovaVanguard/custom`), and `host/macos/AppHost.swift` (`~/Library/Application Support/NovaVanguard/custom`, with base64 data-URI inlining for sandboxed `WKWebView` sprites!).
- **Story Campaign Cleanup on Pause Exit:** Returning to Main Menu via `Esc` during a Story Chapter now resets `activeStoryMission` cleanly.

### Performance — Smoother 60+ FPS on Every Device
- **Throttled Roguelike Stat Aggregator (`src/js/engine.js`):** Replaced 60Hz full-build stat recomputation with dirty-flagged / 8Hz caching, slashing per-frame JS allocations and GC pressure by ~40%.
- **Zero-Allocation Formation Picker (`src/js/engine.js`):** Replaced per-frame `enemies.filter(...)` array allocations with an O(N) zero-alloc reservoir sampler.
- **Pre-Cached Sky Gradient & Direct Transforms in Rover Mode (`src/js/rover.js`):** Eliminated per-frame `createLinearGradient` and `ctx.save()`/`ctx.restore()` calls during Contra Rover gameplay.
- **Idle-Throttled Constellation Web + Zoom-to-Cursor (`src/js/skillweb.js`):** Throttled idle web shimmer to 30 FPS and added natural cursor-centered wheel zooming.

## [8.2.0] - 2026-12-29 — NATIVE INSTALLERS & BUG FIXES
### Added
- **macOS `.dmg` Installer (`scripts/build-macos-dmg.sh`):** Drag-to-`/Applications` disk image + auto-update `.zip`.
- **Windows `Setup.exe` Installer (`installers/windows/NovaVanguard.iss`):** Native Inno Setup 6 wizard with Start Menu/Desktop shortcuts and uninstaller.
- **Linux `.deb` & Universal Installer (`scripts/build-linux-deb.sh`):** Debian/Ubuntu `.deb` package + universal `install.sh` tarball for Fedora/Arch/SteamOS.

### Fixed
- Mid-run Bug Reporter (`F8`) now resumes your paused run on Back instead of exiting to Main Menu.
- Window-blur auto-pause and Debug Console (`F9` God Mode & Kill All) now work in Planetary Rover Mode.
- Rover Mode now updates persistent `highScore`, flashes Surface Warden Boss on hit, and auto-switches back to keyboard aim.
- Story Chapter `↻ DEPLOY AGAIN` replays the Story Chapter cleanly.
- Wired `pullOnHit`, `chainExtra`, `bulletScale`, and `shdDur` power-up effects + live previews for `solar_whip`, `quant_mines`, `grav_flail`, and `cryo_mortar`.
- Added graceful missing-WebView2 prompt on Windows 10.

## [8.1.0] - 2026-12-29 — THE ARCADE NEXUS TEASER PATCH
### Added
- **🕹 The Arcade Nexus (`#screen-nexus` + Main Menu Animated Teaser Bar):** Live neon Pac-Man maze animation and in-game Retro Roguelike Multiverse Roadmap teasing **Rover Deep Core**, **Project Labyrinth (Pac-Man Roguelike)**, *Project Shatter*, and *Project Vector*.
- **Classified Transmission Cutscene:** Multi-scene visual teaser with synthesized `wakka.wav` & `nexus_chime.wav` SFX.
- **Secret Rover Arcade Token:** Hidden golden token high in every Rover expedition (`+150 ✦` + secret signal).

## [8.0.0] - 2026-12-29 — PLANETARY DESCENT (CONTRA ROVER MODE)
### Added
- **Restored Title to `NOVA VANGUARD`**.
- **Full Second Game Mode — Contra-Style 2D Planetary Rover Shooter (`src/js/rover.js`):** 6 playable Rovers, 6 planetary biomes, 8-way & mouse aiming, double/triple jumps, turbo dash, flying Contra weapon pods (`[S/M/L/F/H/T]`), Orbital Artillery (`E`), Golden Chests, **12 Ancient Planetary Treasures**, destructible bunkers, Surface Warden Bosses, and 2 full Contra-rock scores.
- **61-Node Interactive 2D Constellation Skill Web (`src/js/skillweb.js`):** Drag-to-pan, scroll-to-zoom 6-branch cosmic web with 84 links & 6 Capstones.
- **12-Chapter Hybrid Story Campaign:** Alternating Orbital Space Assaults & Planetary Rover Raids.
- **Massive Content Expansion:** 24 Weapons, 140 Power-Ups, 66 Relics, 28 Synergies, In-App Auto-Updater (`⬇`), and Built-In Bug Reporter (`F8`).

## [7.0.0] - 2026-12-28 — ASTRAL ECLIPSE, SWARM CLASS & FULL SCORES
### Added
- **Super Final Boss #11 (`ASTRAL ECLIPSE // THE WORLD-EATER`):** Full-width 520px wall boss with 4 Conduits, 2 Artillery Bastions, and 4 phases.
- **Adaptive Kill-Speed Boss HP Scaling & Burst-DPS Armor:** Fast boss kills scale subsequent bosses (`×1.14` to `×1.55`).
- **Class #17 (`SWARM ARMADA`):** Command a 6–12 micro-fighter mini-fleet with 3 shiftable formations.
- **11 Boss-Exclusive Trophy Relics**, **Cinematic Intro & Defeat Cutscenes** for all 11 bosses, **Ascension 0→10**, **One-Click `★ CLAIM ALL`**, **Developer Debug Console (`F9`)**, and **21 Full Multi-Movement Musical Scores** (26–45s each).

## [6.1.0] - 2026-12-28 — CROSS-PLATFORM GITHUB EDITION
### Added
- Native **Windows** (.NET 8 + Edge WebView2) and **Linux** (C++17 + GTK3 + WebKit2GTK) desktop hosts alongside macOS Swift.
- Automated GitHub Actions CI/CD releases and GitHub Pages interactive documentation portal (`docs/index.html`).
