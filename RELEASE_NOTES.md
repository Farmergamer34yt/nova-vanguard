# ✦ Nova Vanguard v9.1.0 — Labyrinth Overhaul, 7 Maze Bosses, Convergence Teaser & Fixed Multi-OS Releases

### Fixed — GitHub Releases & Cross-Platform Installers
- **Fixed Stale macOS `.dmg` Uploads:** Build & publish scripts now automatically purge older version `.dmg` / `.deb` / `Setup.exe` installers from `dist/` before building and upload only the exact current version's installers — eliminating duplicate older DMGs on releases.
- **Guaranteed Multi-OS Release Assets:** Fixed Windows & Linux installer CI steps so **macOS (`.dmg` + `.zip`)**, **Windows (`Setup.exe` + `.zip`)**, and **Linux (`.deb` + `.tar.gz`)** all compile and attach cleanly to every release.
- **Detailed Release Notes:** Releases now automatically display full formatted "What's New & Fixed" notes instead of only a compare link.
- **Windows Mod Loader Fix:** Fixed `host/windows/Program.cs` so custom mod pack sprites & audio are scanned before `__ASSET_URLS__` and `__AUDIO_URLS__` are injected.

### Expanded — Project Labyrinth (7 Unique Multi-Mechanic Bosses!)
Expanded Project Labyrinth from 3 bosses to **7 unique Boss Chamber encounters**, each with custom pixel art, live Boss HP & Switch HUD bars, and real chamber hazards:
1. **Floor 1 — The Neon Warden:** 4 Circuit Switches + Sweeping Crimson Laser
2. **Floor 2 — The Phantom Hydra:** 3 Orbiting Hydra Wisps + 4 Rift Switches
3. **Floor 3 — Cryo Sentinel:** Expanding Frost Slow Pulse Rings + 4 Thermal Switches
4. **Floor 4 — Cyber Spider:** Pulsing Diagonal Laser Web Traps + 4 Anchor Nodes
5. **Floor 5 — Void Devourer:** Active Gravity Pull Vortex + 5 Rift Seals
6. **Floor 6 — Chrono Phantom:** Quadrant Blink Teleporting + 5 Temporal Switches
7. **Floor 7+ — The Maze Architect:** Dual Rotating Cross-Lasers + 5 Architect Relays + 6 Core HP
- Added **Labyrinth Boss Chamber Jump (`FL.1–FL.7`)** buttons inside the `F9` Developer Debug Sandbox!

### Teased — `🌌 THE CONVERGENCE CAMPAIGN` (Overarching All-Modes Saga)
- Teased the upcoming overarching multi-mode Galactic War campaign linking **Orbital Assault + Planetary Descent Rover + Project Labyrinth + Project Subterra** inside both **Story Campaign** (`#screen-story`) and **The Arcade Nexus** (`#screen-nexus`), complete with an animated 4-Theater Galactic War Map briefing cutscene.

---

### Downloads Included in This Release
- **macOS:** `NovaVanguard-9.1.0-macOS-Installer.dmg` *(Drag to Applications)* & `NovaVanguard-macOS.zip` *(In-App Auto-Updater)*
- **Windows x64:** `NovaVanguard-9.1.0-Windows-x64-Setup.exe` *(Native Wizard Installer)* & `NovaVanguard-Windows-x64.zip` *(Portable)*
- **Linux x64:** `nova-vanguard_9.1.0_amd64.deb` *(Debian/Ubuntu)* & `NovaVanguard-Linux-x64.tar.gz` *(Universal with `install.sh`)*
