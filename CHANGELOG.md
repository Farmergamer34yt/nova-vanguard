# Changelog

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
