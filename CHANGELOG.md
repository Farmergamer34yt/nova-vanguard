# Changelog

## [9.9.0] - 2027-01-01 — THE CROSSING: A SIXTH GAME
- **The Crossing, a sixth game.** Lead a line of frightened people over roads, rivers, rails and breaking ground before the static closes the route behind you. Hop too fast and the line panics. Wait too long and the way is gone.
- **Five plaza bosses,** each with its own ground and attacks. Light three street lamps to fire the beacon. Everyone still in your line makes it stronger.
- **Five kits, 16 street skills and a 33-node skill web** for The Crossing, plus two new music tracks. Every new skill has a live demo.
- **Five new battlefield conditions:** Pea Soup, Street Parade, Tailwind, Sirens and Aftershocks. The Daily Gauntlet now rotates through six modes.
- **Touch, gamepad, Squad Link and style ranks** all work in the new mode.
- **New bounties** for Labyrinth, Subterra, Drift and The Crossing, and two new missions. You can no longer be given two bounties for the same thing.
- **Fixed:** "First Sortie" promises a clear in any mode but only counted Orbital.
- **Fixed:** Rover and Labyrinth bosses did not count toward boss missions, bounties or the credits, and Rover and Subterra kills did not count as enemies defeated.
- **Fixed:** Starlight earned in a run you quit could be lost if you then closed the game.

## [9.8.0] - 2026-12-31 — POCKET VANGUARD: ANDROID BETA & TOUCH CONTROLS
- **Nova Vanguard for Android (beta).** The whole game in one 8 MB app: all 38 missions, all five modes, every cutscene. It plays offline on Android 8 and newer.
- **Touch controls designed for each mode.** Drag to fly in Orbital, a thumb stick for driving and digging, and buttons that show their cooldowns and ammo.
- **Auto-fire,** with a rover turret that aims itself. Touch the game screen to aim it yourself.
- **A layout for every screen:** controls below the game on phones, and on each side when the screen is wide. Menus use the full height of the phone.
- **Touch settings:** auto-fire, button size, vibration and a left-handed layout.
- **Play on your phone's browser too.** The website version has the same touch controls.
- **The back gesture works** everywhere, and leaving the app pauses your run.
- **Skill webs** can be dragged and pinched, and are no longer stretched on tall screens.
- **Uses less memory:** only the last few music tracks are kept loaded, on every platform.

## [9.7.0] - 2026-12-31 — ELEVEN SECONDS: ONE STORY, 46 SCENES & THE POWER-UP LAB
- **The campaign is now one continuous story.** All 38 missions, the interludes and the ending were rewritten around a single mystery: a lost wingman, eleven seconds of radio, and whoever called the armada to Earth.
- **46 new animated backdrops,** painted in layers that drift for depth. They replace the old 10, and most missions now have a place of their own.
- **A cold open, two act openers, a new epilogue and a scene after the credits.**
- **New character: Rook,** the Pilot's wingman, who appears in person and as a flickering recording.
- **Full-size acting:** heroes now stand in the scene, face each other, react and step forward to speak. Scenes dissolve, flash and shake with the story.
- **Story tab:** watch every scene you have reached back to back, with the battles between them, like a film. It replaces the Bonds tab.
- **Auto-play** for cutscenes, plus progress dots and a skip-to-next-chapter button.
- **Live power-up demos:** draft cards now show a small real battle for all 188 power-ups. Before, only about 20 weapons had one.
- **Fixed Minefield Trail,** which promised mines but only fired side lasers. It now drops real mines as you move.
- Announcements such as battlefield conditions no longer cover the draft cards. They wait until the draft closes.
- **The website plays the story,** using the game's own scenes and script, with spoilers hidden until you ask for them.
- **The website's power-up lab is back,** with every power-up shown side by side, with and without it.

## [9.6.0] - 2026-12-30 — ONE WAR: WAR MAP, SQUAD LINK & BATTLEFIELD CONDITIONS
- **War Map campaign screen:** all 38 missions on one animated map, with chapter cards, mission details, three difficulties (Story, Standard, Hardcore) and up to 3 stars per mission.
- **25 battlefield conditions**, five for every mode. Meteor showers, low gravity, blackouts, tremors, highway patrols and more change how a run plays.
- **Squad Link:** call another hero into any mode with `R` (or the left trigger). Each of the five has a different assist, and using it raises your bond with them.
- **Style ranks from D to SS** in every mode, with a graded results screen after each run.
- **Daily Gauntlet:** one fixed mode and condition per day. Reach rank B for 400 Starlight.
- **Acting cutscenes:** redrawn squad portraits with 7 expressions each. Heroes blink, talk, laugh and react, and the camera moves with them.
- **New animations everywhere:** boss introduction cards, hero cut-ins, screen wipes, hit-stop, slow motion on boss kills, shockwaves, afterimages and squash-and-stretch.
- **New enemies and hazards:** the Ghost King, bomber beetles, gas vents, patrol cars, ramps and airtime. Eaten ghosts now run home as a pair of eyes.
- **Redesigned home screen** with the campaign up front and a live animated tile for each mode.
- **Smoother play:** the canvas draws at double resolution, and the automatic quality setting now watches frame rate in all five modes instead of only Orbital.
- **New website** with a playable browser build, and a codex generated from the game's own data files.

