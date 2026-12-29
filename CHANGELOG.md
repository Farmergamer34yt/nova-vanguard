# Changelog

## [8.1.0] - 2026-12-29 — THE ARCADE NEXUS TEASER PATCH
### Added
- **🕹 The Arcade Nexus (`#screen-nexus` + Main Menu Animated Teaser Bar):** Live neon Pac-Man maze animation right on the Main Menu and a full in-game **Retro Roguelike Multiverse Roadmap** previewing:
  - **Rover Expansion: Deep Core** *(underground caves, Rover roguelike drafts & drill bosses)*
  - **Project Labyrinth** *(upcoming **Pac-Man Roguelike** mode!)*
  - Classified encrypted slots (*Project Shatter* & *Project Vector*) teasing Nova Vanguard's evolution into a full retro arcade mashup.
- **Animated Classified Transmission Cutscene:** Multi-scene visual teaser showing both the Deep-Core Drill Rover and a live playable-style Pac-Man Power-Pellet ghost chase with new `wakka.wav` & `nexus_chime.wav` SFX.
- **Secret Hidden Arcade Token in Rover Mode:** Find the floating chomping golden Arcade Token high in each Rover expedition for `+150 ✦` and a secret `LABYRINTH SIGNAL FOUND!` transmission!
- **Updated Docs Portal (`docs/index.html`):** Added custom `arcade_nexus_teaser.png` artwork and the Arcade Nexus Roadmap section.

## [8.0.0] - 2026-12-29 — PLANETARY DESCENT
- Restored title to **NOVA VANGUARD**. Added full Contra-style 2D Rover Shooter & Treasure Hunter mode, 6 Rovers, 12 Ancient Treasures, 12-Chapter Hybrid Story Campaign, 61-Node Interactive 2D Constellation Skill Web, 140 Power-Ups, 66 Relics, 28 Synergies, In-App Auto-Updater, and F8 Bug Reporter.


## [7.0.0] - 2026-12-28 — THE ECLIPSE OVERHAUL
### Added
- **Super Final Boss #11 — `ASTRAL ECLIPSE // THE WORLD-EATER`:** Colossal full-width wall-to-wall titan spanning the entire arena with 4 Cyan Shield Conduits, 2 Artillery Bastions, 4 escalating phases, sweeping death gates, and a mythic 46-second final symphony (`bgm_boss_11`).
- **Adaptive Kill-Speed Boss HP Scaling:** Killing a boss quickly dynamically scales up subsequent bosses (`×1.14` to `×1.55` per fast kill), paired with Boss Burst-DPS Armor dampening and Power-Aware Director AI.
- **Class #17 — `SWARM ARMADA`:** Command a living mini-fleet of 6–12 micro-fighters flying in dynamic formations (`V-Spear`, `Wide Wall`, `Orbit Ring`) that fire together and absorb individual hits!
- **11 Boss-Exclusive Trophy Relics & Boss Vault:** Every single boss unlocks & drops its own legendary Boss Relic.
- **Cinematic Story Cutscenes (`src/js/cutscenes.js`):** Animated letterbox intro & defeat cutscenes for all 11 bosses telling the cohesive **Eclipse War** storyline + True Ending / **Eclipse Loop+**.
- **Ascension Prestige Ladder (Ascension 0 → 10):** Unlock higher Ascension tiers by defeating Astral Eclipse.
- **Retro Galaga × Dungeon Crawler Main Menu & Title (`STARFORGE: ECLIPSE`):** Redesigned War Room aesthetic with animated monster patrol backdrop.
- **Developer Debug Sandbox (`F9`):** God Mode, Spawn any Boss #1–#11, Jump Galaxy, Grant Powers, Unlock All, Trigger Draft/Merchant/Rover Teaser.
- **One-Click `★ CLAIM ALL`** on the Bounty Board.
- **Next Major Update Teaser (`PLANETARY DESCENT`):** Mysterious animated Surface Rover on the Main Menu, True Ending, and Docs site.
- **21 Full Multi-Movement Musical Scores (26s–45s each):** Intro → Verse → Chorus → Bridge (key shift!) → Climax across Menu, Shop, Cutscene, Bonus, 6 Galaxies, and all 11 Bosses.
- **Interactive Web Docs & Live Power-Up Lab (`docs/index.html`):** Real showcase artwork + live interactive Canvas simulator demonstrating every one of the 104 power-ups.
- **Auto-Build & Release Push (`scripts/publish-github.sh`):** Builds locally, pushes `main`, tags `v7.0.0`, and triggers multi-OS GitHub Releases + GitHub Pages deployment.


## [6.1.0] - 2026-12-28
### Added
- **Native Windows Port (`host/windows/`):** C# .NET 8 WinForms + Microsoft Edge WebView2 native desktop host with embedded loopback asset/mod server, native `%APPDATA%\NovaVanguard\save.json`, and `AppIcon.ico`.
- **Native Linux Port (`host/linux/`):** C++17 GTK3 + WebKit2GTK 4.1 native ELF executable with embedded POSIX loopback server, XDG save storage (`~/.local/share/NovaVanguard/save.json`), and `.desktop` launcher.
- **Cross-Platform WebAudio PCM Engine:** Dual-deck smooth `GainNode` music crossfader and pre-decoded RAM SFX buffers for Windows & Linux parity with macOS `AVAudioEngine`.
- **GitHub CI/CD & Pages:** Automated `.github/workflows/ci-release.yml` building macOS, Linux, and Windows release binaries on version tags, plus `.github/workflows/pages.yml` deploying the interactive documentation portal (`docs/index.html`).
- **Full Documentation Suite (`docs/`):** Interactive searchable Codex & Docs portal + `ARCHITECTURE.md`, `BUILDING.md`, `GAMEPLAY.md`, `MODDING.md`, and `COMPENDIUM.md`.

## [6.0.0] - 2026-12-28
### Added
- Rebranded to **NOVA VANGUARD // GALACTIC ODYSSEY**.
- 6 Unique Galaxies, 10 Multi-Phase Bosses, 19 distinct BGM themes with smooth crossfading, 16 Classes + Mastery, 18 Vehicles, 104 Power-Ups, 52 Relics, 20 Synergies, 4-Branch Constellation Skill Tree, Infinite Bounties, Codex, Settings Menu, and Spatial Hash Grid optimization.
