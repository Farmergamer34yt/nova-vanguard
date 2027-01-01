<p align="center"><img src="docs/assets/hero_banner.png" alt="Nova Vanguard: six arcade games, one war for tomorrow" width="100%"></p>

<p align="center">
  <a href="https://farmergamer34yt.github.io/nova-vanguard/"><b>Website</b></a> ·
  <a href="https://github.com/Farmergamer34yt/nova-vanguard/releases"><b>Download</b></a> ·
  <a href="docs/GAMEPLAY.md"><b>How to play</b></a> ·
  <a href="docs/MODDING.md"><b>Mods</b></a> ·
  <a href="CHANGELOG.md"><b>What's new in v9.9</b></a>
</p>

[![Build & Release](https://github.com/Farmergamer34yt/nova-vanguard/actions/workflows/ci-release.yml/badge.svg)](https://github.com/Farmergamer34yt/nova-vanguard/actions/workflows/ci-release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-38e8ff?style=flat-square)](LICENSE)

**Nova Vanguard** is a free retro arcade roguelike for Android, macOS, Windows, Linux and the browser. Six complete games share one story, one squad and one set of upgrades.

## The campaign: Echoes of the Past

<table><tr>
<td width="50%"><img src="docs/assets/shots/map.png" alt="The War Map campaign screen"></td>
<td width="50%"><img src="docs/assets/shots/cutscene.png" alt="The Pilot and his wingman Rook at the Academy, nine years ago"></td>
</tr></table>

Nine years ago the Pilot lost his wingman. All he has left is eleven seconds of radio, and he plays it every night. Then one night the recording runs for twelve seconds, and by morning the sky is full of ships.

The armada freezes people inside the best day of their lives. It isn't here to conquer. Somebody called it.

- **38 missions in three acts** on an animated War Map, switching between five of the games.
- **Up to three stars per mission**, for clearing it, taking four hits or fewer, and reaching style rank A.
- **Three difficulties:** Story, Standard and Hardcore. Change it whenever you like.
- **Victories carry over.** The Hacker's win in Beat 15 halves the final boss's shield conduits, for example.
- **One story from the first scene to after the credits**, acted out by the squad across 46 animated backdrops.
- **A Story tab** that plays every scene you have reached back to back, like a film. You can also [watch it on the website](https://farmergamer34yt.github.io/nova-vanguard/#watch).

<table><tr>
<td width="33%"><img src="docs/assets/shots/story_clock.png" alt="Founders' Plaza, stopped at 8:42"></td>
<td width="33%"><img src="docs/assets/shots/story_tear.png" alt="The night the sky answered"></td>
<td width="33%"><img src="docs/assets/shots/story_world.png" alt="The first world that could not let go"></td>
</tr></table>

## Six games

| | Mode | How it plays | Bosses |
| :---: | :--- | :--- | :---: |
| <img src="docs/assets/shots/orbital.png" width="150" alt="Orbital Assault"> | **Orbital Assault** | Swarm shooter. Draft weapons until they fuse into synergies. 17 classes, 18 ships. | 11 |
| <img src="docs/assets/shots/rover.png" width="150" alt="Planetary Descent"> | **Planetary Descent** | Run and gun across worlds with sky islands, surface and caverns. 6 rovers, 12 treasures. | 7 |
| <img src="docs/assets/shots/labyrinth.png" width="150" alt="Project Labyrinth"> | **Project Labyrinth** | A huge maze in the dark. Eat pellets, open the boss chamber, trip the switches. | 7 |
| <img src="docs/assets/shots/subterra.png" width="150" alt="Project Subterra"> | **Project Subterra** | Dig your own tunnels, manage drill heat and drop boulders on what is chasing you. 5 rigs. | 7 |
| <img src="docs/assets/shots/drift.png" width="150" alt="Arcade Drift"> | **Arcade Drift** | Highway pursuit. Chain drifts for nitro, hit ramps and ram the boss. 5 cars. | 7 |
| <img src="docs/assets/shots/crossing.png" width="150" alt="The Crossing"> | **The Crossing** | Lead a line of frightened people over roads, rivers and rails. Rush and they panic, wait and the static takes the route. 5 kits. | 5 |

**Shared by every mode**

- **Battlefield conditions:** 30 of them, five per mode, from meteor showers to pea-soup fog. They change how a run plays.
- **Squad Link:** press `R` to call another hero into your game. Each has a different assist, and your bond with them grows.
- **Style ranks** from D to SS, with a graded results screen.
- **Daily Gauntlet:** the same challenge for everyone each day, worth 400 Starlight at rank B.
- **204 power-ups, 66 relics, 28 synergies** and six skill webs with 206 nodes. Every power-up has a [live demo](https://farmergamer34yt.github.io/nova-vanguard/#lab).
- **33 music tracks** and full gamepad support with rebindable keys.

## Play

**Download:** get an installer from [Releases](https://github.com/Farmergamer34yt/nova-vanguard/releases): `.apk` for Android (beta), `.dmg` for macOS, `Setup.exe` for Windows, `.deb` or `.tar.gz` for Linux.

**In a browser:** open the [website](https://farmergamer34yt.github.io/nova-vanguard/) and choose *Play in your browser*. It works on phones and tablets too. From a copy of this repository, run `make dev` (needs Node 22 or newer).

**Build it yourself:**

| Platform | Command |
| :--- | :--- |
| Android ([details](docs/ANDROID.md)) | `node tools/build-android.mjs` |
| macOS | `./scripts/build-macos-dmg.sh` then `open "dist/Nova Vanguard.app"` |
| Windows (.NET 8 SDK and Inno Setup 6) | `.\scripts\build-windows-installer.ps1` |
| Linux | `./scripts/build-linux-deb.sh` then `sudo apt install ./dist/nova-vanguard_*_amd64.deb` |

Linux packages and other details are in [docs/BUILDING.md](docs/BUILDING.md).

## Controls

| Mode | Move | Main | Shift | E | B |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Orbital | `A` `D` | `Space` fire | | Class skill | Nova bomb |
| Rover | `A` `D`, `W` jump | `Space` or click to fire | Turbo dash | Orbital strike | Mega mortar |
| Labyrinth | `W` `A` `S` `D` | | Phase dash | Plasma chomp | |
| Subterra | `W` `A` `S` `D` | `Space` pressure wave | Overclock | Sonar | |
| Drift | `A` `D` | Hold `Space` to drift | Nitro | EMP | Rocket |
| Crossing | `W` `A` `S` `D` | `Space` call the line in | Dash | Flare | |

In every mode: `R` Squad Link, `P` or `Esc` pause, `F8` report a bug. Arrow keys also work. Keys can be changed in Settings.

### Touch

<table><tr>
<td width="33%"><img src="docs/assets/shots/touch_orbital.png" alt="Orbital Assault on a phone"></td>
<td width="33%"><img src="docs/assets/shots/touch_rover.png" alt="Planetary Descent on a phone"></td>
<td width="33%"><img src="docs/assets/shots/touch_drift.png" alt="Arcade Drift on a phone"></td>
</tr></table>

Move with your left thumb and use the buttons on the right. In Orbital, drag anywhere to fly. Shooting is automatic, and in Rover you can touch the game screen to aim. Settings has button size, vibration, auto-fire and a left-handed layout.

## Make it yours

Drop a folder into `custom/mods/` to add classes, vehicles, power-ups, sprites and music, then switch it on in the in-game Mod Manager. The [modding guide](docs/MODDING.md) has templates to copy.

## For developers

The game is plain JavaScript on a 2D canvas with no build step, wrapped in a small native app for each platform.

```bash
make dev     # play in a browser
make test    # headless test that boots the game and plays the campaign (needs Chrome)
make docs    # regenerate the website codex and docs/COMPENDIUM.md from the game's data
make android # build the Android app (needs the Android SDK)
make web     # build the website plus the playable browser version into site/
```

[Architecture](docs/ARCHITECTURE.md) · [Building](docs/BUILDING.md) · [Compendium](docs/COMPENDIUM.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