## [9.5.0] - 2026-12-30 — SUBTERRA, ARCADE DRIFT & THE COMPLETE CAMPAIGN
- **Project Subterra is playable (Arcade 04):** free-form strata digging, drill heat and coolant, Seismic Sonar, falling boulders, Pressure Waves, Overclock, 5 rigs, 16 power-ups, a gem vault and 7 bosses.
- **Arcade Drift is playable (Arcade 05):** pseudo-3D highways, drift-charged nitro, slipstreaming, EMP, rockets, mirage barriers, convoy defence, a timed rescue, a tunnel-collapse escape, 5 cars, 16 mods and 7 bosses.
- **All 38 Echoes of the Past missions are real gameplay.** The 15 Miner and Driver placeholders are gone.
- **6 bespoke Rover bosses** with their own sprites and attacks, plus new sprites and signature attacks for Solar Cherub Fleet Core and Eclipse Carrier Titan.
- **War Effort:** 7 cross-mode effects. Example: the Hacker's Beat 15 win halves Astral Eclipse's shield conduits in the finale.
- **X2 Fighter Prototype** has its own ship sprite and the HYPER-BEAM MAX POWER skill.
- **Two new 33-node Skill Webs** (5 webs, 173 nodes), 6 new scores, 11 new SFX and scrolling end credits with your stats.
- **Gamepad support** with twin-stick Rover aim, **key rebinding**, **save transfer codes** and an in-game **Mod Manager**.
- **Fixed purchased skill nodes and class mastery being erased on every launch.**
- Fixed the bug reporter ignoring the space bar, and Cmd+C / Cmd+V not working in text fields on macOS.
- Fixed a full freeze in Orbital that could happen when you lost a life with bullets on screen. One bad frame can no longer stop the game loop. Esc now pauses a run.
- The macOS fallback launcher now loads Labyrinth and portrait sprites from custom folders.
- Added `make test`, a headless test that boots the game and plays the campaign, and `make dev` to play in a browser.

## [9.2.0] - 2026-12-29 — ECHOES OF THE PAST CAMPAIGN, SQUAD INTERLUDES, ILLUSTRATED CUTSCENES & VISUAL OVERHAUL
- Launched the overarching 'ECHOES OF THE PAST' Campaign (3 Acts, 20 Beats, 38 Missions) on Main — uniting The Pilot, The Soldier, The Hacker, plus animated Miner & Driver previews!
- Added 6 Heartfelt Personal Moment Squad Interludes (💬 BONDS tab + auto-triggered after key Beats) with 6 custom pixel-art Character Portraits & 10 Animated Illustrated Cutscene Backdrops (Citadel Lounge, Deep-Core Campfire, X2 Hangar Bay, Burning Metro, Neon Highway, Mainframe Grid, Sunrise Over Tomorrow).
- Major Visual Glow-Up across all 3 modes: Live Engine Trail Cosmetics & Warp Star Streaks in Orbital; Volumetric Rover Headlight Cone, Tire Dust, Floating Biome Ambience & Rippling Hazards in Rover; Synthwave Circuit Grid, Double-Bevel Neon Walls, Speed-Trails & Switch-to-Boss Energy Lines in Labyrinth!
- Story-accurate campaign progression: X2 Fighter Prototype activates on Beat 10+, Orbital Vanguard waves & beat-scaled starting drafts, escalating Rover starting weapons & exact story boss names.
- Fixed 7 major bugs: eliminated double boss cutscenes during Campaign, fixed click-anywhere-to-advance cutscenes, fixed unrendered Engine Trail cosmetics, restored updater.js, blocked enemy bullets on Rover secret walls, refined Rover boss camera, and added Labyrinth start input grace.

