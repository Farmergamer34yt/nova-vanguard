# Modding & Custom Assets Guide — NOVA VANGUARD v6.0

Drop overrides into **`~/Code/NovaVanguard/assets/custom/`** (press **`Cmd+O`** or open Settings → Custom Mods), then press **`Cmd+R`** to **hot-reload live**!

## Music (`assets/custom/audio/bgm/` — .wav, .mp3, .m4a, .aiff, .caf)
Every track smoothly crossfades in and out:
- **Menus & Events:** `bgm_menu`, `bgm_shop`, `bgm_bonus`
- **6 Galaxies:** `bgm_gal_acid`, `bgm_gal_forge`, `bgm_gal_cryo`, `bgm_gal_cyber`, `bgm_gal_void`, `bgm_gal_citadel`
- **10 Bosses:** `bgm_boss_1` through `bgm_boss_10`

## Sound Effects (`assets/custom/audio/sfx/`)
33 SFX keys: `shoot`, `spread`, `laser`, `missile`, `tesla`, `cryo`, `saw`, `vortex`, `acid`, `scythe`, `meteor`, `prism`, `cluster`, `chain`, `necro`, `skill`, `synergy`, `draft`, `hit`, `kill`, `kill_hi`, `boss_hit`, `boss_boom`, `nova`, `dive`, `shield`, `powerup`, `coin`, `buy`, `player_die`, `stage_start`, `boss_warn`, `victory`

## Sprites (`assets/custom/sprites/{ships,enemies,bosses}/` — .png, .webp, .jpg)
Override any of the 18 vehicles, 8 skins, 18 galaxy monsters, or 10 bosses by dropping a matching filename!

## Data Tables (`assets/custom/data/` — 13 JSON files)
Copy any file from `assets/data/` into `assets/custom/data/` to add or edit:
`galaxies.json`, `bosses.json`, `classes.json`, `vehicles.json`, `weapons.json`, `powerups.json` (104), `relics.json` (52), `synergies.json` (20), `skilltree.json`, `cosmetics.json`, `difficulties.json`, `mutators.json`, `missions.json`
