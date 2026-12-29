# Nova Vanguard — Complete Galactic Compendium

Auto-generated directly from `assets/data/*.json`: **6 Galaxies**, **10 Bosses**, **16 Classes**, **18 Vehicles**, **20 Weapons**, **104 Power-Ups**, **52 Relics**, and **20 Synergies**.

## 6 Unique Galaxies
| Galaxy | Subtitle | BGM Track | Native Monsters |
| :--- | :--- | :--- | :--- |
| **VERDANT OOZE** | Corrosive Slime Sector | `bgm_gal_acid` | `acid_blob`, `acid_spitter`, `acid_hulk` |
| **CRIMSON FORGE** | Volcanic Ember Nebula | `bgm_gal_forge` | `magma_core`, `cinder_wasp`, `forge_guard` |
| **CRYON EXPANSE** | Sub-Zero Glacial Void | `bgm_gal_cryo` | `frost_wraith`, `glacier_bug`, `hail_prism` |
| **NEON CYBERGRID** | Rogue Synthwave Matrix | `bgm_gal_cyber` | `cyber_wall`, `glitch_dart`, `data_turret` |
| **ABYSSAL RIFT** | Eldritch Singularity | `bgm_gal_void` | `void_eye`, `void_leech`, `rift_weaver` |
| **CELESTIAL CITADEL** | Radiant Solar Sanctum | `bgm_gal_citadel` | `seraph_lance`, `aegis_paladin`, `solar_cherub` |

## 10 Multi-Phase Bosses
| # | Boss | Home Galaxy | Unique Theme | Base HP | Bounty |
| :-: | :--- | :--- | :--- | :-: | :-: |
| 1 | **BIOMASS LEVIATHAN** | `acid` | `bgm_boss_1` | 170 | +220 ✦ |
| 2 | **IRON DREADNOUGHT** | `forge` | `bgm_boss_2` | 220 | +280 ✦ |
| 3 | **IGNIS COLOSSUS** | `forge` | `bgm_boss_3` | 265 | +340 ✦ |
| 4 | **CRYSTAL EMPRESS** | `cryo` | `bgm_boss_4` | 310 | +400 ✦ |
| 5 | **HIVEMIND QUEEN** | `acid` | `bgm_boss_5` | 360 | +480 ✦ |
| 6 | **PHANTOM CARRIER** | `cyber` | `bgm_boss_6` | 415 | +560 ✦ |
| 7 | **CHRONO SENTINEL** | `cyber` | `bgm_boss_7` | 475 | +640 ✦ |
| 8 | **VOID KRAKEN** | `void` | `bgm_boss_8` | 540 | +740 ✦ |
| 9 | **SERAPH ARCHON** | `citadel` | `bgm_boss_9` | 610 | +860 ✦ |
| 10 | **OMEGA SINGULARITY** | `void` | `bgm_boss_10` | 720 | +1100 ✦ |

