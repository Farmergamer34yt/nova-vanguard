# Architecture & Performance Engineering

Nova Vanguard uses a **hybrid native-shell + zero-allocation HTML5 Canvas2D core** design, giving you a single ultra-fast gameplay engine shared across **macOS**, **Linux**, and **Windows** with native desktop integration on every OS.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    SHARED GAME ENGINE (src/ + assets/)                  │
│  Canvas2D Zero-Alloc Engine • Spatial Hash Grid (6×8) • Deferred Deaths │
│  104 Power-Ups • 52 Relics • 16 Classes • 18 Vehicles • 6 Galaxies      │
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
7. **4-Tier Auto-FPS Scaling:** `AUTO` mode monitors rolling FPS and steps cleanly through `ULTRA GPU → HIGH → MED → TOASTER` to maintain 60+ FPS on any machine.
