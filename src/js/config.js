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
    { name: 'GALACTIC LEGEND', xp: 56000, bonus: 3200 }
  ];

  const MODES = [
    { id: 'ODYSSEY',  name: 'ODYSSEY',       sub: '6 Galaxies • 10 Bosses', desc: 'Full Roguelike Campaign: travel all 6 Galaxies, pick paths (Shrines, Merchants, Elites) & defeat 10 unique Bosses!' },
    { id: 'ENDLESS',  name: 'ENDLESS SWARM', sub: 'Continuous Threat',      desc: 'Pure Risk-of-Rain survival: reinforcements pour in non-stop, Threat Level scales infinitely, Boss every 75s!' },
    { id: 'BOSSRUSH', name: 'BOSS RUSH',     sub: '10 Boss Gauntlet',       desc: 'Back-to-back gauntlet against all 10 unique Multi-Phase Bosses with 2 drafts before each fight!' }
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

  function getDailyMutator() {
    const list = D.mutators || [{ id: 'hyper_swarm', name: 'HYPER SWARM', desc: '2x Reinforcements for 2x Starlight!' }];
    const daySeed = Math.floor(Date.now() / 86400000);
    return list[daySeed % list.length];
  }

  return {
    GALAXIES:     D.galaxies     || [],
    BOSSES:       D.bosses       || [],
    CLASSES:      D.classes      || [],
    VEHICLES:     D.vehicles     || [],
    WEAPONS:      D.weapons      || [],
    POWERUPS:     D.powerups     || [],
    RELICS:       D.relics       || [],
    SYNERGIES:    D.synergies    || [],
    SKILL_TREE:   D.skilltree    || { branches: [] },
    COSMETICS:    D.cosmetics    || { skins: [], lasers: [], trails: [], explosions: [] },
    DIFFICULTIES: D.difficulties || {},
    MUTATORS:     D.mutators     || [],
    MISSIONS:     D.missions     || [],
    RANKS, MODES, POWER_DROPS, getDailyMutator
  };
})();