## 16 Playable Pilot Classes
| Class | Starting Weapon | Cost | Passive | Active Skill `[E]` |
| :--- | :--- | :-: | :--- | :--- |
| **Vanguard** | `pulse` | 0 ✦ | +15% Damage. Gains +1 Shield every 2 stages. | **Overdrive Surge** (13s): 4s fire-rate surge + brief invulnerability. |
| **Pyromancer** | `napalm` | 300 ✦ | All hits ignite foes. Burning enemies explode on death! | **Solar Eruption** (12s): Launches 8 homing solar fireballs. |
| **Technomancer** | `flak` | 420 ✦ | Starts with +1 Drone. Drones & Turrets deal +45% dmg. | **Deploy Turret** (14s): Deploys an autonomous plasma turret for 9.5s. |
| **Volt Runner** | `tesla` | 540 ✦ | +20% Speed. Every 4th shot arcs Chain Lightning to 3 foes. | **EMP Blink** (10s): EMP wave clears nearby bullets & zaps 6 foes! |
| **Plague Alchemist** | `acid` | 660 ✦ | Acid/Burn/Chill spread to nearby foes on death! +30% DoT. | **Bio-Miasma** (12s): Corrosive wave dissolves bullets & melts enemy armor! |
| **Chrono Phantom** | `cryo` | 780 ✦ | 22% Crit Chance. Near-miss Grazes grant +6✦ & skill CDR. | **Stasis Field** (15s): Slows all enemies & bullets to 20% speed for 4.2s. |
| **Blade Dancer** | `boomerang` | 900 ✦ | +15% Speed. Blades/Saws/Chakrams +35% dmg & +2 pierce! | **Tempest Ring** (11s): Unleashes 10 razor plasma blades in a 360° cyclone! |
| **Astromancer** | `meteor` | 1020 ✦ | +25% Blast Area. Auto-calls a free Starfall Meteor every 4.5s! | **Meteor Shower** (13s): Rains 12 cosmic meteors across the entire fleet! |
| **Prism Architect** | `prism_beam` | 1150 ✦ | +1 Reroll, +25% Starlight ✦, Laser/Prism weapons +30% dmg. | **Prism Overclock** (12s): Fires a blinding 5-beam refracting prismatic fan! |
| **Berserker** | `shotgun` | 1280 ✦ | Up to +85% Damage scaling with Combo! 22 kills restores 1 Shield. | **Bloodlust Nova** (14s): Crimson shockwave + 4.5s double-damage rampage. |
| **Void Necromancer** | `necro_orb` | 1400 ✦ | Slain enemies have 38% chance to rise as Ghost Fighters that attack! | **Army of the Void** (13s): Instantly resurrects 6 spectral ghost fighters! |
| **Chain Warden** | `chain_gun` | 1520 ✦ | Tethers foes with plasma chains: shared dmg + explodes whole chain! | **Chain Singularity** (13s): Links ALL nearby enemies in a lethal explosive plasma chain! |
| **Titan Behemoth** | `cluster` | 1650 ✦ | GIANT 1.45x hull! +4 Max HP, +2 Shields, slow, crushes foes on ram! | **Fortress Slam** (14s): 4s unbreakable Fortress Aura that vaporizes bullets & rams! |
| **Wild Gambler** | `pulse` | 1750 ✦ | Every shot rolls dice: 5x JACKPOT crits or random bonus weapon fire! | **Loaded Dice** (11s): 5s Jackpot Frenzy: 100% Crit + bonus Starlight on every kill! |
| **Rail Assassin** | `railgun` | 1900 ✦ | +100% Damage vs Bosses & Elites! Executes foes below 18% HP. | **Mark for Death** (12s): Marks strongest target for 3x damage & blasts a Sniper Lance! |
| **Mirror Twin** | `wingmen` | 2200 ✦ | Permanent synced Hologram Clone on the opposite side copies fire! | **Tri-Mirror** (14s): Spawns 2 extra clones for 5.5s of QUAD-SHIP firepower! |

