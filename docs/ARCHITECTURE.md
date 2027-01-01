# Architecture & Performance Engineering

Nova Vanguard uses a **hybrid native-shell + zero-allocation HTML5 Canvas2D core** design, giving you a single ultra-fast gameplay engine shared across **macOS**, **Linux**, and **Windows** with native desktop integration on every OS.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    SHARED GAME ENGINE (src/ + assets/)                  │
│  Canvas2D Zero-Alloc Engine • Spatial Hash Grid (6×8) • Deferred Deaths │
│  6 modes • Director • FX • Campaign • Cutscenes • 204 Power-Ups         │
└───────────────┬──────────────────────┬───────────────────────┬──────────┘
                │                      │                       │
     ┌──────────▼──────────┐ ┌─────────▼──────────┐ ┌──────────▼──────────┐
     │   macOS Native Host │ │ Windows Native Host│ │  Linux Native Host  │
     │   host/macos/       │ │ host/windows/      │ │  host/linux/        │
     │ • Swift + Cocoa     │ │ • C# .NET 8        │ │ • C++17 + GTK3      │
     │ • WKWebView         │ │ • Edge WebView2    │ │ • WebKit2GTK 4.1    │
     │ • AVAudioEngine     │ │ • 127.0.0.1 HTTP   │ │ • POSIX 127.0.0.1   │
     │ • Dual-Deck Fader   │ │ • WebAudio Fader   │ │ • WebAudio Fader    │
     │ • AppSupport Save   │ │ • %APPDATA% Save   │ │ • XDG Save          │
     └─────────────────────┘ └────────────────────┘ └─────────────────────┘
```

## Key Performance & Crash-Prevention Systems

1. **Spatial Hash Grid (`6 × 8` cells):** Every frame, active enemies are inserted into 48 grid cells. Bullet collisions only test enemies in the single cell the bullet occupies — reducing collision checks from `O(B × E)` to `O(1)`.
2. **Deferred Non-Recursive Death Queue:** All AoE explosions, chain lightning, acid spreads, ghost resurrections, and splitting blobs mark enemies `dead = true` and apply damage without mutating the `enemies` array mid-loop. A single flat `processEnemyDeaths()` pass executes once per frame.
3. **Zero-Allocation Fixed Pools:** Player bullets (`260`), enemy bullets (`240`), particles (`200`), shockwave rings (`20`), popups (`32`), and additive glows (`120`) live in fixed pre-allocated pools — eliminating GC frame drops.
4. **Batched Additive GPU Glows:** All glows push into flat `Float32Array` buffers and flush in **one single `lighter` composite pass** per frame.
5. **Pre-Converted Fixed-Format Audio:** On macOS, `AVAudioConverter` pre-converts all SFX into the hardware mixer's exact format at startup so audio nodes are never disconnected mid-combat. On Windows & Linux, `AudioContext.decodeAudioData()` pre-decodes all SFX into RAM buffers over localhost with zero CORS restrictions.
6. **Zero-Leak Preview Canvases:** Animated draft/hangar preview canvases explicitly zero their backing stores (`width = 0; height = 0`) on screen transitions to prevent WebKit VRAM accumulation.
7. **4-Tier Auto-FPS Scaling:** `AUTO` mode monitors rolling FPS in every mode and steps through `ULTRA GPU → HIGH → MED → TOASTER` to maintain 60+ FPS on any machine.

## Modules

| File | Owns |
| :--- | :--- |
| `engine.js` | Orbital mode, the main loop, frame timing and the quality governor |
| `rover.js`, `labyrinth.js`, `subterra.js`, `drift.js`, `crossing.js` | One arcade mode each |
| `director.js` | What every mode shares: conditions, style ranks, Squad Link, difficulty, stars, the Daily Gauntlet and the shared HUD |
| `fx.js` | The double-resolution canvas and screen effects: boss cards, cut-ins, wipes, banners, hit-stop, slow motion |
| `campaign.js`, `cutscenes.js` | War Map, mission flow, Story tab, dialogue box |
| `scenes.js` | The 46 painted backdrops. Pure drawing code, no other dependencies |
| `stage.js` | Acts out one line of story: backdrop, characters, effects. Also puts all chapters in order |
| `powerlab.js` | Live demo battles for every power-up, driven by the same `fx` keys the game uses |
| `storage.js` | Save data and migration |
| `touch.js` | On-screen stick and buttons, phone layouts, the back gesture. Presses the same keys as the keyboard, so modes don't know about it |

Each arcade mode exposes the same functions: `start`, `stop`, `update`, `draw`, `isActive`, `setPaused`, `isPaused`, `getHudContext`, `assist` and `isLow`. The engine and director only use those, so a new mode plugs in without touching the others.

## Website
`docs/` is the website source. `tools/build-docs.mjs` generates `docs/data.js` and `docs/COMPENDIUM.md` from `assets/data` and `CHANGELOG.md`, and copies `scenes.js`, `stage.js` and `powerlab.js` so the site shows the game's own story and demos, and CI fails if they are out of date. `tools/build-web.mjs` combines `docs/` with a browser copy of the game under `play/`, and the Pages workflow publishes the result from `main`.
