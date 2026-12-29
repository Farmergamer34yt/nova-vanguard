window.NV_ROVER = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;

  const W = 540, H = 720;
  const GROUND_Y = 590;
  const LEVEL_LEN = 4600;

  // Contra Weapon Definitions
  const ROVER_WEPS = {
    M: { code: 'M', name: 'RAPID MACHINE', color: '#ffe44d', cd: 0.10, spd: 640, dmg: 1.15 },
    S: { code: 'S', name: '5-WAY SPREAD',  color: '#ff5522', cd: 0.24, spd: 560, dmg: 1.05 },
    L: { code: 'L', name: 'HYPER LASER',   color: '#ff44ee', cd: 0.26, spd: 860, dmg: 2.35, pierce: 5 },
    F: { code: 'F', name: 'NAPALM FLAME',  color: '#ff7700', cd: 0.18, spd: 440, dmg: 1.45, splash: 42 },
    H: { code: 'H', name: 'HOMING PODS',   color: '#44ff66', cd: 0.28, spd: 420, dmg: 1.65, homing: true },
    T: { code: 'T', name: 'CHAIN TESLA',   color: '#38e8ff', cd: 0.22, spd: 600, dmg: 1.35, chain: 3 }
  };
  const WEP_KEYS = Object.keys(ROVER_WEPS);

  // Biome Palettes matching the 6 Galaxies
  const BIOMES = {
    acid:    { name: 'VERDANT BOG',     sky1: '#05150c', sky2: '#0d2b18', ground: '#1a4224', top: '#7dff2b', haz: '#4ce61e', hazName: 'ACID' },
    forge:   { name: 'MAGMA CALDERA',   sky1: '#180507', sky2: '#320e0b', ground: '#381c20', top: '#ff6622', haz: '#ff3300', hazName: 'LAVA' },
    cryo:    { name: 'CRYO TUNDRA',     sky1: '#040e1c', sky2: '#0c2440', ground: '#1d3c62', top: '#66f0ff', haz: '#2090ff', hazName: 'FROST' },
    cyber:   { name: 'NEON MEGACITY',   sky1: '#0c041a', sky2: '#1f0b38', ground: '#211540', top: '#ff00cc', haz: '#ff0088', hazName: 'PLASMA' },
    void:    { name: 'ABYSSAL TRENCH',  sky1: '#080314', sky2: '#190a32', ground: '#241442', top: '#a855ff', haz: '#7a2eff', hazName: 'VOID' },
    citadel: { name: 'SOLAR RUINS',     sky1: '#140e04', sky2: '#2c1f0a', ground: '#4a3818', top: '#ffd447', haz: '#ff9900', hazName: 'SOLAR' }
  };

  // Fixed Zero-Alloc Pools
  const MAX_PB = 120, MAX_EB = 120, MAX_PT = 120;
  const pbPool = Array.from({ length: MAX_PB }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, dmg: 1, col: '#fff', life: 0, pierce: 0, splash: 0, homing: false, chain: 0, kind: 'M' }));
  const ebPool = Array.from({ length: MAX_EB }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, r: 5 }));
  const ptPool = Array.from({ length: MAX_PT }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, col: '#fff', sz: 3, life: 0, maxLife: 0.4 }));
  let pbCur = 0, ebCur = 0, ptCur = 0;

  function spawnPB(x, y, vx, vy, dmg, col, opts) {
    for (let i = 0; i < MAX_PB; i++) {
      const idx = (pbCur + i) % MAX_PB, b = pbPool[idx];
      if (!b.active) {
        pbCur = (idx + 1) % MAX_PB;
        b.active = true; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.dmg = dmg; b.col = col;
        b.life = (opts && opts.life) || 1.4;
        b.pierce = (opts && opts.pierce) || 0;
        b.splash = (opts && opts.splash) || 0;
        b.homing = !!(opts && opts.homing);
        b.chain = (opts && opts.chain) || 0;
        b.kind = (opts && opts.kind) || 'M';
        return;
      }
    }
  }
  function spawnEB(x, y, vx, vy, r = 5.5) {
    for (let i = 0; i < MAX_EB; i++) {
      const idx = (ebCur + i) % MAX_EB, b = ebPool[idx];
      if (!b.active) { ebCur = (idx + 1) % MAX_EB; b.active = true; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.r = r; b.life = 3.2; return; }
    }
  }
  function spawnPt(x, y, cols, cnt, spd = 160) {
    for (let i = 0; i < cnt; i++) {
      const p = ptPool[ptCur]; ptCur = (ptCur + 1) % MAX_PT;
      const a = Math.random() * 6.283185, sp = (0.3 + Math.random() * 0.7) * spd;
      p.active = true; p.x = x; p.y = y; p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp - 35;
      p.col = cols[(Math.random() * cols.length) | 0]; p.sz = 2 + Math.random() * 3;
      p.maxLife = 0.22 + Math.random() * 0.28; p.life = p.maxLife;
    }
  }

  // Runtime State
  let active = false, paused = false, godMode = false, camX = 0, tGlobal = 0, shakeT = 0;
  let biome = BIOMES.acid, galaxyId = 'acid', zoneNum = 1, cachedSkyGrad = null, cachedSkyKey = '';
  let storyMission = null, onFinishCb = null;
  let mouseDown = false, mouseScreenX = W / 2, mouseScreenY = H / 2, useMouseAim = false;

  let roverDef = null, bonuses = {};
  const rov = {
    x: 100, y: GROUND_Y - 36, vx: 0, vy: 0, w: 46, h: 32,
    facing: 1, aimAng: 0, onGround: false, jumpsLeft: 2, maxJumps: 2,
    hp: 5, maxHp: 5, shields: 0, invuln: 0,
    wep: 'M', wepLv: 1, fireCd: 0, dashCd: 0, dashTimer: 0,
    artilleryCd: 0, bombs: 2, wheelRot: 0, aaCd: 0
  };

  let platforms = [];  // { x, y, w, h, oneWay }
  let hazards = [];    // { x, w }
  let foes = [];       // walkers, bunkers, drones, beasts
  let treasures = [];  // { x, y, kind:'chest'|'artifact', collected, val, trObj }
  let pods = [];       // Contra flying weapon pods!
  let pickups = [];    // Dropped weapon capsules & medkits
  let surfaceBoss = null;
  let bossGateX = LEVEL_LEN - 540;
  let bossTriggered = false, bossDefeated = false;
  let runScore = 0, runCredits = 0, runKills = 0, treasuresFound = 0, artifactsNew = [];
  let arcs = [], popups = [];

  function addPop(x, y, text, col = '#ffe44d') {
    if (popups.length > 24) popups.shift();
    popups.push({ x, y, text, col, life: 0.9 });
  }

  function earnStar(base) {
    const mult = 1 + (bonuses.credit || 0) + (bonuses.rovLoot || 0) + (roverDef && roverDef.id === 'drillrig' ? 0.6 : 0);
    const amt = Math.max(1, Math.round(base * mult));
    runCredits += amt;
    STORE.addCredits(amt);
    const csEl = document.getElementById('cs-val');
    if (csEl) csEl.textContent = STORE.get().credits.toLocaleString();
    return amt;
  }

  function generateLevel(galId, zone) {
    platforms = []; hazards = []; foes = []; treasures = []; pods = []; pickups = [];
    arcs = []; popups = [];
    for (let i = 0; i < MAX_PB; i++) pbPool[i].active = false;
    for (let i = 0; i < MAX_EB; i++) ebPool[i].active = false;
    for (let i = 0; i < MAX_PT; i++) ptPool[i].active = false;

    const gal = CFG.GALAXIES.find(g => g.id === galId) || CFG.GALAXIES[0];
    const hpScale = 1 + (zone - 1) * 0.35;

    // 1. Generate Contra Multi-Tiered Platforms, Bridges & Hazard Pits!
    for (let x = 360; x < bossGateX - 240; x += 260) {
      // Mid-level & High-level jump platforms
      const py1 = GROUND_Y - 115 - ((x * 13) % 45);
      platforms.push({ x, y: py1, w: 145, h: 16, oneWay: true });
      if ((x / 260) % 2 === 0) {
        const py2 = py1 - 115;
        platforms.push({ x: x + 40, y: py2, w: 130, h: 16, oneWay: true });
        // Treasure Chest perched on high platforms!
        treasures.push({ x: x + 95, y: py2 - 26, kind: 'chest', collected: false, val: 55 + zone * 15 });
      }
      // Acid/Lava hazard pit underneath some bridges!
      if ((x / 260) % 3 === 1) {
        hazards.push({ x: x + 15, w: 115 });
      }
    }

    // 2. Place 2–3 Glowing ANCIENT PLANETARY ARTIFACT Orbs (unlocks permanent Museum buffs!)
    const galTreasures = (CFG.TREASURES || []).filter(t => t.galaxy === galId);
    const allTreasures = CFG.TREASURES || [];
    const extraTr = (bonuses.rovExtraTr || 0);
    const artXs = [1050, 2250, 3450];
    if (extraTr > 0) artXs.push(1680);
    artXs.forEach((ax, idx) => {
      const trPool = galTreasures.length ? galTreasures : allTreasures;
      const trObj = trPool[idx % Math.max(1, trPool.length)] || null;
      treasures.push({ x: ax, y: GROUND_Y - 210, kind: 'artifact', collected: false, val: trObj ? trObj.value : 220, trObj });
    });

    // 2B. Secret Floating Retro Arcade Token (Teaser Collectible for Project Labyrinth!)
    treasures.push({ x: 1820, y: GROUND_Y - 265, kind: 'arcade_token', collected: false, val: 150 });

    // 3. Populate Surface Enemies (Walkers, Destructible Bunkers, Sky Drones, Leaping Beasts!)
    for (let x = 440; x < bossGateX - 120; x += 210) {
      const r = (x / 210) % 4;
      if (r === 0) {
        // Armored Gun Bunker guarding ground/treasure!
        foes.push({ kind: 'bunker', x, y: GROUND_Y - 36, w: 48, h: 36, vx: 0, vy: 0, hp: Math.round(9 * hpScale), maxHp: Math.round(9 * hpScale), fireCd: 1.0, pts: 350, star: 16 });
      } else if (r === 1) {
        // Patrol Siege Walker
        foes.push({ kind: 'walker', x, y: GROUND_Y - 34, w: 36, h: 34, vx: -65, vy: 0, hp: Math.round(5 * hpScale), maxHp: Math.round(5 * hpScale), fireCd: 1.3, pts: 220, star: 10 });
      } else if (r === 2) {
        // Swooping Sky Drones (native galaxy monster sprite!)
        const spr = 'enemies/' + gal.enemies[0];
        foes.push({ kind: 'drone', sprite: spr, x, y: GROUND_Y - 220 - (x % 90), w: 30, h: 26, vx: -95, vy: 0, hp: Math.round(3 * hpScale), maxHp: Math.round(3 * hpScale), fireCd: 1.4, pts: 180, star: 8, ph: x * 0.01 });
        foes.push({ kind: 'drone', sprite: 'enemies/' + gal.enemies[1], x: x + 65, y: GROUND_Y - 260, w: 30, h: 26, vx: -95, vy: 0, hp: Math.round(3 * hpScale), maxHp: Math.round(3 * hpScale), fireCd: 1.8, pts: 180, star: 8, ph: x * 0.02 + 2 });
      } else {
        // Leaping Alien Beast
        foes.push({ kind: 'beast', sprite: 'enemies/' + gal.enemies[2], x, y: GROUND_Y - 30, w: 32, h: 30, vx: -115, vy: 0, hp: Math.round(4 * hpScale), maxHp: Math.round(4 * hpScale), fireCd: 1.6, jumpCd: 0.9, pts: 240, star: 11 });
      }
    }

    // 4. Contra Flying Weapon Pods!
    const podWeps = ['S', 'L', 'F', 'H', 'T', 'M'];
    for (let i = 0; i < 6; i++) {
      pods.push({ x: 680 + i * 620, y: 180 + (i % 2) * 50, wep: podWeps[i % podWeps.length], active: true, triggered: false });
    }

    // 5. Boss Arena Platforms + Colossal Surface Warden Boss!
    platforms.push({ x: bossGateX + 60,  y: GROUND_Y - 125, w: 130, h: 16, oneWay: true });
    platforms.push({ x: bossGateX + 240, y: GROUND_Y - 210, w: 120, h: 16, oneWay: true });
    const bHp = Math.round((160 + zone * 75) * (1 + (STORE.get().ascension || 0) * 0.35));
    surfaceBoss = {
      x: LEVEL_LEN - 115, y: GROUND_Y - 108, w: 110, h: 108,
      hp: bHp, maxHp: bHp, phase: 1, flash: 0, fireCd: 1.2, mortarCd: 2.5, jumpCd: 4.5, vy: 0, dead: false
    };
    bossTriggered = false;
    bossDefeated = false;
  }

  function start(opts) {
    active = true; paused = false; tGlobal = 0; shakeT = 0;
    galaxyId = (opts && opts.galaxyId) || STORE.get().startGalaxy || 'acid';
    zoneNum = (opts && opts.zone) || 1;
    storyMission = (opts && opts.storyMission) || null;
    onFinishCb = (opts && opts.onFinish) || null;
    biome = BIOMES[galaxyId] || BIOMES.acid;

    const d = STORE.get();
    roverDef = (CFG.ROVERS || []).find(r => r.id === d.equippedRover) || (CFG.ROVERS || [])[0] || { id: 'pathfinder', name: 'MK-I Pathfinder', sprite: 'rovers/rov_pathfinder', hp: 5, speed: 230, jump: 460, doubleJump: true, startWep: 'M' };
    bonuses = STORE.getSkillTreeBonuses();
    // Add permanent Museum Treasure passive bonuses!
    for (const trId of (d.ownedTreasures || [])) {
      const tr = (CFG.TREASURES || []).find(x => x.id === trId);
      if (tr && tr.fx) for (const [k, v] of Object.entries(tr.fx)) bonuses[k] = (bonuses[k] || 0) + v;
    }

    rov.x = 90; rov.y = GROUND_Y - 40; rov.vx = 0; rov.vy = 0;
    rov.facing = 1; rov.aimAng = 0; rov.onGround = false;
    rov.maxJumps = (roverDef.id === 'hopper' ? 3 : (roverDef.doubleJump ? 2 : 1)) + (bonuses.rovAirJump || 0);
    rov.jumpsLeft = rov.maxJumps;
    rov.maxHp = roverDef.hp + (bonuses.rovHp || 0) + (bonuses.maxHp || 0);
    rov.hp = rov.maxHp;
    rov.shields = (bonuses.addShield || 0);
    rov.invuln = 1.4;
    rov.wep = bonuses.rovStartSpread ? 'S' : (roverDef.startWep || 'M');
    rov.wepLv = 1; rov.fireCd = 0; rov.dashCd = 0; rov.dashTimer = 0;
    rov.artilleryCd = 0; rov.bombs = 2 + (bonuses.addNova || 0); rov.aaCd = 0;

    camX = 0; runScore = 0; runCredits = 0; runKills = 0; treasuresFound = 0; artifactsNew = [];
    generateLevel(galaxyId, zoneNum);

    AUDIO.playSfx('stage_start', 0.85);
    AUDIO.playBgm('bgm_rover_surface', 1.1);
  }

  function stop() { active = false; mouseDown = false; }

  function damageRover(amt = 1) {
    if (godMode || rov.invuln > 0 || rov.dashTimer > 0) return;
    if (rov.shields > 0) {
      rov.shields--; rov.invuln = 0.9; AUDIO.playSfx('shield', 0.9);
      spawnPt(rov.x + rov.w / 2, rov.y + rov.h / 2, ['#38e8ff', '#fff'], 14);
      addPop(rov.x, rov.y - 14, 'SHIELD ABSORB!', '#38e8ff');
      return;
    }
    rov.hp -= amt; rov.invuln = 1.25; shakeT = 0.25;
    AUDIO.playSfx('player_die', 0.8);
    spawnPt(rov.x + rov.w / 2, rov.y + rov.h / 2, ['#ff3355', '#ffe44d', '#fff'], 18);
    if (rov.hp <= 0) finishExpedition(false);
  }

  function triggerOrbitalArtillery() {
    if (rov.artilleryCd > 0) return;
    rov.artilleryCd = Math.max(5.0, 12.0 * (1 - (bonuses.rovSkillCdr || 0) - (bonuses.skillCdr || 0)));
    AUDIO.playSfx('meteor', 0.95); shakeT = 0.35;
    addPop(rov.x + 20, rov.y - 34, 'ORBITAL ARTILLERY!', '#00ffdd');
    for (let k = 0; k < 7; k++) {
      const tx = rov.x + rov.facing * (70 + k * 68);
      spawnPB(tx - 60, -20 - k * 25, 90, 620, 6.5 * (1 + (bonuses.rovDmg || 0) + (bonuses.dmg || 0)), '#00ffdd', { splash: 68, pierce: 2, life: 1.6, kind: 'F' });
    }
  }

  function triggerMegaMortar() {
    if (rov.bombs <= 0) return;
    rov.bombs--; AUDIO.playSfx('nova', 1.0); shakeT = 0.45;
    for (let i = 0; i < MAX_EB; i++) ebPool[i].active = false;
    const dmg = 14 * (1 + (bonuses.dmg || 0) + (bonuses.rovDmg || 0));
    for (let i = foes.length - 1; i >= 0; i--) {
      if (Math.abs(foes[i].x - rov.x) < 420) { foes[i].hp -= dmg; spawnPt(foes[i].x, foes[i].y, ['#ff3355', '#ffe44d'], 12); }
    }
    if (bossTriggered && surfaceBoss && !surfaceBoss.dead) { surfaceBoss.hp -= dmg * 1.4; surfaceBoss.flash = 0.15; }
  }

  function finishExpedition(victory) {
    active = false;
    const d = STORE.get();
    if (runScore > d.highScore) d.highScore = runScore;
    if (victory) {
      d.stats.roverClears = (d.stats.roverClears || 0) + 1;
      AUDIO.playSfx('extract', 1.0);
    }
    const xp = Math.round(runScore / 20 + runKills * 12 + treasuresFound * 85 + (victory ? 450 : 0));
    const rankRes = STORE.addXp(xp);
    STORE.save();
    if (onFinishCb) onFinishCb({
      victory, score: runScore, creditsEarned: runCredits, xpEarned: xp,
      kills: runKills, treasuresFound, artifactsNew, zoneNum, biomeName: biome.name,
      storyMission, rankResult: rankRes
    });
  }

  function fireRover(keys) {
    const wDef = ROVER_WEPS[rov.wep] || ROVER_WEPS.M;
    const rofM = 1 + (bonuses.rof || 0);
    rov.fireCd = Math.max(0.06, wDef.cd / rofM);
    const dmgM = (1 + (bonuses.dmg || 0) + (bonuses.rovDmg || 0)) * (1 + (rov.wepLv - 1) * 0.25);

    const mx = rov.x + rov.w * 0.5 + Math.cos(rov.aimAng) * 20;
    const my = rov.y + 10 + Math.sin(rov.aimAng) * 14;
    const sfxName = wDef.code === 'L' ? 'laser' : (wDef.code === 'S' ? 'spread' : (wDef.code === 'T' ? 'tesla' : (wDef.code === 'H' ? 'missile' : 'shoot')));
    AUDIO.playSfx(sfxName, 0.45);

    if (wDef.code === 'S') {
      const cnt = 5 + (bonuses.rovSpread || 0);
      for (let k = 0; k < cnt; k++) {
        const a = rov.aimAng - 0.36 + (k / (cnt - 1)) * 0.72;
        spawnPB(mx, my, Math.cos(a) * wDef.spd, Math.sin(a) * wDef.spd, wDef.dmg * dmgM, wDef.color, { kind: 'S', life: 0.9 });
      }
    } else {
      spawnPB(mx, my, Math.cos(rov.aimAng) * wDef.spd, Math.sin(rov.aimAng) * wDef.spd, wDef.dmg * dmgM, wDef.color, {
        pierce: (wDef.pierce || 0) + (bonuses.pierce || 0), splash: wDef.splash || 0, homing: !!wDef.homing, chain: wDef.chain || 0, kind: wDef.code
      });
    }
  }

  function update(dt, keys, wasJustPressed) {
    if (!active || paused) return;
    tGlobal += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (rov.invuln > 0) rov.invuln = Math.max(0, rov.invuln - dt);
    if (rov.fireCd > 0) rov.fireCd -= dt;
    if (rov.dashCd > 0) rov.dashCd = Math.max(0, rov.dashCd - dt);
    if (rov.dashTimer > 0) rov.dashTimer = Math.max(0, rov.dashTimer - dt);
    if (rov.artilleryCd > 0) rov.artilleryCd = Math.max(0, rov.artilleryCd - dt);

    // 1. Movement & Dash
    const moveSpd = roverDef.speed * (1 + (bonuses.rovSpd || 0) + (bonuses.speed || 0));
    const left = keys['a'] || keys['arrowleft'];
    const right = keys['d'] || keys['arrowright'];
    const upAim = keys['w'] || keys['arrowup'];
    const downAim = keys['s'] || keys['arrowdown'];

    if (rov.dashTimer > 0) {
      rov.vx = rov.facing * moveSpd * 2.45;
      rov.vy = 0;
    } else {
      rov.vx = 0;
      if (left)  { rov.vx = -moveSpd; rov.facing = -1; }
      if (right) { rov.vx =  moveSpd; rov.facing =  1; }
      rov.vy += 1220 * dt; // Crisp Contra gravity!
    }

    // Jump / Double-Jump / Triple-Jump (W / Up / K)
    if (wasJustPressed('w') || wasJustPressed('arrowup') || wasJustPressed('k')) {
      if (rov.jumpsLeft > 0) {
        rov.vy = -roverDef.jump * (1 + (bonuses.rovJump || 0));
        rov.jumpsLeft--;
        rov.onGround = false;
        AUDIO.playSfx('rover_jump', 0.65);
        spawnPt(rov.x + rov.w / 2, rov.y + rov.h, ['#00ffdd', '#ffe44d'], 7, 110);
      }
    }
    // Booster Dash (Shift / L)
    if ((wasJustPressed('shift') || wasJustPressed('l')) && rov.dashCd <= 0) {
      rov.dashTimer = 0.20;
      rov.dashCd = Math.max(0.55, 1.35 * (1 - (bonuses.rovDash || 0)));
      AUDIO.playSfx('rover_dash', 0.75);
      spawnPt(rov.x + rov.w / 2, rov.y + rov.h / 2, ['#00ffdd', '#ffffff'], 10, 140);
    }
    if (wasJustPressed('e') || wasJustPressed('q')) triggerOrbitalArtillery();
    if (wasJustPressed('b')) triggerMegaMortar();

    // 8-Directional Contra Aim (or direct Mouse Aim when clicking!)
    if (left || right || upAim || downAim) useMouseAim = false;
    if (useMouseAim && mouseDown) {
      rov.aimAng = Math.atan2((mouseScreenY) - (rov.y + 10), (mouseScreenX + camX) - (rov.x + rov.w / 2));
      rov.facing = Math.cos(rov.aimAng) >= 0 ? 1 : -1;
    } else {
      let ax = (right ? 1 : (left ? -1 : 0));
      let ay = (upAim && !rov.onGround ? -1 : (keys['i'] ? -1 : (downAim && !rov.onGround ? 1 : 0)));
      if (upAim && (left || right)) ay = -0.85;
      else if (upAim && !left && !right) { ax = 0; ay = -1; }
      if (ax === 0 && ay === 0) ax = rov.facing;
      rov.aimAng = Math.atan2(ay, ax);
    }

    // Apply Physics & Platform Collisions
    const prevBottom = rov.y + rov.h;
    rov.x += rov.vx * dt;
    rov.y += rov.vy * dt;
    rov.wheelRot += rov.vx * dt * 0.08;

    const minX = bossTriggered ? bossGateX + 8 : 16;
    const maxX = LEVEL_LEN - rov.w - 16;
    rov.x = Math.max(minX, Math.min(maxX, rov.x));

    rov.onGround = false;
    // Drop through one-way platforms if holding S + Space? Keep S+K simple: land when vy >= 0 and not holding S
    if (rov.vy >= 0 && !downAim) {
      for (let i = 0; i < platforms.length; i++) {
        const pl = platforms[i];
        if (rov.x + rov.w - 6 > pl.x && rov.x + 6 < pl.x + pl.w && prevBottom <= pl.y + 8 && rov.y + rov.h >= pl.y) {
          rov.y = pl.y - rov.h; rov.vy = 0; rov.onGround = true; rov.jumpsLeft = rov.maxJumps;
          break;
        }
      }
    }
    if (rov.y + rov.h >= GROUND_Y) {
      rov.y = GROUND_Y - rov.h; rov.vy = 0; rov.onGround = true; rov.jumpsLeft = rov.maxJumps;
      // Check Acid/Lava hazard pit! (Apex Hover-Rover floats right over them!)
      if (roverDef.id !== 'apex') {
        for (let i = 0; i < hazards.length; i++) {
          const hz = hazards[i];
          if (rov.x + rov.w * 0.5 > hz.x && rov.x + rov.w * 0.5 < hz.x + hz.w) {
            damageRover(1); rov.vy = -340;
          }
        }
      }
    }

    // Camera Smooth Tracking
    const targetCam = bossTriggered ? bossGateX : Math.max(0, Math.min(LEVEL_LEN - W, rov.x - W * 0.34 + rov.facing * 45));
    camX += (targetCam - camX) * Math.min(1, dt * 6.5);

    // Trigger Surface Boss Arena at end of map!
    if (!bossTriggered && rov.x > bossGateX + 40) {
      bossTriggered = true;
      AUDIO.playSfx('boss_warn', 1.0);
      AUDIO.playBgm('bgm_rover_boss', 1.15);
      addPop(bossGateX + W / 2, 160, '⚠ SURFACE WARDEN DEPLOYED! ⚠', '#ff3355');
    }

    // Fire Rover Weapons (Space / J / Z / Mouse)
    if ((keys[' '] || keys['j'] || keys['z'] || mouseDown) && rov.fireCd <= 0) fireRover(keys);

    // Auto-AA Roof Turret perk / Tesla Crawler auto-zap!
    if ((bonuses.rovAutoAA || roverDef.id === 'crawler') && (rov.aaCd -= dt) <= 0) {
      const air = foes.find(f => f.kind === 'drone' && Math.abs(f.x - rov.x) < 320);
      if (air) {
        rov.aaCd = 0.65;
        const a = Math.atan2(air.y - rov.y, air.x - rov.x);
        spawnPB(rov.x + rov.w / 2, rov.y, Math.cos(a) * 620, Math.sin(a) * 620, 1.5, '#00ffdd', { kind: 'T', chain: 2 });
      }
    }

    // 2. Update Player Bullets
    for (let i = 0; i < MAX_PB; i++) {
      const b = pbPool[i]; if (!b.active) continue;
      b.life -= dt; if (b.life <= 0) { b.active = false; continue; }
      if (b.homing) {
        let tx = null, ty = null, bd = 999999;
        for (const f of foes) { const d2 = (f.x - b.x) ** 2 + (f.y - b.y) ** 2; if (d2 < bd) { bd = d2; tx = f.x + f.w / 2; ty = f.y + f.h / 2; } }
        if (bossTriggered && surfaceBoss && !surfaceBoss.dead) { tx = surfaceBoss.x + surfaceBoss.w / 2; ty = surfaceBoss.y + surfaceBoss.h / 2; }
        if (tx !== null) {
          const des = Math.atan2(ty - b.y, tx - b.x), cur = Math.atan2(b.vy, b.vx);
          let diff = des - cur; while (diff > Math.PI) diff -= 6.283; while (diff < -Math.PI) diff += 6.283;
          const na = cur + Math.max(-7 * dt, Math.min(7 * dt, diff));
          b.vx = Math.cos(na) * 440; b.vy = Math.sin(na) * 440;
        }
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < camX - 40 || b.x > camX + W + 40 || b.y < -30 || b.y > GROUND_Y + 20) { b.active = false; continue; }

      // Hit Flying Contra Weapon Pods!
      for (let k = 0; k < pods.length; k++) {
        const pd = pods[k]; if (!pd.active || !pd.triggered) continue;
        if (Math.abs(b.x - pd.x) < 22 && Math.abs(b.y - pd.y) < 22) {
          pd.active = false; b.active = false;
          AUDIO.playSfx('kill_hi', 0.8);
          spawnPt(pd.x, pd.y, ['#ff3355', '#ffe44d', '#fff'], 14);
          pickups.push({ x: pd.x, y: pd.y, vy: -120, wep: pd.wep });
          break;
        }
      }
      if (!b.active) continue;

      // Hit Enemies
      for (let k = foes.length - 1; k >= 0; k--) {
        const f = foes[k];
        if (b.x > f.x - 4 && b.x < f.x + f.w + 4 && b.y > f.y - 4 && b.y < f.y + f.h + 4) {
          let d = b.dmg * (f.kind === 'bunker' ? (1 + (bonuses.rovBunker || 0) + (roverDef.id === 'drillrig' ? 0.8 : 0)) : 1);
          f.hp -= d; AUDIO.playSfx('hit', 0.45);
          if (b.splash > 0) {
            spawnPt(b.x, b.y, ['#ff7700', '#ffe44d'], 10);
            for (const f2 of foes) if (f2 !== f && Math.hypot(f2.x - b.x, f2.y - b.y) < b.splash) f2.hp -= d * 0.65;
          }
          if (b.chain > 0) {
            const nb = foes.find(f2 => f2 !== f && Math.hypot(f2.x - f.x, f2.y - f.y) < 170);
            if (nb) { nb.hp -= d * 0.7; arcs.push({ x1: f.x + f.w / 2, y1: f.y + f.h / 2, x2: nb.x + nb.w / 2, y2: nb.y + nb.h / 2, life: 0.14 }); }
          }
          if (b.pierce > 0) b.pierce--; else b.active = false;
          break;
        }
      }
      if (!b.active) continue;

      // Hit Surface Warden Boss!
      if (bossTriggered && surfaceBoss && !surfaceBoss.dead) {
        const sb = surfaceBoss;
        if (b.x > sb.x && b.x < sb.x + sb.w && b.y > sb.y && b.y < sb.y + sb.h) {
          sb.hp -= b.dmg * (1 + (bonuses.bossDmg || 0)); sb.flash = 0.08;
          if (b.splash > 0) { spawnPt(b.x, b.y, ['#ff7700', '#ffe44d'], 8); }
          AUDIO.playSfx('boss_hit', 0.5);
          if (b.pierce > 0) b.pierce--; else b.active = false;
        }
      }
    }

    // 3. Update Flying Pods & Dropped Pickups
    for (const pd of pods) {
      if (!pd.active) continue;
      if (!pd.triggered && rov.x > pd.x - 420) { pd.triggered = true; pd.x = camX + W + 30; }
      if (pd.triggered) { pd.x -= 135 * dt; pd.y += Math.sin(tGlobal * 4.5) * 45 * dt; if (pd.x < camX - 60) pd.active = false; }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i]; pk.vy += 650 * dt; pk.y += pk.vy * dt;
      if (pk.y > GROUND_Y - 16) { pk.y = GROUND_Y - 16; pk.vy = 0; }
      if (Math.abs(pk.x - (rov.x + rov.w / 2)) < 32 && Math.abs(pk.y - (rov.y + rov.h / 2)) < 28) {
        AUDIO.playSfx('powerup', 0.9);
        if (pk.wep === 'MED') { rov.hp = Math.min(rov.maxHp, rov.hp + 2); addPop(rov.x, rov.y - 20, '+2 HP REPAIR!', '#44ff66'); }
        else {
          if (rov.wep === pk.wep) rov.wepLv = Math.min(5, rov.wepLv + 1); else { rov.wep = pk.wep; rov.wepLv = 1; }
          const wd = ROVER_WEPS[pk.wep];
          addPop(rov.x, rov.y - 24, `[${wd.code}] ${wd.name} LV.${rov.wepLv}!`, wd.color);
        }
        pickups.splice(i, 1);
      }
    }

    // 4. Collect Golden Treasure Chests & Ancient Planetary Relics!
    for (const tr of treasures) {
      if (tr.collected) continue;
      if (Math.abs(tr.x - (rov.x + rov.w / 2)) < 34 && Math.abs(tr.y - (rov.y + rov.h / 2)) < 34) {
        tr.collected = true; treasuresFound++;
        AUDIO.playSfx('treasure', 0.95);
        spawnPt(tr.x, tr.y, ['#ffd447', '#00ffdd', '#ffffff'], 20, 200);
        const got = earnStar(tr.val);
        runScore += tr.val * 10;
        const d = STORE.get();
        d.stats.treasuresCollected = (d.stats.treasuresCollected || 0) + 1;
        if (tr.kind === 'arcade_token') {
          AUDIO.playSfx('wakka', 1.0);
          addPop(tr.x, tr.y - 22, '🕹 LABYRINTH SIGNAL FOUND! +150 ✦', '#ffe038');
        } else if (tr.kind === 'artifact' && tr.trObj) {
          if (!d.ownedTreasures) d.ownedTreasures = [];
          if (!d.ownedTreasures.includes(tr.trObj.id)) {
            d.ownedTreasures.push(tr.trObj.id);
            artifactsNew.push(tr.trObj);
            addPop(tr.x, tr.y - 22, `★ ARTIFACT: ${tr.trObj.name}!`, '#00ffdd');
          } else {
            addPop(tr.x, tr.y - 18, `TREASURE +${got} ✦`, '#ffd447');
          }
        } else {
          addPop(tr.x, tr.y - 18, `CHEST +${got} ✦`, '#ffd447');
        }
        STORE.save();
      }
    }

    // 5. Update Enemies & Process Kills
    for (let i = foes.length - 1; i >= 0; i--) {
      const f = foes[i];
      if (f.hp <= 0) {
        runKills++; runScore += f.pts; earnStar(f.star);
        AUDIO.playSfx(f.kind === 'bunker' ? 'bunker_break' : 'kill', 0.7);
        spawnPt(f.x + f.w / 2, f.y + f.h / 2, ['#ff3355', '#ffe44d', biome.top], 14, 190);
        if (f.kind === 'bunker' && Math.random() < 0.45) pickups.push({ x: f.x + 20, y: f.y, vy: -140, wep: 'MED' });
        foes.splice(i, 1); continue;
      }
      if (Math.abs(f.x - rov.x) > W * 1.15) continue; // Only simulate active viewport foes!

      if (f.kind === 'walker') {
        f.x += f.vx * dt;
        if (Math.random() < dt * 0.6) f.vx *= -1;
      } else if (f.kind === 'drone') {
        f.x += f.vx * dt; f.y += Math.sin(tGlobal * 4 + f.ph) * 55 * dt;
        if (f.x < camX - 40) f.x = camX + W + 40;
      } else if (f.kind === 'beast') {
        f.vy += 900 * dt; f.x += Math.sign(rov.x - f.x) * 95 * dt; f.y += f.vy * dt;
        if (f.y + f.h >= GROUND_Y) { f.y = GROUND_Y - f.h; f.vy = 0; if ((f.jumpCd -= dt) <= 0) { f.vy = -420; f.jumpCd = 1.4 + Math.random(); } }
      }

      if ((f.fireCd -= dt) <= 0) {
        f.fireCd = f.kind === 'bunker' ? 1.5 : 1.9;
        const a = Math.atan2((rov.y + 12) - (f.y + f.h / 2), (rov.x + 20) - (f.x + f.w / 2));
        spawnEB(f.x + f.w / 2, f.y + f.h / 2, Math.cos(a) * 240, Math.sin(a) * 240);
      }

      // Rover-Enemy Collision (Goliath / Bulldozer Dash crushes!)
      if (rov.x < f.x + f.w && rov.x + rov.w > f.x && rov.y < f.y + f.h && rov.y + rov.h > f.y) {
        if (rov.dashTimer > 0 && (roverDef.id === 'goliath' || bonuses.rovDashRam)) {
          f.hp = 0; shakeT = 0.14;
        } else damageRover(1);
      }
    }

    // 6. Update Surface Warden Boss
    if (bossTriggered && surfaceBoss && !surfaceBoss.dead) {
      const sb = surfaceBoss;
      if (sb.flash > 0) sb.flash -= dt;
      sb.phase = sb.hp <= sb.maxHp * 0.45 ? 2 : 1;
      sb.vy += 950 * dt; sb.y += sb.vy * dt;
      if (sb.y + sb.h >= GROUND_Y) { sb.y = GROUND_Y - sb.h; sb.vy = 0; }
      if ((sb.jumpCd -= dt) <= 0) { sb.vy = -480; sb.jumpCd = sb.phase === 2 ? 2.8 : 4.2; }
      sb.x = LEVEL_LEN - 130 + Math.sin(tGlobal * (sb.phase === 2 ? 1.8 : 1.1)) * 55;

      if ((sb.fireCd -= dt) <= 0) {
        sb.fireCd = sb.phase === 2 ? 0.95 : 1.35;
        const baseA = Math.atan2((rov.y + 12) - (sb.y + 40), (rov.x + 20) - sb.x);
        for (let k = -1; k <= 1; k++) spawnEB(sb.x + 12, sb.y + 42, Math.cos(baseA + k * 0.22) * 265, Math.sin(baseA + k * 0.22) * 265, 6.5);
      }
      if ((sb.mortarCd -= dt) <= 0) {
        sb.mortarCd = sb.phase === 2 ? 2.1 : 3.0;
        for (let k = 0; k < 3; k++) spawnEB(sb.x + 40, sb.y + 12, -160 - k * 85, -360 - k * 45, 7);
      }
      if (sb.hp <= 0) {
        sb.dead = true; bossDefeated = true; shakeT = 0.7;
        AUDIO.playSfx('boss_boom', 1.0);
        spawnPt(sb.x + sb.w / 2, sb.y + sb.h / 2, ['#ff1a3c', '#ffd447', '#00ffdd', '#fff'], 45, 280);
        runScore += 10000; earnStar(260 + zoneNum * 60);
        addPop(sb.x, sb.y, 'SURFACE WARDEN DESTROYED! ENTER EXTRACTION POD →', '#44ff66');
      }
    }

    // Extraction Pod at far right after Surface Boss defeated!
    if (bossDefeated && rov.x > LEVEL_LEN - 135) {
      finishExpedition(true);
      return;
    }

    // 7. Update Enemy Bullets, Particles, Arcs, Popups
    for (let i = 0; i < MAX_EB; i++) {
      const b = ebPool[i]; if (!b.active) continue;
      b.life -= dt; if (b.r >= 7) b.vy += 420 * dt; // Boss mortar arc!
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0 || b.y > GROUND_Y + 10 || b.x < camX - 40 || b.x > camX + W + 40) { b.active = false; continue; }
      if (b.x > rov.x + 4 && b.x < rov.x + rov.w - 4 && b.y > rov.y + 4 && b.y < rov.y + rov.h - 4) { b.active = false; damageRover(1); }
    }
    for (let i = 0; i < MAX_PT; i++) { const p = ptPool[i]; if (!p.active) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; p.life -= dt; if (p.life <= 0) p.active = false; }
    for (let i = arcs.length - 1; i >= 0; i--) if ((arcs[i].life -= dt) <= 0) arcs.splice(i, 1);
    for (let i = popups.length - 1; i >= 0; i--) { popups[i].y -= 28 * dt; if ((popups[i].life -= dt) <= 0) popups.splice(i, 1); }
  }

  function draw(ctx) {
    if (!active) return;
    const sx = shakeT > 0 ? (((Math.random() - 0.5) * 10) | 0) : 0;
    const sy = shakeT > 0 ? (((Math.random() - 0.5) * 10) | 0) : 0;
    ctx.setTransform(1, 0, 0, 1, sx, sy);

    // 1. Alien Planetary Sky + Parallax Mountains!
    if (cachedSkyKey !== galaxyId || !cachedSkyGrad) {
      cachedSkyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      cachedSkyGrad.addColorStop(0, biome.sky1); cachedSkyGrad.addColorStop(1, biome.sky2);
      cachedSkyKey = galaxyId;
    }
    ctx.fillStyle = cachedSkyGrad; ctx.fillRect(-16, -16, W + 32, H + 32);

    // Eclipsed moon in parallax sky
    ctx.fillStyle = '#0c0818'; ctx.strokeStyle = biome.top; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W - 95 - (camX * 0.02) % 60, 115, 42, 0, 6.283); ctx.fill(); ctx.stroke();

    // Distant Parallax Ridges
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= W + 60; x += 60) {
      const wx = x + camX * 0.25;
      ctx.lineTo(x, GROUND_Y - 120 - Math.sin(wx * 0.008) * 55 - Math.cos(wx * 0.02) * 28);
    }
    ctx.lineTo(W, GROUND_Y); ctx.closePath(); ctx.fill();

    const cx = camX | 0;

    // 2. Ground Surface + Hazard Pits
    ctx.fillStyle = biome.ground; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    ctx.fillStyle = biome.top; ctx.fillRect(0, GROUND_Y, W, 5);
    for (const hz of hazards) {
      const hx = (hz.x - cx) | 0; if (hx + hz.w < -10 || hx > W + 10) continue;
      ctx.fillStyle = biome.haz; ctx.fillRect(hx, GROUND_Y - 2, hz.w, 16);
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.4; ctx.fillRect(hx + 6, GROUND_Y + 2, hz.w - 12, 3); ctx.globalAlpha = 1;
    }

    // 3. Culled Contra Platforms
    for (const pl of platforms) {
      const px = (pl.x - cx) | 0; if (px + pl.w < -10 || px > W + 10) continue;
      ctx.fillStyle = '#182442'; ctx.fillRect(px, pl.y, pl.w, pl.h);
      ctx.fillStyle = biome.top; ctx.fillRect(px, pl.y, pl.w, 4);
      ctx.strokeStyle = '#394f82'; ctx.lineWidth = 1; ctx.strokeRect(px, pl.y, pl.w, pl.h);
    }

    // 4. Treasures (Golden Chests & Glowing Ancient Artifacts!)
    const chestImg = SPR.getSprite('rovers/chest'), orbImg = SPR.getSprite('rovers/relic_orb'), tokImg = SPR.getSprite('items/arcade_token');
    for (const tr of treasures) {
      if (tr.collected) continue;
      const tx = (tr.x - cx) | 0; if (tx < -40 || tx > W + 40) continue;
      const bob = Math.sin(tGlobal * 5 + tr.x) * 4;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tr.kind === 'arcade_token' ? tokImg : (tr.kind === 'artifact' ? orbImg : chestImg), tx - 16, (tr.y - 16 + bob) | 0, tr.kind === 'arcade_token' ? 28 : 32, tr.kind === 'arcade_token' ? 28 : 26);
    }

    // 5. Flying Contra Weapon Pods & Pickups
    const podImg = SPR.getSprite('rovers/weapon_pod');
    for (const pd of pods) {
      if (!pd.active || !pd.triggered) continue;
      const px = (pd.x - cx) | 0;
      ctx.drawImage(podImg, px - 16, (pd.y - 16) | 0, 32, 32);
    }
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const pk of pickups) {
      const px = (pk.x - cx) | 0;
      const col = pk.wep === 'MED' ? '#44ff66' : (ROVER_WEPS[pk.wep]?.color || '#ffe44d');
      ctx.fillStyle = '#071024'; ctx.strokeStyle = col; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, pk.y, 13, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(pk.wep === 'MED' ? '+' : pk.wep, px, pk.y + 1);
    }
    ctx.textBaseline = 'alphabetic';

    // 6. Enemies (Culled)
    const walkImg = SPR.getSprite('rovers/walker'), bunkImg = SPR.getSprite('rovers/bunker');
    for (const f of foes) {
      const fx = (f.x - cx) | 0; if (fx + f.w < -20 || fx > W + 20) continue;
      const img = f.kind === 'walker' ? walkImg : (f.kind === 'bunker' ? bunkImg : SPR.getSprite(f.sprite || 'rovers/walker'));
      ctx.drawImage(img, fx, f.y | 0, f.w, f.h);
      if (f.hp < f.maxHp) {
        ctx.fillStyle = '#000'; ctx.fillRect(fx, (f.y - 6) | 0, f.w, 4);
        ctx.fillStyle = '#ff3355'; ctx.fillRect(fx, (f.y - 6) | 0, (f.w * Math.max(0, f.hp / f.maxHp)) | 0, 4);
      }
    }

    // 7. Surface Warden Boss & Extraction Pod!
    if (surfaceBoss && !surfaceBoss.dead) {
      const sb = surfaceBoss, bx = (sb.x - cx) | 0;
      if (bx < W + 40) {
        ctx.drawImage(sb.flash > 0 ? SPR.getFlashSprite('rovers/surface_boss') : SPR.getSprite('rovers/surface_boss'), bx, sb.y | 0, sb.w, sb.h);
        if (bossTriggered) {
          ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(90, 56, 360, 12);
          ctx.fillStyle = sb.phase === 2 ? '#ff1a3c' : '#ff7700'; ctx.fillRect(92, 58, (356 * Math.max(0, sb.hp / sb.maxHp)) | 0, 8);
          ctx.fillStyle = '#ffd447'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`SURFACE WARDEN SIEGE-WALKER [PHASE ${sb.phase}/2]`, W / 2, 52);
        }
      }
    }
    if (bossDefeated) {
      const ex = (LEVEL_LEN - 90 - cx) | 0;
      ctx.fillStyle = 'rgba(0,255,221,0.22)'; ctx.fillRect(ex - 26, 0, 52, GROUND_Y);
      ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 3; ctx.strokeRect(ex - 26, GROUND_Y - 56, 52, 56);
      ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.fillText('EXTRACT →', ex, GROUND_Y - 64);
    }

    // 8. Player Rover + Rotating Turret Barrel!
    const rx = (rov.x - cx) | 0, ry = rov.y | 0;
    const blink = rov.invuln > 0 && Math.floor(tGlobal * 16) % 2 === 0;
    if (!blink) {
      const rImg = SPR.getSprite(roverDef.sprite);
      ctx.setTransform(rov.facing < 0 ? -1 : 1, 0, 0, 1, (rx + rov.w / 2 + sx) | 0, (ry + rov.h / 2 + sy) | 0);
      ctx.drawImage(rImg, (-rov.w / 2) | 0, (-rov.h / 2) | 0, rov.w, rov.h);
      ctx.setTransform(1, 0, 0, 1, sx, sy);
      // Aiming Turret Barrel showing exact 8-way aim!
      ctx.strokeStyle = ROVER_WEPS[rov.wep]?.color || '#ffe44d'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(rx + rov.w / 2, ry + 10);
      ctx.lineTo(rx + rov.w / 2 + Math.cos(rov.aimAng) * 24, ry + 10 + Math.sin(rov.aimAng) * 24); ctx.stroke();
      if (rov.shields > 0) { ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(rx + rov.w / 2, ry + rov.h / 2, 28, 0, 6.283); ctx.stroke(); }
    }

    // 9. Bullets, Lightning, Particles & Popups
    for (let i = 0; i < MAX_PB; i++) {
      const b = pbPool[i]; if (!b.active) continue;
      const bx = (b.x - cx) | 0;
      ctx.fillStyle = b.col; ctx.fillRect(bx - 4, (b.y - 3) | 0, b.kind === 'L' ? 16 : 8, b.kind === 'L' ? 5 : 6);
      ctx.fillStyle = '#fff'; ctx.fillRect(bx - 2, (b.y - 1) | 0, 4, 2);
    }
    for (let i = 0; i < MAX_EB; i++) {
      const b = ebPool[i]; if (!b.active) continue;
      const bx = (b.x - cx) | 0;
      ctx.fillStyle = '#140008'; ctx.beginPath(); ctx.arc(bx, b.y, b.r + 2, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#ff1a3c'; ctx.beginPath(); ctx.arc(bx, b.y, b.r, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#fff';    ctx.beginPath(); ctx.arc(bx, b.y, b.r * 0.45, 0, 6.283); ctx.fill();
    }
    for (const a of arcs) { ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(a.x1 - cx, a.y1); ctx.lineTo(a.x2 - cx, a.y2); ctx.stroke(); }
    for (let i = 0; i < MAX_PT; i++) { const p = ptPool[i]; if (!p.active) continue; ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.col; ctx.fillRect((p.x - cx) | 0, p.y | 0, p.sz, p.sz); }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    for (const p of popups) { ctx.fillStyle = p.col; ctx.fillText(p.text, (p.x - cx) | 0, p.y | 0); }

    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 10. Clean Contra Rover HUD!
    ctx.fillStyle = 'rgba(4,8,20,0.78)'; ctx.fillRect(0, 0, W, 42);
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left';
    ctx.fillStyle = biome.top; ctx.fillText(`${biome.name} • ZONE ${zoneNum}`, 12, 17);
    ctx.fillStyle = '#ffd447'; ctx.fillText(`TREASURES: ${treasuresFound}  •  WEP: [${rov.wep}] LV.${rov.wepLv}`, 12, 34);

    // Progress Bar to Extraction!
    const prog = Math.min(1, rov.x / (LEVEL_LEN - 120));
    ctx.textAlign = 'right'; ctx.fillStyle = '#38e8ff'; ctx.fillText(`${Math.round(prog * 100)}% TO CORE`, W - 12, 17);
    ctx.fillStyle = '#182442'; ctx.fillRect(W - 140, 24, 128, 8);
    ctx.fillStyle = '#00ffdd'; ctx.fillRect(W - 140, 24, (128 * prog) | 0, 8);

    // Bottom Control & HP Strip
    ctx.fillStyle = 'rgba(4,8,20,0.86)'; ctx.fillRect(0, H - 50, W, 50);
    for (let i = 0; i < rov.maxHp; i++) { ctx.fillStyle = i < rov.hp ? '#44ff66' : '#1f2b48'; ctx.fillRect(12 + i * 16, H - 40, 12, 12); }
    ctx.textAlign = 'center'; ctx.font = 'bold 10px monospace';
    ctx.fillStyle = rov.artilleryCd <= 0 ? '#00ffdd' : '#7c8fb8';
    ctx.fillText(rov.artilleryCd <= 0 ? '[E] ORBITAL STRIKE READY' : `[E] ARTILLERY ${rov.artilleryCd.toFixed(1)}s`, W / 2, H - 30);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ff4466'; ctx.fillText(`MORTAR [B]: ${rov.bombs}`, W - 12, H - 30);
    ctx.textAlign = 'center'; ctx.font = '9.5px monospace'; ctx.fillStyle = '#8fa4ce';
    ctx.fillText('A/D DRIVE • W JUMP(2x) • SPACE/CLICK FIRE • SHIFT DASH • E STRIKE • B MORTAR • P PAUSE', W / 2, H - 9);

    if (paused) {
      ctx.fillStyle = 'rgba(0,0,12,0.75)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffd447'; ctx.font = 'bold 30px monospace'; ctx.textAlign = 'center'; ctx.fillText('ROVER PAUSED', W / 2, H / 2 - 12);
      ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME • ESC: RETURN TO CITADEL', W / 2, H / 2 + 20);
    }
  }

  function bindMouse(canvasEl) {
    canvasEl.addEventListener('mousedown', e => {
      if (!active) return;
      const r = canvasEl.getBoundingClientRect();
      mouseScreenX = (e.clientX - r.left) * (W / r.width);
      mouseScreenY = (e.clientY - r.top) * (H / r.height);
      mouseDown = true; useMouseAim = true;
    });
    canvasEl.addEventListener('mousemove', e => {
      if (!active) return;
      const r = canvasEl.getBoundingClientRect();
      mouseScreenX = (e.clientX - r.left) * (W / r.width);
      mouseScreenY = (e.clientY - r.top) * (H / r.height);
    });
    window.addEventListener('mouseup', () => { mouseDown = false; });
  }

  return {
    start, stop, update, draw, bindMouse,
    isActive: () => active,
    setPaused: (p) => { paused = p; },
    setGodMode: (g) => { godMode = !!g; },
    killAll: () => { for (const f of foes) f.hp = 0; if (bossTriggered && surfaceBoss && !surfaceBoss.dead) surfaceBoss.hp = 0; },
    isPaused: () => paused,
    getHudContext: () => ({ mode: 'ROVER', stage: zoneNum })
  };
})();
