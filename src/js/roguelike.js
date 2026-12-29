window.NV_ROGUELIKE = (() => {
  const CFG = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;

  function createRunBuild(clsObj, vehObj, skillBonuses) {
    const startWep = (clsObj && clsObj.startWeapon) ? clsObj.startWeapon : 'pulse';
    const extraReroll = (clsObj && clsObj.id === 'architect') ? 1 : 0;
    return {
      cls: clsObj, veh: vehObj,
      weapons: { [startWep]: 1 },
      perks: {}, relics: {}, bossRelics: [],
      synergies: new Set(), banished: new Set(),
      rerolls: 2 + extraReroll + (skillBonuses.rerolls || 0),
      banishes: 2 + (skillBonuses.banishes || 0),
      extraCard: (skillBonuses.extraCard || 0),
      killsForSiphon: 0, killsForBerserk: 0, killsForBio: 0, killsForGiantGhost: 0, killsForSwarm: 0,
      revivesLeft: (skillBonuses.revive || 0),
      starSurgeTimer: 0, astroMeteorCd: 4.5, reaperWaveCd: 1.7,
      shdRegenTimer: 0, autoTurretTimer: 0, voltAuraTimer: 0,
      kineticCharge: 0, siegeCharge: 0, comboLaserMark: 0
    };
  }

  function hasItem(build, id) {
    return (build.weapons[id] || 0) > 0 || (build.relics[id] || 0) > 0 || (build.perks[id] || 0) > 0;
  }

  function getReadySynergies(build) {
    const ready = [];
    for (const syn of CFG.SYNERGIES) {
      if (build.synergies.has(syn.id)) continue;
      if (syn.req.every(r => hasItem(build, r))) ready.push(syn);
    }
    return ready;
  }

  function getSynergyHintFor(build, itemId) {
    for (const syn of CFG.SYNERGIES) {
      if (build.synergies.has(syn.id) || !syn.req.includes(itemId)) continue;
      const other = syn.req.find(r => r !== itemId);
      if (other && hasItem(build, other)) return `⚡ PAIRS FOR ${syn.name}!`;
    }
    return '';
  }

  function generateDraftChoices(build, isBossOrElite = false) {
    const count = Math.min(4, 3 + (build.extraCard || 0));
    const choices = [], used = new Set();
    const skillB = STORE.getSkillTreeBonuses();
    const synW = 2.6 + (skillB.synWeight || 0);

    const readySyns = getReadySynergies(build);
    if (readySyns.length > 0) {
      const syn = readySyns[(Math.random() * readySyns.length) | 0];
      choices.push({
        kind: 'synergy', id: syn.id, name: syn.name, icon: '⚡',
        rarity: 'SYNERGY', badge: 'SYNERGY EVOLUTION', color: syn.color,
        desc: syn.desc, synHint: `EVOLVES: ${syn.req.join(' + ').toUpperCase()}`
      });
      used.add('syn_' + syn.id);
    }

    const pool = [];
    const ownedWeps = Object.keys(build.weapons).length;

    for (const w of CFG.WEAPONS) {
      if (build.banished.has(w.id)) continue;
      const lv = build.weapons[w.id] || 0;
      if (lv >= 5 || (lv === 0 && ownedWeps >= 6)) continue;
      const hint = lv === 0 ? getSynergyHintFor(build, w.id) : '';
      pool.push({
        weight: (hint ? synW : 1.15) * (lv > 0 ? 1.45 : 1.0),
        card: {
          kind: 'weapon', id: w.id, name: lv === 0 ? w.name : `${w.name} LV.${lv + 1}`,
          icon: w.icon, rarity: lv >= 3 ? 'EPIC' : (lv >= 1 || hint ? 'RARE' : 'COMMON'),
          badge: lv === 0 ? 'WEAPON' : `LV.${lv} → ${lv + 1}`,
          color: w.color, desc: w.desc, synHint: hint
        }
      });
    }

    for (const p of CFG.POWERUPS) {
      if (p.category === 'WEAPON' || build.banished.has(p.id)) continue;
      const st = build.perks[p.id] || 0;
      if (st >= 3 || (p.category === 'CURSED' && st >= 1)) continue;
      const hint = st === 0 ? getSynergyHintFor(build, p.id) : '';
      pool.push({
        weight: (hint ? synW : (p.rarity === 'EPIC' ? 0.65 : (p.rarity === 'RARE' ? 0.9 : 1.05))) * (isBossOrElite && p.rarity === 'EPIC' ? 1.65 : 1),
        card: { kind: 'perk', id: p.id, name: st === 0 ? p.name : `${p.name} +${st + 1}`, icon: p.icon, rarity: p.rarity, badge: p.category, color: p.color, desc: p.desc, synHint: hint }
      });
    }

    for (const r of CFG.RELICS) {
      if (build.banished.has(r.id)) continue;
      const st = build.relics[r.id] || 0;
      if (st >= 2) continue;
      const hint = st === 0 ? getSynergyHintFor(build, r.id) : '';
      pool.push({
        weight: (hint ? synW : 0.72) * (isBossOrElite ? 1.6 : 1.0),
        card: { kind: 'relic', id: r.id, name: st === 0 ? r.name : `${r.name} +${st + 1}`, icon: '◆', rarity: r.rarity, badge: `${r.rarity} RELIC`, color: r.color, desc: r.desc, synHint: hint }
      });
    }

    // Previously unlocked Boss-Exclusive Relics have a rare chance to appear in Boss/Elite drafts!
    if (isBossOrElite) {
      const unlockedBR = STORE.get().unlockedBossRelics || [];
      for (const brId of unlockedBR) {
        if (build.bossRelics.includes(brId)) continue;
        const br = CFG.BOSS_RELICS.find(x => x.id === brId);
        if (br) {
          pool.push({
            weight: 0.75,
            card: { kind: 'boss_relic', id: br.id, name: br.name, icon: '🏆', rarity: 'SYNERGY', badge: 'BOSS RELIC', color: br.color, desc: br.desc, synHint: 'BOSS-EXCLUSIVE TROPHY' }
          });
        }
      }
    }

    while (choices.length < count && pool.length > 0) {
      let total = 0; for (let i = 0; i < pool.length; i++) total += pool[i].weight;
      let roll = Math.random() * total, pick = 0;
      for (let i = 0; i < pool.length; i++) { roll -= pool[i].weight; if (roll <= 0) { pick = i; break; } }
      const c = pool.splice(pick, 1)[0].card;
      if (!used.has(c.kind + '_' + c.id)) { used.add(c.kind + '_' + c.id); choices.push(c); }
    }
    return choices;
  }

  function applyInstantFx(fx, build, player) {
    if (!fx) return;
    if (fx.addShield) { player.shieldHp = Math.min(6, player.shieldHp + fx.addShield); player.shieldTimer = Math.max(player.shieldTimer, 22); }
    if (fx.maxHp) { player.maxLives = Math.max(1, Math.min(10, player.maxLives + fx.maxHp)); if (fx.maxHp > 0) player.lives = Math.min(player.maxLives, player.lives + fx.maxHp); else player.lives = Math.min(player.lives, player.maxLives); }
    if (fx.heal) player.lives = Math.min(player.maxLives, player.lives + fx.heal);
    if (fx.addNova) player.bombs = Math.min(4, player.bombs + fx.addNova);
    if (fx.rerolls) build.rerolls += fx.rerolls;
    if (fx.banishes) build.banishes += fx.banishes;
    if (fx.dualNow) player.dual = true;
    if (fx.revive) build.revivesLeft += fx.revive;
  }

  function applyChoice(build, card, player) {
    if (card.kind === 'weapon') {
      build.weapons[card.id] = (build.weapons[card.id] || 0) + 1;
      STORE.discover('powerups', card.id);
    } else if (card.kind === 'perk') {
      build.perks[card.id] = (build.perks[card.id] || 0) + 1;
      STORE.discover('powerups', card.id);
      const def = CFG.POWERUPS.find(p => p.id === card.id);
      if (def) applyInstantFx(def.fx, build, player);
    } else if (card.kind === 'relic') {
      build.relics[card.id] = (build.relics[card.id] || 0) + 1;
      STORE.discover('relics', card.id);
      const def = CFG.RELICS.find(r => r.id === card.id);
      if (def) applyInstantFx(def.fx, build, player);
    } else if (card.kind === 'boss_relic') {
      if (!build.bossRelics.includes(card.id)) build.bossRelics.push(card.id);
      const def = CFG.BOSS_RELICS.find(r => r.id === card.id);
      if (def) applyInstantFx(def.fx, build, player);
    } else if (card.kind === 'synergy') {
      build.synergies.add(card.id);
      STORE.discover('synergies', card.id);
      const d = STORE.get(); d.stats.synergiesBuilt = (d.stats.synergiesBuilt || 0) + 1; STORE.save();
    }
  }

  // REBALANCED STAT AGGREGATOR: Smooth log-curve diminishing returns so late-game stays intense!
  function computeStats(build, combo, player, dailyMut) {
    const cls = build.cls, veh = build.veh;
    const skillB = STORE.getSkillTreeBonuses();
    const mastery = STORE.getClassMastery(cls.id);
    const fxSum = {};

    function addFx(fx, mult = 1) {
      if (!fx) return;
      for (const [k, v] of Object.entries(fx)) if (typeof v === 'number') fxSum[k] = (fxSum[k] || 0) + v * mult;
    }
    addFx(skillB, 1);
    for (const [pid, st] of Object.entries(build.perks)) { const def = CFG.POWERUPS.find(p => p.id === pid); if (def) addFx(def.fx, st); }
    for (const [rid, st] of Object.entries(build.relics)) { const def = CFG.RELICS.find(r => r.id === rid); if (def) addFx(def.fx, st); }
    for (const brId of build.bossRelics) { const def = CFG.BOSS_RELICS.find(r => r.id === brId); if (def) addFx(def.fx, 1); }

    let rawDmg = 1.0 + (fxSum.dmg || 0) + mastery.bonusPct * 0.008;
    if (cls.id === 'vanguard') rawDmg += 0.15;
    if (cls.id === 'berserker') rawDmg += Math.min(0.75, combo * 0.02);
    if (veh.bonusWeapon === 'glass_boost') rawDmg += 0.35;
    if (veh.bonusWeapon === 'heavy_pierce') rawDmg += 0.30;
    if (fxSum.richDmg) rawDmg += Math.min(0.65, (STORE.get().credits / 120) * 0.01);
    if (fxSum.adrenaline && player.lives <= 1) rawDmg += 0.70;
    if (fxSum.siege) rawDmg += build.siegeCharge * 0.45;
    if (dailyMut === 'glass_odyssey') rawDmg *= 1.9;
    // Tighter log-diminishing curve above 1.9x so stacking 40 powerups never breaks the challenge!
    const dmgMult = rawDmg <= 1.9 ? rawDmg : (1.9 + Math.log(1 + (rawDmg - 1.9)) * 1.15);

    let rawRof = 1.0 + (fxSum.rof || 0) + (veh.id === 'interceptor' ? 0.10 : 0);
    if (build.starSurgeTimer > 0) rawRof += 0.35;
    if (fxSum.kinetic) rawRof += build.kineticCharge * 0.32;
    const rofMult = Math.max(0.55, rawRof <= 1.8 ? rawRof : Math.min(2.55, 1.8 + Math.log(1 + (rawRof - 1.8)) * 0.65));

    let rawCrit = (cls.id === 'chrono' ? 0.22 : 0.06) + (veh.id === 'dart' ? 0.22 : 0) + (fxSum.crit || 0) + (fxSum.comboFlow ? Math.min(0.35, combo * 0.015) : 0);
    const critChance = rawCrit <= 0.70 ? rawCrit : (0.70 + (rawCrit - 0.70) * 0.45);
    const critMult = 1.9 + (cls.id === 'chrono' ? 0.2 : 0) + Math.min(1.6, fxSum.critDmg || 0);

    // Power Score drives Director AI enemy scaling so strong builds face fiercer fleets!
    const powerScore = Object.values(build.weapons).reduce((a, b) => a + b, 0)
      + Object.values(build.perks).reduce((a, b) => a + b, 0)
      + Object.values(build.relics).reduce((a, b) => a + b, 0) * 1.5
      + build.bossRelics.length * 2.5
      + build.synergies.size * 3.0;

    const permDrones = Math.min(6, (cls.id === 'technomancer' ? 1 : 0) + (veh.bonusWeapon === 'escort_drones' ? 2 : 0) + (fxSum.drones || 0));
    const speedMult = Math.max(0.60, veh.speed * (cls.id === 'voltrunner' ? 1.20 : (cls.id === 'bladedancer' ? 1.15 : (cls.id === 'behemoth' ? 0.80 : 1.0))) * (1 + (fxSum.speed || 0)) * (fxSum.adrenaline && player.lives <= 1 ? 1.30 : 1));
    const shipScale = (veh.scale || 1.0) * (cls.id === 'behemoth' ? 1.32 : 1.0);
    const hitbox = Math.max(5, Math.round((veh.hitbox || 12) * (cls.id === 'behemoth' ? 1.28 : 1.0) + (fxSum.hitbox || 0)));

    return {
      fx: fxSum, dmgMult, rofMult, critChance, critMult, powerScore, permDrones, speedMult, shipScale, hitbox,
      echoChance: Math.min(0.60, fxSum.echo || 0),
      extraProj: Math.min(3, fxSum.extraProj || 0),
      pierceBonus: Math.min(5, (fxSum.pierce || 0) + (veh.bonusWeapon === 'heavy_pierce' ? 2 : 0)),
      chainJumps: Math.min(7, fxSum.chainJump || 0),
      areaMult: Math.min(2.0, 1 + (fxSum.area || 0) + (cls.id === 'astromancer' ? 0.25 : 0)),
      dotMult: 1 + (fxSum.dot || 0) + (cls.id === 'alchemist' ? 0.30 : 0),
      creditMult: 1 + (fxSum.credit || 0) + (cls.id === 'architect' ? 0.25 : 0),
      bossDmgMult: 1 + (fxSum.bossDmg || 0) + (cls.id === 'assassin' ? 0.85 : 0) + (build.synergies.has('eclipse_breaker') ? 0.85 : 0),
      eliteDmgMult: 1 + (fxSum.eliteDmg || 0) + (cls.id === 'assassin' ? 0.85 : 0),
      bladeDmgMult: 1 + (fxSum.bladeDmg || 0) + (cls.id === 'bladedancer' ? 0.35 : 0),
      minionDmgMult: 1 + (fxSum.minionDmg || 0) + (cls.id === 'technomancer' ? 0.45 : 0),
      executePct: Math.max(cls.id === 'assassin' ? 0.16 : 0, Math.min(0.28, fxSum.executePct || 0)),
      skillCdr: Math.min(0.55, fxSum.skillCdr || 0),
      invulnMult: 1 + (fxSum.invuln || 0),
      burnChance: Math.min(1, (cls.id === 'pyromancer' ? 1 : 0) + (fxSum.burnChance || 0)),
      chillChance: Math.min(1, fxSum.chillChance || 0),
      acidChance: Math.min(1, fxSum.acidChance || 0),
      chainChance: Math.min(0.75, (cls.id === 'chainwarden' ? 0.55 : 0) + (fxSum.chainChance || 0)),
      killGhost: Math.min(0.80, (cls.id === 'necromancer' ? 0.38 : 0) + (fxSum.killGhost || 0)),
      maxGhosts: 6 + (fxSum.ghostCap || 0),
      shopDisc: Math.min(0.5, fxSum.shopDisc || 0)
    };
  }

  function generateRouteNodes(stage) {
    const nodes = [
      { id: 'standard', icon: '⚔', color: '#38e8ff', name: 'COMBAT SECTOR', sub: 'Escalating Fleet + 1 Draft', desc: 'Battle native galaxy monsters & reinforcements.' },
      { id: 'elite',    icon: '💀', color: '#ff1a3c', name: 'ELITE AMBUSH',  sub: 'HIGH RISK • 2x RELIC DRAFT + 2x ✦', desc: 'Heavy wave packed with Armored, Shielded & Splitting Elites!' }
    ];
    const specials = [
      { id: 'merchant', icon: '🛒', color: '#00ffdd', name: 'BLACK MARKET', sub: 'Spend Starlight ✦ on Relics & Heals', desc: 'Peaceful trade dock: buy rare Relics, Weapons, HP repairs & Nova Bombs!' },
      { id: 'shrine',   icon: '⛩', color: '#a855ff', name: 'VOID SHRINE',  sub: 'Mystery Risk/Reward Altar', desc: 'Commune with an ancient dungeon shrine for cursed power or blessings.' },
      { id: 'bonus',    icon: '✦',  color: '#ffe44d', name: 'PRISM BONUS',  sub: 'No Enemy Fire • 40 Targets', desc: 'High-speed arcade target gallery! Perfect 40/40 grants +180✦ & Shields.' }
    ];
    nodes.push(specials[stage % specials.length]);
    return nodes;
  }

  function generateMerchantStock(build, shopDisc) {
    const items = [], disc = 1 - (shopDisc || 0);
    items.push({ id: 'heal_hp',  kind: 'service', name: 'Hull Repair (+1 HP)',    color: '#44ff66', cost: Math.round(95 * disc),  desc: 'Restores +1 lost Ship Life immediately.' });
    items.push({ id: 'buy_shd',  kind: 'service', name: 'Shield Overcharge (+2)', color: '#38e8ff', cost: Math.round(80 * disc),  desc: 'Grants +2 Plasma Shield charges immediately.' });
    items.push({ id: 'buy_nova', kind: 'service', name: 'Nova Warhead (+1)',      color: '#ff1a3c', cost: Math.round(90 * disc),  desc: 'Adds +1 screen-clearing Nova Bomb.' });
    const relPool = CFG.RELICS.filter(r => (build.relics[r.id] || 0) < 2);
    for (let k = 0; k < 2 && relPool.length > 0; k++) {
      const r = relPool.splice((Math.random() * relPool.length) | 0, 1)[0];
      const base = r.rarity === 'EPIC' ? 220 : (r.rarity === 'RARE' ? 155 : 110);
      items.push({ id: r.id, kind: 'relic', name: r.name, color: r.color, cost: Math.round(base * disc), desc: r.desc, badge: r.rarity + ' RELIC' });
    }
    const wPool = CFG.WEAPONS.filter(w => (build.weapons[w.id] || 0) < 5);
    if (wPool.length > 0) {
      const w = wPool[(Math.random() * wPool.length) | 0];
      items.push({ id: w.id, kind: 'weapon', name: w.name + ((build.weapons[w.id] || 0) > 0 ? ' +1 LV' : ''), color: w.color, cost: Math.round(140 * disc), desc: w.desc, badge: 'WEAPON' });
    }
    return items;
  }

  function getBuildPills(build) {
    const pills = [];
    for (const brId of build.bossRelics) { const b = CFG.BOSS_RELICS.find(x => x.id === brId); if (b) pills.push({ text: `🏆 ${b.name}`, isSyn: true }); }
    for (const sId of build.synergies) { const s = CFG.SYNERGIES.find(x => x.id === sId); if (s) pills.push({ text: `⚡ ${s.name}`, isSyn: true }); }
    for (const [wid, lv] of Object.entries(build.weapons)) { const w = CFG.WEAPONS.find(x => x.id === wid); if (w) pills.push({ text: `${w.icon} ${w.name.split(' ')[0]} Lv${lv}`, isSyn: false }); }
    for (const [rid, st] of Object.entries(build.relics)) { const r = CFG.RELICS.find(x => x.id === rid); if (r) pills.push({ text: `◆ ${r.name.split(' ')[0]}${st > 1 ? 'x' + st : ''}`, isSyn: false }); }
    return pills;
  }

  return { createRunBuild, generateDraftChoices, applyChoice, computeStats, generateRouteNodes, generateMerchantStock, getBuildPills, getReadySynergies };
})();
