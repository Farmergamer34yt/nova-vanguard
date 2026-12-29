# Changelog

## [9.0.0] - 2026-12-29 — PROJECT LABYRINTH, VERTICAL ROVER WORLDS, 3 SKILL WEBS & FULL MODDING
- NEW Full Game Mode #3 — PROJECT LABYRINTH: Huge scrollable 37×29 mega-maze with Fog-of-War Minimap, Warp Tunnels, 16 Maze Power-Ups, Phase Dash [Shift], Plasma Chomp [E], and Interactive Boss Chambers (Neon Warden, Phantom Hydra, Maze Architect) with circuit-switch challenges!
- Vertical + Horizontal Rover Worlds: Upgraded all 6 Rover biomes into 3-layer explorable worlds (Sky Islands, Surface Landmarks & Underground Deep-Core Caverns) with 2D camera tracking, Gravity Lift Beams, Spring Jump Pads, Destructible Secret Walls & 2D World Radar!
- 3 Separate Interactive 2D Constellation Skill Webs (107 Total Nodes!): Dedicated Orbital (41), Rover (33), and Labyrinth (33) skill webs with tab switching & 13 Capstones.
- Full 'Add Anything You Want' Additive Mod Engine: Drop custom mod packs (custom/mods/<name>/mod.json + plugin.js + sprites/audio) to add brand-new Classes, Vehicles, Rovers, Weapons, Power-Ups, Relics, Synergies & JS hooks without overwriting core files!
- Next Game Teaser — PROJECT SUBTERRA: Animated subterranean gem-digging excavator preview in Arcade Nexus, Cutscene, Docs & hidden tokens.
- 2 New Full Multi-Movement Labyrinth Scores (bgm_labyrinth, bgm_labyrinth_boss) + 6 new SFX (25 full scores + 48 SFX total).

## [8.2.0] - 2026-12-29 — NATIVE CROSS-PLATFORM INSTALLERS & 10 BUG FIXES
- Added Native Installers for all 3 OSes: macOS Drag-to-Applications .dmg, Windows Inno Setup 6 Setup.exe, and Linux Debian/Ubuntu .deb + universal install.sh.
- Fixed 10 gameplay, UI & platform bugs: F8 Bug Reporter mid-run resume, Rover blur auto-pause, Debug God Mode/Kill All in Rover mode, Story retry, 4 missing power-up effects (pullOnHit, chainExtra, bulletScale, shdDur), missing WebView2 error prompt, and writable user custom/ mod folders.

## [8.1.0] - 2026-12-29 — THE ARCADE NEXUS TEASER PATCH
- Added The Arcade Nexus roadmap screen & animated live neon maze teaser bar on the Main Menu.
- Added secret floating Arcade Token collectible in Rover expeditions + wakka.wav & nexus_chime.wav SFX.
- Upgraded GitHub Actions workflows to Node 24-native actions and immediate `gh release create` publishing.

## [8.0.0] - 2026-12-29 — PLANETARY DESCENT (CONTRA 2D ROVER MODE)
- Restored title to NOVA VANGUARD.
- Launched Full Game Mode #2: Contra-style 2D Side-Scrolling Rover Shooter & Treasure Hunter with 6 Rovers, 8-way/Mouse aiming, Flying Weapon Pods [S/M/L/F/H/T], 12 Ancient Planetary Treasures & Surface Warden Bosses.
- Added 12-Chapter Hybrid Story Campaign alternating Orbital & Rover missions, 61-Node 2D Constellation Skill Web, 140 Power-Ups, 66 Relics, 28 Synergies, In-App Auto-Updater, and F8 Bug Reporter.

## [7.0.0] - 2026-12-28 — ASTRAL ECLIPSE FINAL BOSS, SWARM CLASS & FULL SCORES
- Added Super Final Boss #11 (ASTRAL ECLIPSE // WORLD-EATER) spanning the entire top of the screen with 4 Conduits, 2 Bastions & 4 Phases.
- Added Adaptive Kill-Speed Boss HP Scaling & Boss Burst-DPS Armor to keep late-game challenging.
- Added Class #17 (SWARM ARMADA mini-fleet), 11 Boss-Exclusive Trophy Relics, Cinematic Intro/Defeat Cutscenes for all 11 bosses, Ascension 0→10, Developer Debug Console (F9), Claim All Bounties, and replaced short loops with 21 full multi-movement 30–45s scores.

## [6.1.0] - 2026-12-28 — NATIVE WINDOWS & LINUX PORTS + GITHUB CI/CD & DOCS
- Built native Windows x64 host (C# .NET 8 + Edge WebView2) and native Linux x64 host (C++17 + GTK3 + WebKit2GTK 4.1) with WebAudio dual-deck crossfading.
- Launched automated multi-OS GitHub Actions CI/CD release pipeline & GitHub Pages interactive documentation portal.

## [6.0.0] - 2026-12-28 — NOVA VANGUARD OVERHAUL (6 GALAXIES, 10 BOSSES & CRASH FIXES)
- Introduced 6 unique Galaxies with 18 custom monsters, 10 unique Multi-Phase Bosses with smooth dual-deck music crossfading, 16 Classes, 18 Vehicles, 104 Power-Ups, 52 Relics, and Infinite Bounties.
- Eliminated late-game crashes via Spatial Hash Grid (O(1) collisions), Deferred Non-Recursive Death Queue, Pre-Converted Fixed-Format AVAudioEngine, and Silent Auto-Collect Starlight.

## [4.0–v5.0] - 2026-12-28 — HYPER ROGUELIKE TRANSFORMATION & ZERO-ALLOC 60+ FPS
- Added between-wave Roguelike Drafts, Classes with Active [E] Skills, Vehicle Chassis, Weapon Synergies, and Live Animated Upgrade Visual Previews.
- Engineered zero-allocation object pools, batched additive glows, and 4-tier AUTO GPU/Toaster scaling.

## [1.0–v3.1] - 2026-12-28 — GENESIS — RETRO GALAGA ARCADE TO NATIVE MACOS PRODUCT
- Started as a single-command macOS Galaga arcade game, expanded into a standalone macOS Cocoa/WebKit app with native AVFoundation audio, Bonus Stages, Dreadnought Bosses, Cosmetics Hangar, and drop-in custom assets.