## [9.1.0] - 2026-12-29 — 7 LABYRINTH BOSSES, CONVERGENCE CAMPAIGN TEASER & FIXED MULTI-OS RELEASES
- Fixed Stale Release Assets: Build & publish scripts now purge older version .dmg / .deb / Setup.exe installers from dist/ before building and upload only exact current-version assets (no more old 8.2.0/8.2.1 DMGs mixed into new releases!).
- Guaranteed Multi-OS Release Packaging & Rich Notes: All releases now publish full formatted RELEASE_NOTES.md details (never a blank compare link) and cleanly attach macOS (.dmg + .zip), Windows (Setup.exe + .zip), and Linux (.deb + .tar.gz).
- Expanded Project Labyrinth to 7 Unique Multi-Mechanic Bosses: Added 6 brand-new custom Boss sprites & chamber mechanics — Floor 1 The Neon Warden (Laser Sweep), Floor 2 The Phantom Hydra (3 Orbiting Wisps), Floor 3 Cryo Sentinel (Frost Pulse Waves), Floor 4 Cyber Spider (Laser Web Traps), Floor 5 Void Devourer (Gravity Vortex Pull), Floor 6 Chrono Phantom (Quadrant Teleporting), and Floor 7+ The Maze Architect (Dual Cross-Laser Overlord) — plus live Boss HP/Switch HUD bars and F9 Debug Boss Chamber Jump!
- Teased the Overarching Multi-Mode Grand Campaign — THE CONVERGENCE CAMPAIGN: Links Orbital Assault, Planetary Descent Rover, Project Labyrinth, and Project Subterra into one connected Galactic War! Added interactive War Brief teaser cards in Story Campaign & Arcade Nexus + animated 4-Theater Galactic War Map cutscene.
- Fixed Windows Mod Loader Ordering: Custom mod pack sprites & audio now scan before __ASSET_URLS__ / __AUDIO_URLS__ serialization.

## [9.0.0] - 2026-12-29 — PROJECT LABYRINTH, VERTICAL ROVER WORLDS, 3 SKILL WEBS & FULL MODDING
- Launched Full Game Mode #3 — PROJECT LABYRINTH: Huge scrollable 37×29 procedural mega-maze with Fog-of-War Minimap, horizontal Warp Tunnels, 16 Maze Power-Ups, Phase Dash [Shift], Plasma Chomp [E], and Interactive Boss Chambers.
- Upgraded Planetary Descent Rover into 3-Layer Vertical + Horizontal Alien Worlds (Sky Islands, Surface Landmarks & Underground Deep-Core Caverns) with 2D camera, Spring Jump Pads, Gravity Lift Beams, Cracked Secret Walls & 2D World Radar.
- Split progression into 3 Separate Interactive 2D Constellation Skill Webs (107 Total Nodes: Orbital 41, Rover 33, Labyrinth 33) with 13 Capstones.
- Built the 'Add Anything You Want' Additive Mod Pack Engine (custom/mods/<pack>/mod.json + plugin.js + sprites/audio) with full modding docs & starter template.
- Teased Arcade 04 — PROJECT SUBTERRA (Deep Gem-Digging Monster Escape) with custom drill sprite, rumble SFX & hidden tokens.
- Added 2 new full multi-movement Labyrinth scores (bgm_labyrinth, bgm_labyrinth_boss) + 6 SFX (25 full scores + 48 SFX total).

## [8.2.1] - 2026-12-29 — INSTALLER PACKAGING & HOTFIX PATCH
- Refined macOS .dmg packaging, release tagging workflow, and installer verification ahead of the v9.0 Arcade Multiverse launch.

## [8.2.0] - 2026-12-29 — NATIVE CROSS-PLATFORM INSTALLERS & 10 BUG FIXES
- Added Native Installers for all 3 OSes: macOS Drag-to-Applications .dmg, Windows Inno Setup 6 Setup.exe, and Linux Debian/Ubuntu .deb + universal install.sh.
- Fixed 10 real gameplay, UI & platform bugs: F8 Bug Reporter mid-run resume, Rover window-blur auto-pause, Debug God Mode/Kill All in Rover Mode, Story Chapter retry, 4 unhooked power-up effects (pullOnHit, chainExtra, bulletScale, shdDur), live weapon previews, missing WebView2 error prompt, and writable per-user custom/ mod folders.

## [8.1.0] - 2026-12-29 — THE ARCADE NEXUS TEASER PATCH
- Added The Arcade Nexus roadmap screen & animated live neon maze teaser bar on the Main Menu.
- Added secret floating Arcade Token collectible in Rover expeditions + wakka.wav & nexus_chime.wav SFX.
- Upgraded GitHub Actions workflows to Node 24-native actions and immediate gh release publishing.

## [8.0.0] - 2026-12-29 — PLANETARY DESCENT (CONTRA 2D ROVER MODE)
- Restored title to NOVA VANGUARD.
- Launched Full Game Mode #2: Contra-style 2D Side-Scrolling Rover Shooter & Treasure Hunter with 6 Rovers, 8-way/Mouse aiming, Flying Weapon Pods [S/M/L/F/H/T], 12 Ancient Planetary Treasures & Surface Warden Bosses.
- Added 12-Chapter Hybrid Story Campaign alternating Orbital & Rover missions, 61-Node 2D Constellation Skill Web, 140 Power-Ups, 66 Relics, 28 Synergies, In-App Auto-Updater, and F8 Bug Reporter.

## [7.0.0] - 2026-12-28 — ASTRAL ECLIPSE FINAL BOSS, SWARM CLASS & FULL SCORES
- Added Super Final Boss #11 (ASTRAL ECLIPSE // WORLD-EATER) spanning the entire arena width with 4 Conduits, 2 Bastions & 4 Phases.
- Added Adaptive Kill-Speed Boss HP Scaling & Boss Burst-DPS Armor to keep late-game intense.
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