## 18 Playable Vehicles
| Vehicle | Cost | HP | Shield | Speed | Hitbox | Signature Trait |
| :--- | :-: | :-: | :-: | :-: | :-: | :--- |
| **MK-I Interceptor** | 0 ✦ | 3 | 0 | 106% | 12px | Balanced agile fighter. +10% Weapon Fire Rate. |
| **Titan Gunship** | 350 ✦ | 4 | 2 | 88% | 15px | Armored twin-hull. Fires Twin Parallel shots by default! |
| **Wraith Dart** | 500 ✦ | 2 | 1 | 132% | 7px | Micro-hitbox dodge craft. +32% Speed & +25% Crit Chance. |
| **Valkyrie-X Mech** | 750 ✦ | 3 | 1 | 98% | 13px | Shoulder Pods auto-fire Homing Micro-Rockets every 1.3s! |
| **Aegis Frigate** | 950 ✦ | 4 | 1 | 90% | 14px | Commands 2 permanent Escort Drones that shoot & block bullets! |
| **Obsidian Juggernaut** | 1150 ✦ | 5 | 2 | 82% | 16px | Heavy fortress. Shielded hits unleash an explosive shockwave! |
| **Helios Cruiser** | 1350 ✦ | 3 | 2 | 102% | 13px | Auto-charges a piercing Solar Rail Beam every 2.2s! |
| **Nebula Spectre** | 1550 ✦ | 3 | 1 | 124% | 9px | Auto-fires twin Refracting Prism needles & 1.8s Phase-Cloak! |
| **Carpet Bomber** | 650 ✦ | 4 | 1 | 92% | 14px | Drops explosive Cluster/Napalm Carpet Shells every 1.6s! |
| **Twin Catamaran** | 850 ✦ | 3 | 1 | 108% | 14px | Wide dual-prow hull: fires Twin-Linked shots + flanking bolts! |
| **Plasma Saucer** | 1000 ✦ | 3 | 2 | 114% | 12px | 360° hovering UFO: pulses radial Arc Lightning every 2.0s! |
| **Micro-Probe X** | 1100 ✦ | 2 | 0 | 138% | 6px | Tiny 6px hitbox! +38% Speed, +40% All Damage, fragile hull. |
| **Siege Rail-Tank** | 1300 ✦ | 5 | 2 | 78% | 16px | Slow armored tank. +35% Weapon Damage & +2 Pierce on all shots! |
| **Shredder Rammer** | 1400 ✦ | 4 | 2 | 110% | 13px | Starts with 2 permanent Orbiting Rip-Saws that slice bullets! |
| **Bio-Hive Symbiote** | 1650 ✦ | 4 | 1 | 96% | 13px | Living ship: regens +1 Shield every 18 kills & spits Acid! |
| **Chrono Pod** | 1800 ✦ | 3 | 2 | 118% | 10px | Near-miss Grazes trigger brief Slow-Mo & +25% Skill Cooldown! |
| **Titan Leviathan** | 2100 ✦ | 7 | 3 | 72% | 20px | COLOSSAL flagship! 7 HP, 3 Shields, slow, crushes foes on ram! |
| **Singularity Core** | 2600 ✦ | 4 | 2 | 105% | 13px | Auto-fires Gravity Vortices every 2.8s & +25% Synergy power! |

## 20 Synergy Evolutions
| Synergy | Required Pair | Evolved Effect |
| :--- | :--- | :--- |
| **⚡ STORMBRINGER** | `tesla` + `cryo` | Chilled enemies shatter into 5-way Chain Lightning bursts on hit! |
| **⚡ HELLFIRE BARRAGE** | `missiles` + `napalm` | Every Homing Missile detonates into a blazing Napalm fire pool! |
| **⚡ SINGULARITY BEAM** | `railgun` + `vortex` | Railgun fires hyper-wide Gravity Beams that pull & disintegrate foes! |
| **⚡ BLADE STORM** | `sawblade` + `chakram` | Giant flaming buzzsaws bounce across walls shredding whole waves! |
| **⚡ PRISM NOVA WALL** | `shotgun` + `wingmen` | Unleashes a devastating 11-bolt prismatic spread wall! |
| **⚡ FLAK DRONE MATRIX** | `flak` + `drone_bay` | All Orbital Drones fire explosive Flak shrapnel volleys! |
| **⚡ ABSOLUTE ZERO** | `cryo` + `crit_lens` | Crits on Chilled foes deal 3.5x damage & ice-shatter AoE! |
| **⚡ STARLIGHT SURGE** | `greed` + `magnet_c` | Every kill fires a homing Star-Bolt & boosts Fire Rate by +45%! |
| **⚡ THERMONUCLEAR** | `napalm` + `echo` | Napalm shells trigger massive double-shockwave mini-Novas! |
| **⚡ PHANTOM VOLT** | `pulse` + `tesla` | Every Pulse Blaster bolt forks crackling electric arcs on hit! |
| **⚡ ACID RAIN** | `acid` + `meteor` | Every Starfall Meteor leaves a huge corrosive acid-fire crater! |
| **⚡ PHANTOM REAPER** | `boomerang` + `orbital_saws` | Giant spectral Rip-Saws orbit & periodically launch crescent waves! |
| **⚡ PRISM CATACLYSM** | `prism_beam` + `railgun` | Hyper Railgun refracts into 5 rainbow beams on EVERY target pierced! |
| **⚡ CLUSTER INFERNO** | `cluster` + `napalm` | Cluster bomblets each erupt into blazing lava pools across the wave! |
| **⚡ PLAGUE STORM** | `acid` + `tesla` | Chain lightning infects every jumped foe with Corrosive Acid Melt! |
| **⚡ COSMIC COLLAPSE** | `meteor` + `vortex` | Vortex black holes call down Starfall Meteors onto trapped foes! |
| **⚡ SOUL SHACKLES** | `chain_gun` + `necro_orb` | Killing ANY chained enemy resurrects EVERY linked enemy as Ghost Allies! |
| **⚡ LIGHTNING BIND** | `chain_gun` + `tesla` | Plasma Chains surge with constant high-voltage arc damage every 0.3s! |
| **⚡ PLAGUE LEGION** | `necro_orb` + `acid` | Ghost Allies explode into corrosive Acid pools on impact! |
| **⚡ STARBURST MATRIX** | `cluster` + `prism_beam` | Cluster bomblets refract into 12-way rainbow laser bursts! |

