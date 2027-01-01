window.NV_CONFIG = (() => {
  const D = window.__DATA_JSON__ || {};
  const RANKS = [
    { name: 'CADET',           xp: 0,     bonus: 0 },
    { name: 'ENSIGN',          xp: 450,   bonus: 150 },
    { name: 'WINGMAN',         xp: 1100,  bonus: 220 },
    { name: 'PILOT MK-II',     xp: 2000,  bonus: 280 },
    { name: 'LIEUTENANT',      xp: 3200,  bonus: 360 },
    { name: 'SQUAD LEADER',    xp: 4800,  bonus: 460 },
    { name: 'CAPTAIN',         xp: 6800,  bonus: 580 },
    { name: 'ACE PILOT',       xp: 9400,  bonus: 720 },
    { name: 'STAR COMMANDER',  xp: 12600, bonus: 880 },
    { name: 'WARLORD',         xp: 16500, bonus: 1050 },
    { name: 'NOVA ADMIRAL',    xp: 21500, bonus: 1250 },
    { name: 'VOID SENTINEL',   xp: 27500, bonus: 1500 },
    { name: 'STAR MARSHAL',    xp: 35000, bonus: 1850 },
    { name: 'OMEGA VANGUARD',  xp: 44000, bonus: 2300 },
    { name: 'NOVA LEGEND',     xp: 56000, bonus: 3200 }
  ];

  const MODES = [
    { id: 'ODYSSEY',  name: 'GALACTIC ODYSSEY', sub: '6 Galaxies • 11 Bosses', desc: 'Full Space Roguelike: conquer 6 Galaxies, 10 Warlords & shatter the colossal ASTRAL ECLIPSE Final Boss!' },
    { id: 'ENDLESS',  name: 'ENDLESS SWARM',    sub: 'Infinite Threat',        desc: 'Non-stop escalating swarms, rising Threat Level & rotating Bosses with adaptive kill-speed HP scaling!' },
    { id: 'BOSSRUSH', name: 'BOSS RUSH',        sub: '11-Boss Gauntlet',       desc: 'Fight all 11 Multi-Phase Bosses back-to-back up to ASTRAL ECLIPSE with 2 Epic Drafts before each battle!' }
  ];

  const POWER_DROPS = {
    DUAL:   { code: '2X', name: 'DUAL FIGHTER',    color: '#38e8ff', glow: 'glowCyan',    dur: 0 },
    SPREAD: { code: 'W',  name: '5-WAY SPREAD',    color: '#ff9922', glow: 'glowAmber',   dur: 10 },
    LASER:  { code: 'L',  name: 'HYPER LASER',     color: '#ff44ee', glow: 'glowMagenta', dur: 8.5 },
    HOMING: { code: 'H',  name: 'HOMING SWARM',    color: '#44ff66', glow: 'glowLime',    dur: 10 },
    SHIELD: { code: 'S',  name: 'PLASMA SHIELD',   color: '#33bbff', glow: 'glowCyan',    dur: 14 },
    RAPID:  { code: 'R',  name: 'RAPID OVERCLOCK', color: '#ffe44d', glow: 'glowAmber',   dur: 9 },
    TIME:   { code: 'T',  name: 'TIME WARP',       color: '#a855ff', glow: 'glowViolet',  dur: 7 },
    DRONES: { code: 'D',  name: 'ORBITAL DRONES',  color: '#00ffd5', glow: 'glowCyan',    dur: 13 },
    NOVA:   { code: 'B',  name: '+1 NOVA BOMB',    color: '#ff3355', glow: 'glowRed',     dur: 0 }
  };

  function cloneArr(a) { return Array.isArray(a) ? a.map(x => (x && typeof x === 'object' ? { ...x } : x)) : []; }

  const cfg = {
    GALAXIES:       cloneArr(D.galaxies),
    BOSSES:         cloneArr(D.bosses),
    BOSS_RELICS:    cloneArr(D.boss_relics),
    ASCENSIONS:     D.ascensions && D.ascensions.length ? D.ascensions : [{ lv: 0, name: 'STANDARD', starBonus: 0, hpMult: 1, spdMult: 1, eliteAdd: 0, desc: 'Standard balance.' }],
    CLASSES:        cloneArr(D.classes),
    VEHICLES:       cloneArr(D.vehicles),
    ROVERS:         cloneArr(D.rovers),
    TREASURES:      cloneArr(D.treasures),
    STORY_MISSIONS: cloneArr(D.story_missions),
    CAMPAIGN_ECHOES: D.campaign_echoes || { title: 'ECHOES OF THE PAST', acts: [], squad: [], villains: [], levels: [] },
    WEAPONS:        cloneArr(D.weapons),
    POWERUPS:       cloneArr(D.powerups),
    RELICS:         cloneArr(D.relics),
    SYNERGIES:      cloneArr(D.synergies),
    SUBTERRA:       D.subterra || { rigs: [], powerups: [], bosses: [] },
    DRIFT:          D.drift || { cars: [], powerups: [], bosses: [] },
    CROSSING:       D.crossing || { kits: [], powerups: [], bosses: [] },
    CONDITIONS:     D.conditions || {},
    LABYRINTH:      D.labyrinth || { powerups: [], bosses: [] },
    SKILL_TREE:     D.skilltree || { orbital: { nodes: [], edges: [], branches: [] }, rover: { nodes: [], edges: [], branches: [] }, labyrinth: { nodes: [], edges: [], branches: [] } },
    COSMETICS:      D.cosmetics ? JSON.parse(JSON.stringify(D.cosmetics)) : { skins: [], lasers: [], trails: [], explosions: [] },
    DIFFICULTIES:   D.difficulties ? { ...D.difficulties } : {},
    MUTATORS:       cloneArr(D.mutators),
    MISSIONS:       cloneArr(D.missions),
    LOADED_MODS:    [],
    RANKS, MODES, POWER_DROPS,
    getDailyMutator() {
      const list = cfg.MUTATORS.length ? cfg.MUTATORS : [{ id: 'hyper_swarm', name: 'HYPER SWARM', desc: '2x Reinforcements for 2x Starlight!' }];
      return list[Math.floor(Date.now() / 86400000) % list.length];
    }
  };

  // Upsert helper: updates matching ID or appends brand-new modded entries cleanly!
  function mergeArray(target, incoming) {
    if (!Array.isArray(incoming)) return;
    for (const item of incoming) {
      if (!item || !item.id) continue;
      const idx = target.findIndex(x => x.id === item.id);
      if (idx >= 0) target[idx] = { ...target[idx], ...item };
      else target.push(item);
    }
  }

  // Packs switched off in the in-game Mod Manager. Config loads before storage, so peek at the raw save.
  const disabledMods = (() => {
    try {
      let raw = null;
      if (window.__NATIVE_SAVE_B64__) raw = new TextDecoder().decode(Uint8Array.from(atob(window.__NATIVE_SAVE_B64__), c => c.charCodeAt(0)));
      else raw = localStorage.getItem('nova_vanguard_v9_save');
      const l = raw && JSON.parse(raw).settings.disabledMods; return Array.isArray(l) ? l : [];
    } catch (_) { return []; }
  })();

  // Apply all enabled additive Mod Packs from assets/custom/mods/*/mod.json!
  const rawMods = Array.isArray(window.__CUSTOM_MODS__) ? window.__CUSTOM_MODS__ : [];
  const tableMap = {
    galaxies: 'GALAXIES', bosses: 'BOSSES', boss_relics: 'BOSS_RELICS',
    classes: 'CLASSES', vehicles: 'VEHICLES', rovers: 'ROVERS',
    treasures: 'TREASURES', story_missions: 'STORY_MISSIONS', weapons: 'WEAPONS',
    powerups: 'POWERUPS', relics: 'RELICS', synergies: 'SYNERGIES',
    mutators: 'MUTATORS', missions: 'MISSIONS'
  };

  for (const mod of rawMods) {
    if (!mod) continue;
    const isEnabled = mod.enabled !== false && !disabledMods.includes(mod.id);
    cfg.LOADED_MODS.push({ id: mod.id || 'mod', name: mod.name || mod.id || 'Custom Mod', version: mod.version || '1.0', author: mod.author || 'Community', enabled: isEnabled, lockedOff: mod.enabled === false, desc: mod.description || '' });
    if (!isEnabled) continue;

    const add = mod.add || {};
    for (const [key, cfgProp] of Object.entries(tableMap)) {
      if (Array.isArray(add[key])) mergeArray(cfg[cfgProp], add[key]);
    }
    if (add.cosmetics) {
      for (const cat of ['skins', 'lasers', 'trails', 'explosions']) {
        if (Array.isArray(add.cosmetics[cat])) mergeArray(cfg.COSMETICS[cat], add.cosmetics[cat]);
      }
    }
    if (add.labyrinth_powerups && cfg.LABYRINTH && Array.isArray(cfg.LABYRINTH.powerups)) {
      mergeArray(cfg.LABYRINTH.powerups, add.labyrinth_powerups);
    }
    for (const [key, node] of [['subterra', cfg.SUBTERRA], ['drift', cfg.DRIFT], ['crossing', cfg.CROSSING]]) {
      const extra = add[key]; if (!extra) continue;
      for (const list of Object.keys(extra)) if (Array.isArray(node[list])) mergeArray(node[list], extra[list]);
    }
    if (mod._pluginJs && typeof mod._pluginJs === 'string') {
      setTimeout(() => {
        try { new Function('NV_CONFIG', mod._pluginJs)(cfg); }
        catch (err) { console.error('[Mod Plugin Error]', mod.id, err); }
      }, 60);
    }
  }

  return cfg;
})();
