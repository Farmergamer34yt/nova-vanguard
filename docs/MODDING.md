# Complete Modding Guide — Add Anything to Nova Vanguard v9.0

Nova Vanguard supports **two levels of modding** across **macOS, Windows, and Linux** — with live hot-reload (`Cmd+R` on macOS, `Ctrl+R` on Windows/Linux) and zero recompiling!

---

## Where Your Mod Folder Lives
Click **Settings (`⚙`) → `📁 CUSTOM MODS`** inside the game to open your writable mods folder directly:
* **macOS (Installed):** `~/Library/Application Support/NovaVanguard/custom/`
* **Windows (Installed):** `%APPDATA%\NovaVanguard\custom\`
* **Linux (Installed):** `~/.local/share/NovaVanguard/custom/`
* **Dev Repo (Running from `dist/`):** `~/Code/NovaVanguard/assets/custom/`

---

## Method 1: Full Additive Mod Packs (`custom/mods/<your_mod>/`)
Create a new folder inside `custom/mods/` (for example, `custom/mods/my_super_pack/`) with a **`mod.json`** file. Everything inside `"add"` is **merged non-destructively** into the game (new IDs are appended; matching IDs override existing ones!).

```
custom/mods/my_super_pack/
├── mod.json          # Adds Classes, Vehicles, Rovers, Weapons, Power-Ups, Relics, Synergies, Galaxies, Bosses, Cosmetics!
├── plugin.js         # (Optional) Custom JavaScript code executed at game startup!
├── sprites/          # (Optional) Custom .png / .webp / .jpg sprites (e.g. ships/my_ship.png)
└── audio/            # (Optional) Custom .wav / .mp3 / .m4a / .ogg SFX or BGM tracks
```

### Complete `mod.json` Template (Copy & Customize!)
```json
{
  "id": "my_super_pack",
  "name": "My Super Mod Pack",
  "author": "YourName",
  "version": "1.0.0",
  "enabled": true,
  "description": "Adds a custom Class, Vehicle, Rover, Power-Up, Relic, Synergy, and Cosmetic Skin!",
  "add": {
    "classes": [
      {
        "id": "mod_paladin",
        "name": "Solar Paladin",
        "cost": 0,
        "color": "#ffd447",
        "startWeapon": "solar_whip",
        "activeName": "Solar Bastion",
        "activeCd": 11,
        "passive": "+25% All Damage & +2 Starting Shields.",
        "activeDesc": "Triggers a massive solar shockwave!"
      }
    ],
    "vehicles": [
      {
        "id": "mod_falcon",
        "name": "Star Falcon",
        "cost": 0,
        "sprite": "ships/my_falcon",
        "hp": 4,
        "shield": 2,
        "speed": 1.25,
        "hitbox": 10,
        "scale": 1.0,
        "trait": "Custom twin-barrel agile fighter!",
        "bonusWeapon": "twin_barrels"
      }
    ],
    "rovers": [
      {
        "id": "mod_buggy",
        "name": "Hyper Dune-Rig",
        "cost": 0,
        "sprite": "rovers/rov_hopper",
        "hp": 7,
        "speed": 310,
        "jump": 560,
        "doubleJump": true,
        "startWep": "S",
        "color": "#00ffaa",
        "trait": "Ultra-fast custom treasure buggy starting with Spread [S]!"
      }
    ],
    "powerups": [
      {
        "id": "mod_super_core",
        "name": "Hyper Nova Core",
        "category": "MUTATION",
        "rarity": "EPIC",
        "icon": "★",
        "color": "#00ffdd",
        "desc": "+40% Damage, +25% Fire Rate & +1 Pierce!",
        "fx": { "dmg": 0.40, "rof": 0.25, "pierce": 1 }
      }
    ],
    "labyrinth_powerups": [
      {
        "id": "lp_mod_warp",
        "name": "Turbo Phase Ring",
        "icon": "⚡",
        "color": "#ff44ee",
        "rarity": "EPIC",
        "desc": "+30% Maze Speed & +4s Power Frenzy!",
        "fx": { "labSpd": 0.30, "labFrenzy": 4.0 }
      }
    ],
    "relics": [
      {
        "id": "mod_relic_crown",
        "name": "Emperor's Seal",
        "rarity": "EPIC",
        "color": "#ffd447",
        "desc": "+30% Boss Damage, +1 Extra Shot & +50% Starlight ✦!",
        "fx": { "bossDmg": 0.30, "extraProj": 1, "credit": 0.50 }
      }
    ],
    "synergies": [
      {
        "id": "mod_syn_sun",
        "name": "MODDED SUPERNOVA",
        "req": ["solar_whip", "mod_relic_crown"],
        "color": "#ffd447",
        "desc": "Custom synergy pairing Solar Whip + Emperor's Seal!"
      }
    ],
    "cosmetics": {
      "lasers": [
        { "id": "mod_ice_fire", "name": "Frostfire Bolt", "cost": 0, "outer": "#00ffaa", "inner": "#ffffff", "glow": "glowCyan", "desc": "Custom emerald-white laser bolts." }
      ]
    }
  }
}
```

### Supported `fx` Keys for Custom Power-Ups & Relics
* **Orbital Combat:** `dmg`, `rof`, `crit`, `critDmg`, `speed`, `pierce`, `extraProj`, `echo`, `area`, `dot`, `bossDmg`, `eliteDmg`, `bladeDmg`, `minionDmg`, `drones`, `chainJump`, `chainChance`, `chainExtra`, `burnChance`, `chillChance`, `acidChance`, `chillBonus`, `executePct`, `armorPierce`, `bulletEat`, `splitOnHit`, `wallBounce`, `pullOnHit`, `softHoming`, `critNova`, `killVolt`, `killAcid`, `killGhost`, `frostAura`, `burnAura`, `voltAura`, `skillCdr`, `addShield`, `maxHp`, `heal`, `addNova`, `revive`, `rerolls`, `banishes`, `credit`, `xpGain`, `bulletScale`
* **Rover Mode:** `rovHp`, `rovShield`, `rovSpd`, `rovJump`, `rovAirJump`, `rovDash`, `rovDashRam`, `rovDashBoom`, `rovDmg`, `rovRof`, `rovBunker`, `rovSpread`, `rovAutoAA`, `rovLoot`, `rovExtraTr`, `rovSkillCdr`, `rovHazImm`, `rovGlide`
* **Labyrinth Mode:** `labSpd`, `labFrenzy`, `labMagnet`, `labWallPhase`, `labCannonDmg`, `labSlowAura`, `labChainEat`, `addLabShield`, `labPowerStun`, `labDecoy`, `labLoot`, `labBossDmg`, `labPelletShd`, `labEatExt`, `labDashCdr`, `labSkillCdr`, `labFullMap`, `labLives`

### Custom JavaScript Plugins (`plugin.js`)
Drop a `plugin.js` inside your mod folder to run custom logic when the game boots:
```javascript
// Runs automatically with NV_CONFIG passed in!
console.log("My Mod Loaded! Total Power-Ups:", NV_CONFIG.POWERUPS.length);
```

---

## Method 2: Quick File Overrides (`custom/sprites/`, `custom/audio/`, `custom/data/`)
Drop any file with the same filename to replace a default asset instantly:
* **Audio (`.wav`, `.mp3`, `.m4a`, `.aiff`, `.ogg`):** `custom/audio/sfx/` (48 SFX) & `custom/audio/bgm/` (`bgm_menu`, `bgm_shop`, `bgm_bonus`, `bgm_cutscene`, `bgm_gal_*`, `bgm_boss_1..11`, `bgm_rover_surface`, `bgm_rover_boss`, `bgm_labyrinth`, `bgm_labyrinth_boss`).
* **Sprites (`.png`, `.webp`, `.jpg`):** `custom/sprites/{ships,rovers,enemies,bosses,labyrinth,items}/`.
* **Whole Data Tables (`.json`):** Copy any file from `assets/data/` into `custom/data/` to rebalance everything.

Check **Settings (`⚙`)** to see all currently active Mod Packs, then press **`Cmd+R` / `Ctrl+R`** to hot-reload your changes live!

## Subterra and Drift content (v9.5+)

Mod packs can add or override entries in the two newest modes. Entries use the same shape as
`assets/data/subterra.json`, `assets/data/drift.json` and `assets/data/crossing.json`, and match on `id`:

```json
{ "add": { "subterra": { "rigs": [], "powerups": [], "bosses": [] }, "drift": { "cars": [], "powerups": [], "bosses": [] }, "crossing": { "kits": [], "powerups": [], "bosses": [] } } }
```

Players can switch packs off in **Settings → Mod Manager** without editing `mod.json`.
