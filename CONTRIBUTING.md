# Contributing to Nova Vanguard

Thank you for wanting to contribute to **Nova Vanguard**!

## Ways to Contribute
1. **Gameplay & Balance:** Tune `assets/data/*.json` (classes, vehicles, weapons, relics, synergies, galaxies, bosses) or add new power-up effects in `src/js/engine.js` & `src/js/roguelike.js`.
2. **Art & Audio Packs:** Submit replacement pixel sprites (`assets/sprites/`), custom chiptune/synthwave BGM (`assets/audio/bgm/`), or SFX (`assets/audio/sfx/`).
3. **Platform Hosts:** Improve `host/macos/AppHost.swift`, `host/linux/main.cpp`, or `host/windows/Program.cs`.
4. **Documentation:** Expand guides inside `docs/`.

## Local Development Workflow
```bash
# Any platform, in a browser (Node 22+)
node tools/dev-server.mjs

# macOS / Linux
./build.sh
make run

# Windows (PowerShell)
.\scripts\build-windows.ps1
.\dist\NovaVanguard-Windows-x64\NovaVanguard.exe
```

## Pull Request Checklist
- Run `make test`. It boots the game headlessly and plays the campaign.
- Run `make docs` after changing `assets/data`, `assets/sprites` or `CHANGELOG.md`, and commit the result.
- The script lives in `assets/data/campaign_echoes.json`. Each line has a `speaker`, `text` and `backdrop`, and can have a `mood` and an `fx` (`flash` or `shake`). Backdrops are defined in `src/js/scenes.js`.
- A new power-up effect key also needs a demo in `src/js/powerlab.js`. The tests check this.
- New battlefield conditions go in `assets/data/conditions.json`, with their behaviour in the mode's own file (`DIR.has('id')`).
- Keep hot-loop rendering zero-allocation (`bPool`, `ebPool`, `particles`, `rings`).
- Never introduce `backdrop-filter`, `ctx.filter`, or `ctx.save()`/`ctx.restore()` inside the per-frame draw loop.
- Test on at least one native host before opening a PR.
