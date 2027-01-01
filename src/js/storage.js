window.NV_STORAGE = (() => {
  const LS_KEY = 'nova_vanguard_v9_save';
  const isHttpBridge = () => window.__BRIDGE__ === 'http';

  const BOUNTY_TEMPLATES = [
    { kind: 'kills',    title: 'Purge Monsters',     base: 50,  reward: 150, stat: 'totalKills' },
    { kind: 'elites',   title: 'Hunt Elites',        base: 10,  reward: 220, stat: 'elitesKilled' },
    { kind: 'bosses',   title: 'Slay Bosses',        base: 2,   reward: 300, stat: 'totalBossKills' },
    { kind: 'treasure', title: 'Loot Rover Vaults',  base: 4,   reward: 250, stat: 'treasuresCollected' },
    { kind: 'rover',    title: 'Rover Expeditions',  base: 2,   reward: 280, stat: 'roverClears' },
    { kind: 'ghosts',   title: 'Eat Scared Ghosts',  base: 8,   reward: 220, stat: 'ghostsEaten' },
    { kind: 'gems',     title: 'Unearth Gems',       base: 20,  reward: 200, stat: 'gemsDug' },
    { kind: 'wrecks',   title: 'Wreck Vehicles',     base: 15,  reward: 200, stat: 'carsWrecked' },
    { kind: 'people',   title: 'Bring People Home',  base: 6,   reward: 240, stat: 'peopleSaved' },
    { kind: 'synergy',  title: 'Forge Synergies',    base: 1,   reward: 260, stat: 'synergiesBuilt' },
    { kind: 'credits',  title: 'Harvest Starlight',  base: 450, reward: 175, stat: 'lifetimeCredits' }
  ];

  function defaultSave() {
    return {
      version: 9,
      credits: 250,
      lifetimeCredits: 250,
      xp: 0,
      highScore: 0,
      maxStage: 1,
      mode: 'ODYSSEY',
      startGalaxy: 'acid',
      roverGalaxy: 'acid',
      difficulty: 'VETERAN',
      ascension: 0,
      maxAscension: 0,
      dailyMutator: false,
      pureMode: false,
      ownedClasses: ['vanguard'],
      equippedClass: 'vanguard',
      classMastery: {},
      ownedVehicles: ['interceptor'],
      equippedVehicle: 'interceptor',
      ownedRovers: ['pathfinder'],
      equippedRover: 'pathfinder',
      ownedRigs: ['mole'], equippedRig: 'mole',
      ownedCars: ['comet'], equippedCar: 'comet',
      ownedKits: ['courier'], equippedKit: 'courier',
      gemVault: {},
      ownedTreasures: [],
      completedStory: [],
      campaignEchoesDone: [], campGrades: {}, campDiff: 'standard', squadLink: 'soldier', bonds: {}, dailyDone: 0, seenActs: [],
      owned: { skins: ['default', 'mk1'], lasers: ['crimson'], trails: ['amber'], explosions: ['classic'] },
      equipped: { skins: 'default', lasers: 'crimson', trails: 'amber', explosions: 'classic' },
      skillNodes: { core_orb: 1, core_rov: 1, core_lab: 1, core_sub: 1, core_dri: 1, core_cro: 1 },
      unlockedBossRelics: [],
      seenCutscenes: [],
      discovered: { powerups: [], relics: [], synergies: [], bosses: [] },
      bounties: [],
      stats: {
        maxStageCleared: 0, stagesClearedTotal: 0, totalKills: 0, elitesKilled: 0,
        bestCombo: 0, totalBossKills: 0, finalBossKills: 0, bossRelicsUnlocked: 0,
        roverClears: 0, treasuresCollected: 0, storyChaptersDone: 0, labyrinthClears: 0, ghostsEaten: 0, labBossesSlain: 0,
        subterraClears: 0, gemsDug: 0, driftClears: 0, carsWrecked: 0, crossingClears: 0, peopleSaved: 0,
        aceBossClears: 0, lifetimeCredits: 250, ownedCosmetics: 0, synergiesBuilt: 0, bountiesDone: 0
      },
      claimedMissions: [],
      settings: {
        masterVol: 1.0, bgmVol: 0.45, sfxVol: 0.85,
        sfxMuted: false, bgmMuted: false,
        gfxMode: 0, shakeMult: 1.0, crtOn: true, showFps: false, showPopups: true,
        skipSeenCutscenes: false, keyBinds: {}, roverSplitJump: false, gamepadOn: true, disabledMods: []
      }
    };
  }

  function mergeDeep(base, incoming) {
    if (!incoming || typeof incoming !== 'object') return base;
    for (const k of Object.keys(base)) {
      if (incoming[k] === undefined) continue;
      if (Array.isArray(base[k])) base[k] = Array.isArray(incoming[k]) ? incoming[k] : base[k];
      else if (base[k] && typeof base[k] === 'object') base[k] = mergeDeep(base[k], incoming[k]);
      else base[k] = incoming[k];
    }
    // Keep keys the defaults don't list. skillNodes, classMastery, gemVault and keyBinds are open maps:
    // before v9.5 every purchased skill node and all class mastery was dropped here on each launch.
    for (const k of Object.keys(incoming)) if (!(k in base) && k !== '__proto__' && k !== 'constructor' && k !== 'prototype') base[k] = incoming[k];
    return base;
  }

  let data = defaultSave();

  function rollBounty(seed) {
    const taken = data.bounties.filter((_, i) => i !== seed).map(b => b.stat), open = BOUNTY_TEMPLATES.filter(t => !taken.includes(t.stat)); // never two contracts for the same thing
    const t = open[Math.floor(Math.random() * open.length)];
    const scale = 1 + Math.min(7, Math.floor((data.stats.bountiesDone || 0) / 3)) * 0.35;
    const goalDelta = Math.max(1, Math.round(t.base * scale));
    const reward = Math.round(t.reward * (1 + (scale - 1) * 0.75));
    return {
      uid: 'b_' + Date.now() + '_' + Math.floor(Math.random() * 9999) + '_' + seed,
      title: `${t.title} (${goalDelta})`,
      desc: `Progress +${goalDelta} toward ${t.title.toLowerCase()}.`,
      stat: t.stat, startVal: data.stats[t.stat] || 0, goalDelta, reward
    };
  }

  function ensureBounties() { while (data.bounties.length < 3) data.bounties.push(rollBounty(data.bounties.length)); }

  function load() {
    let raw = null;
    if (window.__NATIVE_SAVE_B64__) {
      try {
        const bin = atob(window.__NATIVE_SAVE_B64__);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        raw = new TextDecoder().decode(bytes);
      } catch (_) {}
    }
    if (!raw) { try { raw = localStorage.getItem(LS_KEY) || localStorage.getItem('nova_vanguard_v8_save') || localStorage.getItem('starforge_eclipse_v7_save') || localStorage.getItem('nova_vanguard_v6_save'); } catch (_) {} }
    if (raw) { try { data = mergeDeep(defaultSave(), JSON.parse(raw)); } catch (_) {} }
    if (!data.owned.skins.includes('default')) data.owned.skins.unshift('default');
    data.skillNodes.core_orb = 1; data.skillNodes.core_rov = 1; data.skillNodes.core_lab = 1; data.skillNodes.core_sub = 1; data.skillNodes.core_dri = 1; data.skillNodes.core_cro = 1;
    ensureBounties();
    recomputeDerived();
    return data;
  }

  function recomputeDerived() {
    data.stats.ownedCosmetics =
      Math.max(0, data.owned.skins.filter(x => x !== 'default' && x !== 'mk1').length) +
      Math.max(0, data.owned.lasers.length - 1) +
      Math.max(0, data.owned.trails.length - 1) +
      Math.max(0, data.owned.explosions.length - 1);
    data.stats.bossRelicsUnlocked = data.unlockedBossRelics.length;
    data.stats.storyChaptersDone = data.completedStory.length;
    // "First Sortie" promises any mode, but only Orbital has numbered stages
    if (!data.stats.maxStageCleared && ['roverClears', 'labyrinthClears', 'subterraClears', 'driftClears', 'crossingClears'].some(k => data.stats[k] > 0)) data.stats.maxStageCleared = 1;
    data.stats.lifetimeCredits = Math.max(data.stats.lifetimeCredits || 0, data.lifetimeCredits || 0);
  }

  function save() {
    recomputeDerived();
    const json = JSON.stringify(data, null, 2);
    try { localStorage.setItem(LS_KEY, json); } catch (_) {}
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeSave) {
      try { window.webkit.messageHandlers.nativeSave.postMessage(json); } catch (_) {}
    } else if (window.NovaAndroid) { try { window.NovaAndroid.save(json); } catch (_) {}
    } else if (isHttpBridge()) {
      try { fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json }).catch(() => {}); } catch (_) {}
    }
  }

  function resetAll() {
    data = defaultSave(); ensureBounties();
    try { localStorage.removeItem(LS_KEY); } catch (_) {}
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeAudio) {
      try { window.webkit.messageHandlers.nativeAudio.postMessage({ cmd: 'resetSave' }); } catch (_) {}
    } else if (isHttpBridge()) { try { fetch('/api/reset', { method: 'POST' }).catch(() => {}); } catch (_) {} }
    save();
  }

  // Portable save codes: move progress between macOS, Windows and Linux with copy & paste.
  function exportCode() {
    const bytes = new TextEncoder().encode(JSON.stringify(data)); let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'NV1:' + btoa(bin);
  }
  function parseCode(text) {
    const s = String(text || '').trim(); let obj;
    try {
      obj = JSON.parse(s.startsWith('NV1:') ? new TextDecoder().decode(Uint8Array.from(atob(s.slice(4).replace(/\s+/g, '')), c => c.charCodeAt(0))) : s);
    } catch (_) { return null; }
    if (!obj || typeof obj !== 'object' || !Number.isFinite(obj.credits) || !Number.isFinite(obj.xp) || typeof obj.stats !== 'object') return null;
    return obj;
  }
  function importCode(text) {
    const obj = parseCode(text); if (!obj) return false;
    try { localStorage.setItem('nova_vanguard_save_before_import', JSON.stringify(data)); } catch (_) {}
    const mods = data.settings.disabledMods;
    data = mergeDeep(defaultSave(), obj); data.settings.disabledMods = mods; // mod choices belong to this machine
    ensureBounties(); save(); return true;
  }

  function unlockEverythingDebug() {
    const C = window.NV_CONFIG;
    data.credits += 35000; data.lifetimeCredits += 35000; data.maxAscension = 10;
    data.ownedClasses = C.CLASSES.map(c => c.id);
    data.ownedVehicles = C.VEHICLES.map(v => v.id);
    data.ownedRovers = C.ROVERS.map(r => r.id);
    data.ownedRigs = C.SUBTERRA.rigs.map(r => r.id);
    data.ownedCars = C.DRIFT.cars.map(c => c.id);
    data.ownedKits = C.CROSSING.kits.map(k => k.id);
    data.unlockedBossRelics = C.BOSS_RELICS.map(b => b.id);
    data.ownedTreasures = C.TREASURES.map(t => t.id);
    for (const cat of ['skins', 'lasers', 'trails', 'explosions']) data.owned[cat] = C.COSMETICS[cat].map(i => i.id);
    save();
  }

  function getRankInfo(xpVal = data.xp) {
    const ranks = window.NV_CONFIG.RANKS; let idx = 0;
    for (let i = 0; i < ranks.length; i++) if (xpVal >= ranks[i].xp) idx = i;
    const cur = ranks[idx], next = ranks[idx + 1] || null;
    return { rankNum: idx + 1, name: cur.name, xp: xpVal, nextXp: next ? next.xp : cur.xp, pct: next ? Math.min(100, ((xpVal - cur.xp) / (next.xp - cur.xp)) * 100) : 100 };
  }
  function getClassMastery(classId) { const xp = data.classMastery[classId] || 0; const lv = Math.min(10, 1 + Math.floor(Math.sqrt(xp / 180))); return { lv, xp, bonusPct: (lv - 1) * 4 }; }
  function addClassXp(classId, amount) { data.classMastery[classId] = (data.classMastery[classId] || 0) + Math.max(0, Math.round(amount)); }
  function addCredits(amount) { if (amount <= 0) return; data.credits += amount; data.lifetimeCredits += amount; data.stats.lifetimeCredits = data.lifetimeCredits; }
  function addXp(amount) {
    const before = getRankInfo().rankNum; data.xp += Math.max(0, Math.round(amount)); const after = getRankInfo().rankNum;
    let rankUpBonus = 0;
    if (after > before) {
      for (let r = before; r < after; r++) rankUpBonus += window.NV_CONFIG.RANKS[r].bonus || 0;
      if (rankUpBonus > 0) { data.credits += rankUpBonus; data.lifetimeCredits += rankUpBonus; }
    }
    save(); return { leveledUp: after > before, newRank: getRankInfo(), bonusCredits: rankUpBonus };
  }
  function unlockBossRelic(brId) { if (!brId) return false; const n = !data.unlockedBossRelics.includes(brId); if (n) { data.unlockedBossRelics.push(brId); save(); } return n; }
  function completeStoryMission(mId) { if (!mId || data.completedStory.includes(mId)) return false; data.completedStory.push(mId); save(); return true; }
  function discover(cat, id) { if (!data.discovered[cat]) data.discovered[cat] = []; if (!data.discovered[cat].includes(id)) data.discovered[cat].push(id); }

  function claimBounty(uid) {
    const idx = data.bounties.findIndex(b => b.uid === uid); if (idx < 0) return 0;
    const b = data.bounties[idx]; if (((data.stats[b.stat] || 0) - b.startVal) < b.goalDelta) return 0;
    addCredits(b.reward); data.stats.bountiesDone = (data.stats.bountiesDone || 0) + 1;
    data.bounties[idx] = rollBounty(idx); save(); return b.reward;
  }

  function claimAllReady() {
    let totalReward = 0, claimedCount = 0;
    for (let i = 0; i < data.bounties.length; i++) {
      const b = data.bounties[i];
      if (((data.stats[b.stat] || 0) - b.startVal) >= b.goalDelta) {
        totalReward += b.reward; claimedCount++; addCredits(b.reward);
        data.stats.bountiesDone = (data.stats.bountiesDone || 0) + 1;
        data.bounties[i] = rollBounty(i);
      }
    }
    for (const m of window.NV_CONFIG.MISSIONS) {
      if (!data.claimedMissions.includes(m.id) && (data.stats[m.stat] || 0) >= m.goal) {
        data.claimedMissions.push(m.id); totalReward += m.reward; claimedCount++; addCredits(m.reward);
      }
    }
    if (claimedCount > 0) save();
    return { totalReward, claimedCount };
  }

  function getClaimableInfo() {
    let count = 0, reward = 0;
    for (const b of data.bounties) if (((data.stats[b.stat] || 0) - b.startVal) >= b.goalDelta) { count++; reward += b.reward; }
    for (const m of window.NV_CONFIG.MISSIONS) if (!data.claimedMissions.includes(m.id) && (data.stats[m.stat] || 0) >= m.goal) { count++; reward += m.reward; }
    return { count, reward };
  }

  // Aggregates bonuses from the selected mode's dedicated Skill Web ('orbital' | 'rover' | 'labyrinth' | 'subterra' | 'drift' | 'crossing') + cross-mode Treasures!
  function getSkillTreeBonuses(treeKey = 'orbital') {
    const out = {};
    if (data.pureMode) return out;
    const stObj = window.NV_CONFIG.SKILL_TREE || {};
    const tree = stObj[treeKey] || stObj.orbital;
    const nodes = (tree && tree.nodes) || [];
    for (const nd of nodes) {
      const rk = nd.id.startsWith('core_') ? 1 : (data.skillNodes[nd.id] || 0);
      if (rk <= 0 || !nd.fx) continue;
      for (const [k, v] of Object.entries(nd.fx)) out[k] = (out[k] || 0) + v * rk;
    }
    // Cross-mode Fortune/Cartography global Starlight bonus from other trees!
    for (const otherKey of Object.keys(stObj)) {
      if (otherKey === treeKey || !stObj[otherKey]) continue;
      for (const nd of (stObj[otherKey].nodes || [])) {
        const rk = data.skillNodes[nd.id] || 0;
        if (rk > 0 && nd.fx && nd.fx.credit && otherKey !== treeKey) {
          out.credit = (out.credit || 0) + nd.fx.credit * rk * 0.5;
        }
      }
    }
    // Permanent Ancient Treasures Museum Buffs apply across every mode!
    for (const trId of (data.ownedTreasures || [])) {
      const tr = (window.NV_CONFIG.TREASURES || []).find(x => x.id === trId);
      if (tr && tr.fx) for (const [k, v] of Object.entries(tr.fx)) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  load();
  return {
    get: () => data, save, resetAll, exportCode, parseCode, importCode, unlockEverythingDebug, getRankInfo, getClassMastery, addClassXp,
    addCredits, addXp, unlockBossRelic, completeStoryMission, discover, claimBounty, claimAllReady,
    getClaimableInfo, getClaimableCount: () => getClaimableInfo().count, getSkillTreeBonuses
  };
})();