## All 104 Power-Ups
| Power-Up | Category | Rarity | Effect |
| :--- | :--- | :--- | :--- |
| **Pulse Blasters** | `WEAPON` | COMMON | Rapid precision laser bolts. Scales bolt count & speed per level. |
| **Scatter Shotgun** | `WEAPON` | COMMON | Devastating fan of high-impact plasma pellets. |
| **Hyper Railgun** | `WEAPON` | COMMON | Piercing vertical rail beam that slices through entire columns. |
| **Swarm Missiles** | `WEAPON` | COMMON | Auto-locking micro-missiles that hunt down diving threats. |
| **Arc Tesla Coil** | `WEAPON` | COMMON | Electric bolts that chain lightning across nearby enemies. |
| **Plasma Sawblades** | `WEAPON` | COMMON | Spinning piercing buzzsaws that boomerang back through waves! |
| **Cryo Shards** | `WEAPON` | COMMON | Frost needles that CHILL & slow enemies by 45%. |
| **Napalm Mortar** | `WEAPON` | COMMON | Explosive shells that ignite foes & leave burning lava pools. |
| **Vortex Cannon** | `WEAPON` | COMMON | Slow gravity black holes that pull & crush nearby enemies! |
| **Ricochet Chakram** | `WEAPON` | COMMON | Razor energy discs that bounce off arena walls up to 5 times. |
| **Orbital Flak** | `WEAPON` | COMMON | Shells burst mid-air into high-speed radial shrapnel clusters. |
| **Twin Wing Lasers** | `WEAPON` | COMMON | Angled wingtip emitters that sweep both flanks continuously. |
| **Corrosive Acid** | `WEAPON` | COMMON | Toxic stream that MELTS enemy armor (+40% dmg taken + Acid DoT!). |
| **Photon Scythes** | `WEAPON` | COMMON | Wide curving twin crescent blades that sweep the arena & return! |
| **Orbiting Rip-Saws** | `WEAPON` | COMMON | Permanent spinning saws orbiting your ship—shred divers & bullets! |
| **Cluster Bomblets** | `WEAPON` | COMMON | Heavy warhead that bursts on hit into 6 explosive mini-bomblets! |
| **Refracting Prism** | `WEAPON` | COMMON | Crystal laser that SPLITS into 3 angled rainbow beams on every hit! |
| **Starfall Meteors** | `WEAPON` | COMMON | Summons diagonal cosmic meteors from above with huge splash impact! |
| **Tether Chain Gun** | `WEAPON` | COMMON | Harpoons link nearby enemies together—damage & death echo across the chain! |
| **Wraith Siphon** | `WEAPON` | COMMON | Spectral orbs that harvest souls & raise allied Ghost Fighters on kill! |
| **Forking Split** | `MUTATION` | RARE | Non-piercing bolts split into 2 mini-bolts on impact! |
| **Ricochet Coating** | `MUTATION` | RARE | All standard & spread shots bounce off arena walls once! |
| **Guillotine Rounds** | `MUTATION` | EPIC | Instantly EXECUTES non-boss enemies below 20% HP! |
| **Heavy Caliber** | `MUTATION` | COMMON | +28% Damage & wider projectile hitboxes (-8% fire rate). |
| **Rail Velocity** | `MUTATION` | COMMON | +35% Projectile Speed & +12% Crit Chance. |
| **Siphon Rounds** | `MUTATION` | EPIC | Every 30 kills heals +1 Shield (or +1 HP every 95 kills!). |
| **Gravity Rounds** | `MUTATION` | RARE | Hits gently pull nearby enemies together for AoE combos! |
| **Tether Barbs** | `MUTATION` | EPIC | 22% chance on ANY hit to Chain-Tether enemy to its neighbor! |
| **Frostbite Tips** | `MUTATION` | COMMON | 25% chance on ANY hit to Chill enemy (-45% speed). |
| **Incendiary Tips** | `MUTATION` | COMMON | 30% chance on ANY hit to Ignite enemy (Burn DoT). |
| **Venom Tips** | `MUTATION` | COMMON | 25% chance on ANY hit to Apply Acid Melt (+40% dmg taken). |
| **Seeker Fins** | `MUTATION` | EPIC | Standard & Cryo bolts curve softly toward nearby targets! |
| **Tailgun Turret** | `MUTATION` | COMMON | Fires 2 rear/flank defensive lasers every volley! |
| **Sidewinder Pods** | `MUTATION` | RARE | Launches horizontal sweeping bolts across the screen! |
| **Nullifier Rounds** | `MUTATION` | EPIC | Heavy/Laser/Saw shots have 35% chance to erase enemy bullets! |
| **Super-Crit Matrix** | `MUTATION` | RARE | Crit Chance above 100% triggers 4x ULTRA-CRITS! (+15% Crit). |
| **Titan Slayer** | `MUTATION` | RARE | +45% Damage specifically against Bosses & Boss Turrets! |
| **Elite Hunter** | `MUTATION` | COMMON | +55% Damage vs Elite enemies & Elites drop 2x Starlight! |
| **Shield Disruptor** | `MUTATION` | COMMON | Ignores Aegis shields & deals +60% damage to armored enemies! |
| **Double-Tap Chamber** | `MUTATION` | RARE | 20% chance for any shot to fire a staggered second burst! |
| **Volatile Crits** | `MUTATION` | EPIC | Critical hits unleash a mini-explosion damaging nearby foes! |
| **Static Detonator** | `MUTATION` | RARE | Killing an enemy arcs Chain Lightning to 2 nearby foes! |
| **Plague Burst** | `MUTATION` | RARE | Killing an enemy splatters a brief Acid Melt puddle! |
| **Soul Harvester** | `MUTATION` | EPIC | 20% chance on ANY kill to raise a ghostly Ally Fighter! |
| **Counter-Missiles** | `MUTATION` | RARE | Near-missing enemy bullets auto-launches 2 Homing Missiles! |
| **Static Dodge** | `MUTATION` | RARE | Near-missing enemy bullets zaps nearest foe with Lightning! |
| **Combo Rail-Surge** | `MUTATION` | RARE | Every 10-hit combo fires a free Hyper Railgun beam! |
| **Astral Conduit** | `MUTATION` | RARE | Using your [E] Class Skill also rains 4 Starfall Meteors! |
| **Shockwave Mastery** | `MUTATION` | RARE | Using your [E] Class Skill erases nearby enemy bullets! |
| **Reflex Capacitor** | `MUTATION` | RARE | Taking a shield/hull hit triggers 2.5s Time Slow! |
| **Retaliation Core** | `MUTATION` | COMMON | Losing a shield blasts a 200px shockwave around your ship! |
| **Helix Modulator** | `MUTATION` | COMMON | +1 Extra projectile & +15% Fire Rate on all weapons! |
| **Cursed: Glass Fury** | `CURSED` | EPIC | +75% ALL Damage, but Max HP is reduced by 1! |
| **Cursed: Blood Pact** | `CURSED` | EPIC | +50% Fire Rate & +40% Crit, but Shield duration halved! |
| **Cursed: Swarm Lure** | `CURSED` | EPIC | +35% MORE Enemies spawn, but +80% Starlight ✦ & +30% Damage! |
| **Cursed: Lead Armor** | `CURSED` | RARE | +2 Max HP & +3 Shields immediately, but -16% Move Speed! |
| **Cursed: Overdrive** | `CURSED` | RARE | +45% Move Speed & +35% Fire Rate, but slightly larger hitbox! |
| **Cursed: Void Greed** | `CURSED` | EPIC | +100% Starlight ✦ earned, but enemies move 18% faster! |
| **Cursed: Chaos Dice** | `CURSED` | RARE | Shots randomly deal 0.5x to 3.5x damage + 20% random status! |
| **Aura: Cryo Halo** | `AURA` | RARE | A 150px freezing aura around your ship chills divers & slows fire! |
| **Aura: Solar Corona** | `AURA` | RARE | A 135px burning halo scorches any enemy diving close! |
| **Aura: Tesla Field** | `AURA` | EPIC | Periodically zaps the closest enemy every 0.85s automatically! |
| **Aura: Soul Tether** | `AURA` | RARE | Your Ghost Allies & Drones deal +60% Damage & move faster! |
| **Kinetic Momentum** | `PERK` | COMMON | Moving continuously ramps up to +40% Fire Rate! |
| **Siege Focus** | `PERK` | COMMON | Holding steady ramps up to +55% Weapon Damage! |
| **Adrenaline Core** | `PERK` | RARE | When at 1 HP, gain +80% Damage & +40% Speed! |
| **Phoenix Protocol** | `PERK` | EPIC | Once per run, survive lethal damage with a full Nova Blast! |
| **Fortress Plating** | `PERK` | COMMON | +1 Max HP & +2 Shield charges immediately! |
| **Capacitor Shield** | `PERK` | RARE | Automatically regenerates +1 Shield every 14 seconds! |
| **Neural Accelerator** | `PERK` | COMMON | -25% Active Class Skill [E] cooldown! |
| **Flow State** | `PERK` | RARE | Combo timer lasts 2x longer & Combo grants +2% Crit per hit! |
| **Gilded Munitions** | `PERK` | EPIC | +1% All Damage for every 100 Starlight you hold (up to +85%)! |
| **Warhead Stockpile** | `PERK` | COMMON | +2 Nova Bombs immediately & Nova deals +60% Boss damage! |
| **Drone Swarms** | `PERK` | RARE | +2 Permanent Orbital Drones that shoot & block bullets! |
| **Auto-Turret Drop** | `PERK` | RARE | Automatically deploys a free plasma turret every 16 seconds! |
| **Elemental Mastery** | `PERK` | EPIC | Enemies with 2+ statuses (Burn/Chill/Acid) take +80% Damage! |
| **Bladesmith** | `PERK` | RARE | Sawblades, Scythes, Rip-Saws & Chakrams +45% dmg & +25% size! |
| **Cataclysmic Blast** | `PERK` | COMMON | +35% Explosion, Fire Pool & Vortex Radius! |
| **Draft Architect** | `PERK` | RARE | +3 Draft Rerolls & +2 Banish charges immediately! |
| **Headhunter** | `PERK` | COMMON | +40% Starlight ✦ earned from all sources! |
| **Plasma Thorns** | `PERK` | COMMON | Ramming enemies deals massive damage & grants brief invuln! |
| **Phase Micro-Hull** | `PERK` | RARE | Shrinks your ship hitbox by 30% for insane bullet-hell dodging! |
| **Warden's Grasp** | `PERK` | RARE | Plasma Chains link +2 extra enemies & echo +40% more damage! |
| **Lich Sovereign** | `PERK` | EPIC | Max Ghost Allies +5 & every 12 kills raises a Giant Ghost! |
| **Plasma Core I** | `STAT` | COMMON | +20% All Weapon Damage. |
| **Plasma Core II** | `STAT` | RARE | +35% All Weapon Damage. |
| **Rapid Loader I** | `STAT` | COMMON | +20% Fire Rate across all weapons. |
| **Rapid Loader II** | `STAT` | RARE | +34% Fire Rate across all weapons. |
| **Optic Sight I** | `STAT` | COMMON | +15% Crit Chance & +25% Crit Damage. |
| **Optic Sight II** | `STAT` | RARE | +24% Crit Chance & +45% Crit Damage. |
| **Ion Thrusters I** | `STAT` | COMMON | +16% Ship Move Speed. |
| **Ion Thrusters II** | `STAT` | RARE | +26% Ship Move Speed & +15% Graze radius. |
| **Tungsten Tips I** | `STAT` | COMMON | +1 Pierce on all piercing-eligible shots. |
| **Tungsten Tips II** | `STAT` | RARE | +2 Pierce on all piercing-eligible shots. |
| **Catalyst Fuel I** | `STAT` | COMMON | +40% Burn & Acid Damage over time. |
| **Catalyst Fuel II** | `STAT` | RARE | +75% Burn & Acid Damage over time. |
| **Nano Barrier** | `STAT` | COMMON | Instantly restores +2 Plasma Shields. |
| **Titanium Hull** | `STAT` | RARE | +1 Max HP & heals +1 HP immediately! |
| **Wingman Beacon** | `STAT` | EPIC | Immediately activates DUAL FIGHTER twin ships! |
| **Quantum Coils** | `STAT` | COMMON | -18% Active Skill [E] Cooldown & +10% Fire Rate. |
| **Arc Amplifier** | `STAT` | COMMON | +2 Chain Lightning Jumps & +20% Electric Damage. |
| **Twin Chamber** | `STAT` | EPIC | +1 Extra Projectile on Pulse, Cryo, Acid & Chakram! |
| **Starlight Charm** | `STAT` | COMMON | +30% Starlight ✦ earned & +1 Free Draft Reroll. |
| **Omega Catalyst** | `STAT` | EPIC | +15% Damage, +15% Fire Rate, +15% Speed, +15% Crit! |

## All 52 Relics
| Relic | Rarity | Effect |
| :--- | :--- | :--- |
| **Overclock Barrel** | COMMON | +18% Fire Rate across ALL weapons. |
| **Split Prism** | RARE | +1 Extra projectile on Pulse, Cryo, Acid, Chakram & Flak! |
| **Targeting Lens** | COMMON | +16% Crit Chance & +40% Crit Damage. |
| **Pyrite Warheads** | COMMON | +22% Damage & all shots ignite Burn DoT. |
| **Sub-Zero Core** | RARE | Chilled enemies take +40% bonus damage from all sources. |
| **Chain Capacitor** | RARE | Lightning chains jump +2 extra targets & +25% dmg. |
| **Nanite Hull** | EPIC | Restores +1 Shield every 26 kills. |
| **Drone Bay** | RARE | +1 Permanent Orbital Drone that shoots & blocks bullets! |
| **Echo Chamber** | EPIC | 28% chance for any weapon volley to DOUBLE-CAST! |
| **Gravity Coil** | COMMON | +30% Starlight ✦ earned & +15% Area size. |
| **Glass Reactor** | EPIC | +55% ALL Damage! High-octane glass-cannon core. |
| **Graze Dynamo** | RARE | Near-missing bullets grants +8✦ & cuts [E] Skill CD. |
| **Starlight Greed** | RARE | +45% Starlight ✦ earned on every kill & boss! |
| **Aegis Battery** | COMMON | +2 Plasma Shield charges immediately! |
| **Blast Amplifier** | COMMON | +30% Blast Radius on Napalm, Meteors, Cluster & Vortex! |
| **Plague Catalyst** | RARE | Burn, Acid & Chill deal +55% DoT & last longer! |
| **Phase Rounds** | RARE | +1 Pierce on Pulse, Shotgun, Cryo, Acid & Wing Lasers! |
| **Quantum Dice** | EPIC | +2 Draft Rerolls, +1 Banish & +15% Crit Chance! |
| **Soul Urn** | RARE | 18% chance on ANY kill to summon a Ghost Ally Fighter! |
| **Warden Shackles** | RARE | Tether Chains deal +45% shared damage & link +1 enemy! |
| **Regicide Crown** | EPIC | +50% Damage to Bosses & Bosses drop +40% Starlight! |
| **Pocket Hourglass** | RARE | -22% Active Skill [E] cooldown & Time Slow lasts longer! |
| **Bubbling Flask** | COMMON | 35% chance on hit to apply Corrosive Acid Melt! |
| **Glacial Ring** | COMMON | 35% chance on hit to Chill enemy (-45% speed)! |
| **Tesla Sparkplug** | COMMON | Kills arc Chain Lightning to 2 nearby enemies! |
| **Singularity Lens** | EPIC | Hits pull enemies together + 25% bigger Vortex/Blast! |
| **Crimson Chalice** | EPIC | +1 Max HP, +1 HP heal, & +25% Damage! |
| **Mirror Shard** | EPIC | +1 Extra Projectile & 15% Double-Cast chance! |
| **Plasma Whetstone** | COMMON | +35% Damage on all Sawblade, Scythe & Chakram weapons! |
| **Turret AI Chip** | RARE | Auto-deploys a friendly plasma turret every 18s! |
| **Nova Core** | RARE | +1 Nova Bomb & Nova Bombs deal +80% Boss damage! |
| **Solar Feather** | EPIC | Revive once on fatal hit with a massive Nova Shockwave! |
| **Zero-G Thrusters** | COMMON | +20% Move Speed & -2px smaller dodge hitbox! |
| **Assassin Scope** | RARE | Executes non-boss enemies below 16% HP & +12% Crit! |
| **Prismatic Heart** | EPIC | Crits unleash an AoE energy burst & +12% Crit! |
| **Nullifier Orb** | EPIC | 30% chance for heavy shots to erase enemy bullets! |
| **Kinetic Generator** | RARE | Regenerates +1 Shield automatically every 16 seconds! |
| **Infinite Belt** | COMMON | Combo lasts 2x longer & +12% Fire Rate! |
| **Starlight Bullion** | RARE | +1% Damage per 100 Starlight held (up to +75%)! |
| **Inquisitor Crest** | COMMON | +50% Damage vs Elite enemies! |
| **Armor Piercer** | COMMON | Ignores Aegis shields & +1 Pierce on all shots! |
| **Falling Star** | RARE | Using [E] Skill rains 3 free Starfall Meteors! |
| **EMP Discharge** | RARE | Losing a shield blasts a 200px shockwave & slows time! |
| **Vengeful Pod** | RARE | Near-missing enemy bullets launches 2 Homing Missiles! |
| **Twin Wing Module** | COMMON | Adds 2 rear/flank defensive lasers to every volley! |
| **Sidewinder Core** | RARE | Adds horizontal sweeping bolts to your volleys! |
| **Ricochet Matrix** | RARE | All standard & spread shots bounce off arena walls! |
| **Fractal Crystal** | EPIC | Non-piercing bolts split into 2 mini-bolts on hit! |
| **Winter Crown** | RARE | Projects a 140px freezing halo that chills close enemies! |
| **Corona Mantle** | RARE | Projects a 130px burning halo that scorches diving foes! |
| **Storm Crown** | EPIC | Auto-zaps the nearest enemy with lightning every 0.9s! |
| **Aether Monolith** | EPIC | +20% Damage, +20% Fire Rate, +15% Crit, +1 Shield! |
