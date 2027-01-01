window.NV_ROVER = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const DIR   = window.NV_DIRECTOR;
  const FX    = window.NV_FX;

  const W = 540, H = 720;
  // MASSIVE 2D EXPLORABLE PLANETARY WORLD (Horizontal + 3 Vertical Layers: Sky / Surface / Underground!)
  const WORLD_W = 4800;
  const WORLD_H = 1280;
  const SURFACE_Y = 760;
  const CAVE_FLOOR_Y = 1170;

  const ROVER_WEPS = {
    M: { code: 'M', name: 'RAPID MACHINE', color: '#ffe44d', cd: 0.10, spd: 640, dmg: 1.15 },
    S: { code: 'S', name: '5-WAY SPREAD',  color: '#ff5522', cd: 0.24, spd: 560, dmg: 1.05 },
    L: { code: 'L', name: 'HYPER LASER',   color: '#ff44ee', cd: 0.26, spd: 860, dmg: 2.35, pierce: 5 },
    F: { code: 'F', name: 'NAPALM FLAME',  color: '#ff7700', cd: 0.18, spd: 440, dmg: 1.45, splash: 46 },
    H: { code: 'H', name: 'HOMING PODS',   color: '#44ff66', cd: 0.28, spd: 420, dmg: 1.65, homing: true },
    T: { code: 'T', name: 'CHAIN TESLA',   color: '#38e8ff', cd: 0.22, spd: 600, dmg: 1.35, chain: 3 }
  };

  const BIOMES = {
    acid:    { name: 'VERDANT BOG',    sky1: '#05140c', sky2: '#0f301b', ground: '#1a4224', cave: '#0d2215', top: '#7dff2b', haz: '#4ce61e', prop: 'shroom' },
    forge:   { name: 'MAGMA CALDERA',  sky1: '#180507', sky2: '#34100c', ground: '#3d1d20', cave: '#220c10', top: '#ff6622', haz: '#ff3300', prop: 'spire' },
    cryo:    { name: 'CRYO TUNDRA',    sky1: '#040e1c', sky2: '#0e2846', ground: '#1e3e66', cave: '#0d1d34', top: '#66f0ff', haz: '#2090ff', prop: 'arch' },
    cyber:   { name: 'NEON MEGACITY',  sky1: '#0c041a', sky2: '#220c3c', ground: '#211540', cave: '#120a26', top: '#ff00cc', haz: '#ff0088', prop: 'tower' },
    void:    { name: 'ABYSSAL TRENCH', sky1: '#080314', sky2: '#1b0b36', ground: '#251546', cave: '#120826', top: '#a855ff', haz: '#7a2eff', prop: 'monolith' },
    citadel: { name: 'SOLAR RUINS',    sky1: '#140e04', sky2: '#2f220b', ground: '#4a3818', cave: '#261c0b', top: '#ffd447', haz: '#ff9900', prop: 'pillar' }
  };

  const MAX_PB = 130, MAX_EB = 130, MAX_PT = 130;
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
        b.life = (opts && opts.life) || 1.4; b.pierce = (opts && opts.pierce) || 0;
        b.splash = (opts && opts.splash) || 0; b.homing = !!(opts && opts.homing);
        b.chain = (opts && opts.chain) || 0; b.kind = (opts && opts.kind) || 'M';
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

  let active = false, paused = false, godMode = false, camX = 0, camY = SURFACE_Y - H * 0.65, tGlobal = 0, shakeT = 0;
  let biome = BIOMES.acid, galaxyId = 'acid', zoneNum = 1;
  let storyMission = null, onFinishCb = null, bossNameOverride = null, bossKind = null, radarIntel = false;
  let bossFx = []; // telegraphed boss hazards: { x, y, w, h, warn, t, vx, col }
  let stickAim = null, slowT = 0, rushT = 0, condT = 0, bolts = [], ghosts = [], ghostT = 0, landT = 0, wasAir = false;
  let mouseDown = false, mouseScreenX = W / 2, mouseScreenY = H / 2, useMouseAim = false;

  let roverDef = null, bonuses = {};
  const rov = {
    x: 100, y: SURFACE_Y - 40, vx: 0, vy: 0, w: 46, h: 32,
    facing: 1, aimAng: 0, onGround: false, jumpsLeft: 2, maxJumps: 2,
    hp: 5, maxHp: 5, shields: 0, invuln: 0,
    wep: 'M', wepLv: 1, fireCd: 0, dashCd: 0, dashTimer: 0,
    artilleryCd: 0, bombs: 2, aaCd: 0, healKillCnt: 0, shdRegenT: 0, lootBuffT: 0
  };

  let platforms = [];   // { x, y, w, h, layer:'sky'|'mid'|'cave' }
  let shafts = [];      // { x, w } open shafts in SURFACE_Y dropping into the Underground Cavern!
  let jumpPads = [];    // { x, y, w, power }
  let liftBeams = [];   // { x, yTop, yBot, w }
  let secretWalls = []; // { x, y, w, h, hp, maxHp }
  let landmarks = [];   // Rich biome scenery props!
  let hazards = [];
  let foes = [], treasures = [], pods = [], pickups = [], arcs = [], popups = [];
  let surfaceBoss = null;
  const bossGateX = WORLD_W - 540;
  let bossTriggered = false, bossDefeated = false;
  let runScore = 0, runCredits = 0, runKills = 0, treasuresFound = 0, artifactsNew = [];

  function addPop(x, y, text, col = '#ffe44d') {
    if (popups.length > 26) popups.shift();
    popups.push({ x, y, text, col, life: 0.95 });
  }

  function earnStar(base) {
    if (DIR.has('swarm')) base *= 1.4;
    const mult = 1 + (bonuses.credit || 0) + (bonuses.rovLoot || 0) + (roverDef && roverDef.id === 'drillrig' ? 0.6 : 0);
    const amt = Math.max(1, Math.round(base * mult));
    runCredits += amt; STORE.addCredits(amt);
    const csEl = document.getElementById('cs-val');
    if (csEl) csEl.textContent = STORE.get().credits.toLocaleString();
    return amt;
  }

  function isInShaft(cx) {
    for (let i = 0; i < shafts.length; i++) if (cx > shafts[i].x && cx < shafts[i].x + shafts[i].w) return true;
    return false;
  }

  function generateWorld(galId, zone) {
    platforms = []; shafts = []; jumpPads = []; liftBeams = []; secretWalls = []; landmarks = [];
    hazards = []; foes = []; treasures = []; pods = []; pickups = []; arcs = []; popups = [];
    for (let i = 0; i < MAX_PB; i++) pbPool[i].active = false;
    for (let i = 0; i < MAX_EB; i++) ebPool[i].active = false;
    for (let i = 0; i < MAX_PT; i++) ptPool[i].active = false;

    const gal = CFG.GALAXIES.find(g => g.id === galId) || CFG.GALAXIES[0];
    const hpScale = 1 + (zone - 1) * 0.35;

    // 1. Rich Environmental Landmarks across the surface & underground!
    for (let x = 140; x < bossGateX; x += 240) {
      landmarks.push({ x, y: SURFACE_Y, h: 60 + ((x * 7) % 85), w: 28 + ((x * 3) % 28), layer: 'surface' });
    }

    // 2. Open Cavern Shafts connecting Surface <-> Underground Deep-Core Caves!
    shafts = [
      { x: 760, w: 120 }, { x: 1620, w: 130 }, { x: 2560, w: 120 }, { x: 3440, w: 130 }
    ];
    // Gravity Lift Beams inside every shaft so vertical traversal is effortless & fun!
    for (const sh of shafts) {
      liftBeams.push({ x: sh.x + sh.w * 0.5 - 20, yTop: SURFACE_Y - 120, yBot: CAVE_FLOOR_Y, w: 40 });
    }

    // 3. Multi-Tiered Vertical Architecture:
    //    - Sky Islands (y = 220..440) reachable via Spring Jump Pads & Sky Lifts!
    //    - Mid Platforms (y = 520..650)
    //    - Underground Crystal Caverns (y = 940..1170) with Secret Cracked Walls!
    for (let x = 340; x < bossGateX - 240; x += 280) {
      if (!isInShaft(x + 60)) {
        const py1 = SURFACE_Y - 125 - ((x * 11) % 40);
        platforms.push({ x, y: py1, w: 150, h: 16, layer: 'mid' });

        // High Sky Island every other sector with a Spring Jump Pad!
        if (((x - 340) / 280) % 2 === 0) {
          const skyY = py1 - 195;
          platforms.push({ x: x + 20, y: skyY, w: 180, h: 18, layer: 'sky' });
          jumpPads.push({ x: x + 55, y: py1 - 10, w: 38, power: 720 });
          treasures.push({ x: x + 110, y: skyY - 26, kind: 'chest', collected: false, val: 70 + zone * 18 });
          // Sky island sentinel drone
          foes.push({ kind: 'drone', sprite: 'enemies/' + gal.enemies[0], x: x + 120, y: skyY - 75, w: 30, h: 26, vx: -85, vy: 0, hp: Math.round(3.5 * hpScale), maxHp: Math.round(3.5 * hpScale), fireCd: 1.4, pts: 200, star: 9, ph: x * 0.01 });
        }
        // Surface Hazard Pits
        if (((x - 340) / 280) % 3 === 1 && !isInShaft(x + 70)) hazards.push({ x: x + 20, w: 110, y: SURFACE_Y });
      }
    }

    // 4. Underground Cavern Platforms, Secret Cracked Walls & Deep Crystal Treasures!
    for (let x = 920; x < 3400; x += 340) {
      platforms.push({ x, y: CAVE_FLOOR_Y - 130, w: 150, h: 16, layer: 'cave' });
      if ((x / 340) % 2 === 0) {
        // Destructible Cracked Secret Wall hiding an underground vault chest!
        secretWalls.push({ x: x + 165, y: CAVE_FLOOR_Y - 96, w: 28, h: 96, hp: 6, maxHp: 6 });
        treasures.push({ x: x + 225, y: CAVE_FLOOR_Y - 30, kind: 'chest', collected: false, val: 95 + zone * 22 });
      }
      // Underground cavern monster
      foes.push({ kind: 'beast', sprite: 'enemies/' + gal.enemies[2], x: x + 60, y: CAVE_FLOOR_Y - 34, w: 32, h: 30, vx: -95, vy: 0, hp: Math.round(5 * hpScale), maxHp: Math.round(5 * hpScale), fireCd: 1.5, jumpCd: 1.1, pts: 260, star: 12, inCave: true });
    }

    // 5. Place 3–5 Ancient Planetary Artifacts across ALL 3 Vertical Layers (Sky, Surface, Underground)!
    const galTreasures = (CFG.TREASURES || []).filter(t => t.galaxy === galId);
    const allTreasures = CFG.TREASURES || [];
    const artSpots = [
      [1120, CAVE_FLOOR_Y - 165], // Underground Deep Core!
      [1960, 280],                // High Floating Sky Island!
      [2880, CAVE_FLOOR_Y - 45],  // Deep Cavern Vault!
      [3520, 320]                 // Upper Sky Ruin!
    ];
    const artCount = Math.min(artSpots.length, 3 + (bonuses.rovExtraTr || 0));
    for (let i = 0; i < artCount; i++) {
      const trPool = galTreasures.length ? galTreasures : allTreasures;
      const trObj = trPool[i % Math.max(1, trPool.length)] || null;
      treasures.push({ x: artSpots[i][0], y: artSpots[i][1], kind: 'artifact', collected: false, val: trObj ? trObj.value : 240, trObj });
    }

    // Secret Teaser Collectible: Subterra Deep Drill hidden in the Underground Cavern!
    treasures.push({ x: 2240, y: CAVE_FLOOR_Y - 36, kind: 'subterra_token', collected: false, val: 200 });

    // 6. Surface Enemies & Contra Flying Weapon Pods!
    for (let x = 440; x < bossGateX - 120; x += 240) {
      if (isInShaft(x + 20)) continue;
      const r = Math.floor(x / 240) % 3;
      if (r === 0) foes.push({ kind: 'bunker', x, y: SURFACE_Y - 36, w: 48, h: 36, vx: 0, vy: 0, hp: Math.round(9 * hpScale), maxHp: Math.round(9 * hpScale), fireCd: 1.0, pts: 350, star: 16 });
      else if (r === 1) foes.push({ kind: 'walker', x, y: SURFACE_Y - 34, w: 36, h: 34, vx: -65, vy: 0, hp: Math.round(5 * hpScale), maxHp: Math.round(5 * hpScale), fireCd: 1.3, pts: 220, star: 10 });
      else foes.push({ kind: 'drone', sprite: 'enemies/' + gal.enemies[1], x, y: SURFACE_Y - 210, w: 30, h: 26, vx: -95, vy: 0, hp: Math.round(3.5 * hpScale), maxHp: Math.round(3.5 * hpScale), fireCd: 1.5, pts: 180, star: 8, ph: x * 0.01 });
    }

    const podWeps = ['S', 'L', 'F', 'H', 'T', 'M'];
    for (let i = 0; i < 6; i++) pods.push({ x: 640 + i * 640, y: SURFACE_Y - 240 - (i % 2) * 90, wep: podWeps[i % podWeps.length], active: true, triggered: false });

    // 7. Boss Arena Platforms + Surface Warden Boss!
    platforms.push({ x: bossGateX + 55,  y: SURFACE_Y - 125, w: 135, h: 16, layer: 'mid' });
    platforms.push({ x: bossGateX + 230, y: SURFACE_Y - 220, w: 135, h: 16, layer: 'sky' });
    jumpPads.push({ x: bossGateX + 105, y: SURFACE_Y - 10, w: 38, power: 680 });

    const bHp = Math.round((175 + zone * 80) * ({ ignis: 1.3, hivemind: 0.85, bastion: 2, aegis: 2.6, artillery: 0.85, warmaster: 0.8 }[bossKind] || 1) * hpMult * (1 + (STORE.get().ascension || 0) * 0.35));
    surfaceBoss = {
      x: WORLD_W - 125, y: SURFACE_Y - 108, w: 110, h: 108,
      hp: bHp, maxHp: bHp, phase: 1, flash: 0, fireCd: 1.2, mortarCd: 2.5, jumpCd: 4.5, vy: 0, dead: false,
      cd: 2.4, st: 'idle', tm: 2, seq: 0, guard: false, buried: false
    };
    bossTriggered = false; bossDefeated = false;
  }

  let hpMult = 1;
  function start(opts) {
    active = true; hpMult = (opts && opts.hpMult) || 1; paused = false; tGlobal = 0; shakeT = 0;
    galaxyId = (opts && opts.galaxyId) || STORE.get().roverGalaxy || 'acid';
    zoneNum = (opts && opts.zone) || 1;
    storyMission = (opts && opts.storyMission) || null;
    onFinishCb = (opts && opts.onFinish) || null;
    bossNameOverride = (opts && opts.bossNameOverride) || null;
    bossKind = (opts && opts.bossKind) || null; radarIntel = !!(opts && opts.radarIntel); bossFx = []; stickAim = null; slowT = 0; rushT = 0; condT = 3; bolts = []; ghosts = [];
    biome = BIOMES[galaxyId] || BIOMES.acid;

    const d = STORE.get();
    roverDef = (CFG.ROVERS || []).find(r => r.id === d.equippedRover) || (CFG.ROVERS || [])[0];
    bonuses = STORE.getSkillTreeBonuses('rover');

    rov.x = 90; rov.y = SURFACE_Y - 40; rov.vx = 0; rov.vy = 0;
    rov.facing = 1; rov.aimAng = 0; rov.onGround = false;
    rov.maxJumps = (roverDef.id === 'hopper' ? 3 : (roverDef.doubleJump ? 2 : 1)) + (bonuses.rovAirJump || 0);
    rov.jumpsLeft = rov.maxJumps;
    rov.maxHp = roverDef.hp + (bonuses.rovHp || 0) + (bonuses.maxHp || 0);
    rov.hp = rov.maxHp;
    rov.shields = (bonuses.rovShield || 0) + (bonuses.addShield || 0) + ((opts && opts.bonusShield) || 0);
    rov.invuln = 1.4;
    rov.wep = (opts && opts.startWepOverride) || (bonuses.rovStartSpread ? 'S' : (roverDef.startWep || 'M'));
    rov.wepLv = Math.max(bonuses.rovStartSpread ? 3 : 1, (opts && opts.startWepLv) || 1);
    rov.fireCd = 0; rov.dashCd = 0; rov.dashTimer = 0; rov.artilleryCd = 0;
    rov.bombs = 2 + (bonuses.rovBombs || 0) + (bonuses.addNova || 0);
    rov.aaCd = 0; rov.healKillCnt = 0; rov.shdRegenT = 0; rov.lootBuffT = 0;

    camX = 0; camY = SURFACE_Y - H * 0.65;
    runScore = 0; runCredits = 0; runKills = 0; treasuresFound = 0; artifactsNew = [];
    generateWorld(galaxyId, zoneNum);

    AUDIO.playSfx('stage_start', 0.85);
    AUDIO.playBgm('bgm_rover_surface', 1.1);
  }

  function stop() { active = false; mouseDown = false; }

  function damageRover(amt = 1) {
    if (godMode || rov.invuln > 0 || rov.dashTimer > 0) return;
    if (rov.shields > 0) {
      rov.shields--; rov.invuln = 0.9 * (1 + (bonuses.invuln || 0)); AUDIO.playSfx('shield', 0.9);
      spawnPt(rov.x + rov.w / 2, rov.y + rov.h / 2, ['#38e8ff', '#fff'], 14);
      addPop(rov.x, rov.y - 14, 'SHIELD ABSORB!', '#38e8ff'); return;
    }
    DIR.hit(); rov.hp -= amt; rov.invuln = 1.25 * (1 + (bonuses.invuln || 0)); shakeT = 0.25;
    AUDIO.playSfx('player_die', 0.8);
    spawnPt(rov.x + rov.w / 2, rov.y + rov.h / 2, ['#ff3355', '#ffe44d', '#fff'], 18);
    if (rov.hp <= 0) finishExpedition(false);
  }

  function triggerOrbitalArtillery() {
    if (rov.artilleryCd > 0) return;
    rov.artilleryCd = Math.max(4.5, 12.0 * (1 - (bonuses.rovSkillCdr || 0) - (bonuses.skillCdr || 0)));
    AUDIO.playSfx('meteor', 0.95); shakeT = 0.35;
    addPop(rov.x + 20, rov.y - 34, 'ORBITAL ARTILLERY!', '#00ffdd');
    for (let k = 0; k < 8; k++) {
      const tx = rov.x + rov.facing * (60 + k * 65);
      spawnPB(tx - 60, rov.y - 380 - k * 25, 90, 620, 6.5 * (1 + (bonuses.rovDmg || 0)), '#00ffdd', { splash: 72, pierce: 2, life: 1.6, kind: 'F' });
    }
  }

  function triggerMegaMortar() {
    if (rov.bombs <= 0) return;
    rov.bombs--; AUDIO.playSfx('nova', 1.0); shakeT = 0.45;
    for (let i = 0; i < MAX_EB; i++) ebPool[i].active = false;
    const dmg = 15 * (1 + (bonuses.rovDmg || 0));
    for (let i = foes.length - 1; i >= 0; i--) if (Math.hypot(foes[i].x - rov.x, foes[i].y - rov.y) < 420) { foes[i].hp -= dmg; spawnPt(foes[i].x, foes[i].y, ['#ff3355', '#ffe44d'], 12); }
    for (let i = secretWalls.length - 1; i >= 0; i--) if (Math.hypot(secretWalls[i].x - rov.x, secretWalls[i].y - rov.y) < 260) secretWalls[i].hp = 0;
    if (bossTriggered && surfaceBoss && !surfaceBoss.dead) { if (!surfaceBoss.buried) { surfaceBoss.hp -= dmg * 1.4; surfaceBoss.flash = 0.15; } }
  }

  // =========================================================
  // 6 BESPOKE SURFACE BOSSES (Echoes of the Past, Soldier beats)
  // =========================================================
  const fxAdd = (x, y, w, h, warn, t, o) => bossFx.push(Object.assign({ x, y, w, h, warn, t, vx: 0, col: '#ff7a1a' }, o));
  const aimAt = (sb, oy = 40) => Math.atan2((rov.y + 14) - (sb.y + oy), (rov.x + 22) - (sb.x + 20));
  function volley(sb, n, spread, sp, oy = 40, r = 6.5) { const a = aimAt(sb, oy); for (let k = 0; k < n; k++) { const q = a + (n > 1 ? (k / (n - 1) - 0.5) * spread : 0); spawnEB(sb.x + 14, sb.y + oy, Math.cos(q) * sp, Math.sin(q) * sp, r); } }

  function bespokeBoss(sb, dt) {
    const rage = sb.phase >= 2 ? 1.35 : 1, homeX = WORLD_W - 140, S = SURFACE_Y;
    const ground = () => { sb.vy += 950 * dt; sb.y += sb.vy * dt; if (sb.y + sb.h >= S) { const land = sb.vy > 260; sb.y = S - sb.h; sb.vy = 0; return land; } return false; };
    sb.cd -= dt; sb.tm -= dt;

    if (bossKind === 'ignis') {            // flame sweeps & lava eruptions
      ground(); sb.x = homeX + Math.sin(tGlobal * 0.9) * 40;
      if (sb.cd <= 0) {
        sb.seq++; sb.cd = 2.5 / rage;
        if (sb.seq % 2) { fxAdd(bossGateX, S - 34, sb.x - bossGateX + 10, 34, 0.9, 0.7, { label: 'JUMP!' }); AUDIO.playSfx('meteor', 0.5); }
        else for (let k = 0; k < 2 + sb.phase; k++) fxAdd(k === 0 ? rov.x : bossGateX + 30 + Math.random() * 380, S - 300, 44, 300, 0.95 + k * 0.18, 0.5, {});
      }
      if (sb.tm <= 0) { sb.tm = 1.6 / rage; volley(sb, 2 + sb.phase, 0.6, 235); }
    } else if (bossKind === 'hivemind') {  // ground dive, acid pods, brood
      if (sb.st === 'idle') {
        ground(); sb.x += (homeX - 40 + Math.sin(tGlobal) * 60 - sb.x) * Math.min(1, dt * 2);
        if (sb.cd <= 0) { sb.cd = 1.5 / rage; for (let k = 0; k < 2 + sb.phase; k++) spawnEB(sb.x + 30, sb.y + 12, -120 - k * 95, -380 + k * 30, 7.5); AUDIO.playSfx('acid', 0.6); }
        if (sb.tm <= 0) { sb.st = 'dive'; sb.tm = 0.6; AUDIO.playSfx('drill_rumble', 0.8); }
      } else if (sb.st === 'dive') { sb.y += 320 * dt; if (sb.tm <= 0) { sb.st = 'under'; sb.buried = true; sb.tm = 1.5 / rage; } }
      else if (sb.st === 'under') {
        const tx = Math.max(bossGateX + 20, Math.min(WORLD_W - 130, rov.x - 30)); sb.x += Math.max(-300 * dt, Math.min(300 * dt, tx - sb.x)); sb.y = S + 40;
        if (Math.random() < dt * 30) spawnPt(sb.x + 55, S, ['#7dff2b', '#2c7a18'], 2, 90);
        if (sb.tm <= 0) { sb.st = 'rise'; sb.tm = 0.55; fxAdd(sb.x - 6, S - 60, 122, 60, 0.55, 0.15, { col: '#7dff2b' }); }
      } else if (sb.st === 'rise') {
        if (sb.tm <= 0) { sb.buried = false; sb.st = 'idle'; sb.y = S - sb.h; sb.vy = -330; sb.tm = 4.6 / rage; shakeT = 0.3; AUDIO.playSfx('bunker_break', 0.9); for (let k = 0; k < 8; k++) spawnEB(sb.x + 55, sb.y + 50, Math.cos(Math.PI + k / 7 * Math.PI) * 230, Math.sin(Math.PI + k / 7 * Math.PI) * 230, 6);
          if (foes.length < 40 && sb.phase === 2) foes.push({ kind: 'drone', sprite: 'enemies/swarm_unit', x: sb.x, y: S - 230, w: 28, h: 24, vx: -90, vy: 0, hp: 3, maxHp: 3, fireCd: 1.6, pts: 150, star: 5, ph: tGlobal }); }
      }
    } else if (bossKind === 'bastion') {   // riot shield + turret barrage
      ground(); sb.x = homeX + Math.sin(tGlobal * 0.7) * 34;
      if (sb.st === 'idle') { sb.guard = true; if (sb.cd <= 0) { sb.cd = 1.7 / rage; volley(sb, 1, 0, 300); } if (sb.tm <= 0) { sb.st = 'barrage'; sb.guard = false; sb.tm = 3.0; sb.cd = 0.5; addPop(sb.x, sb.y - 20, 'SHIELD DOWN!', '#44ff66'); AUDIO.playSfx('boss_crack', 0.6); } }
      else { if (sb.cd <= 0) { sb.cd = 0.24 / rage; sb.seq++; const a = Math.PI + 0.15 + Math.sin(sb.seq * 0.42) * 0.55; spawnEB(sb.x + 10, sb.y + 44, Math.cos(a) * 270, Math.sin(a) * 270 - 30, 6); AUDIO.playSfx('shoot', 0.35); } if (sb.tm <= 0) { sb.st = 'idle'; sb.tm = 3.6 / rage; sb.cd = 0.8; } }
    } else if (bossKind === 'aegis') {     // moving laser walls with a gap + missile pods
      ground(); sb.x = homeX + Math.sin(tGlobal * 0.8) * 26;
      if (sb.tm <= 0) {
        sb.tm = 3.4 / rage; const gapTop = S - (Math.random() < 0.5 ? 118 : 250), g = 112;
        fxAdd(sb.x - 20, S - 520, 14, gapTop - (S - 520), 0.5, 4.2, { vx: -165 * (sb.phase === 2 ? 1.2 : 1), col: '#00ffdd', wall: 1 });
        if (gapTop + g < S - 4) fxAdd(sb.x - 20, gapTop + g, 14, S - gapTop - g, 0.5, 4.2, { vx: -165 * (sb.phase === 2 ? 1.2 : 1), col: '#00ffdd', wall: 1 });
        AUDIO.playSfx('laser', 0.6);
      }
      if (sb.cd <= 0) { sb.cd = 2.2 / rage; for (let k = 0; k < 2 + sb.phase; k++) spawnEB(sb.x + 40, sb.y + 6, -90 - k * 90, -430, 7.2); AUDIO.playSfx('missile', 0.6); }
    } else if (bossKind === 'artillery') { // long-range bombardment telegraphs
      ground(); sb.x = homeX + 12;
      if (sb.cd <= 0) {
        sb.seq++; sb.cd = 3.0 / rage; const n = 4 + sb.phase, w = 46;
        if (sb.seq % 2) for (let k = 0; k < n; k++) fxAdd(bossGateX + 16 + k * 74, S - 480, w, 480, 0.9 + k * 0.16, 0.32, { col: '#ffd447' });
        else for (let k = 0; k < 3; k++) fxAdd(rov.x - 10 + (k - 1) * 104, S - 480, w, 480, 1.05, 0.32, { col: '#ffd447' });
        AUDIO.playSfx('rover_ping', 0.7);
      }
      if (sb.tm <= 0) { sb.tm = 1.9 / rage; volley(sb, sb.phase === 2 ? 3 : 2, 0.35, 215, 34); }
    } else if (bossKind === 'warmaster') { // 3-phase finale: remixes the whole war
      const land = ground(); sb.x = homeX - 10 + Math.sin(tGlobal * (0.8 + sb.phase * 0.25)) * 50;
      if (land) { shakeT = 0.4; AUDIO.playSfx('rock_fall', 0.8); fxAdd(bossGateX, S - 28, sb.x - bossGateX, 28, 0.12, 0.35, { col: '#ff2a4a' }); }
      if (sb.tm <= 0) { sb.vy = -520; sb.tm = (sb.phase === 3 ? 3.0 : 4.4); addPop(sb.x, sb.y - 16, 'SHOCKWAVE!', '#ff3355'); }
      if (sb.cd <= 0) {
        sb.seq++; sb.cd = 1.9 / rage;
        if (sb.phase === 1 || sb.seq % 3 === 0) volley(sb, 5, 0.9, 250);
        else if (sb.seq % 3 === 1) for (let k = 0; k < 3; k++) fxAdd(rov.x + (k - 1) * 112, S - 480, 42, 480, 1.0, 0.32, { col: '#ffd447' });
        else if (sb.phase === 3) { fxAdd(sb.x - 20, S - 520, 14, 520 - 128, 0.5, 4, { vx: -190, col: '#00ffdd', wall: 1 }); }
        else for (let k = 0; k < 4; k++) spawnEB(sb.x + 40, sb.y + 8, -110 - k * 85, -400, 7.2);
        AUDIO.playSfx('boss_hit', 0.4);
      }
    }
    // Hazards
    for (let i = bossFx.length - 1; i >= 0; i--) {
      const h = bossFx[i];
      if (h.warn > 0) { h.warn -= dt; if (h.warn <= 0 && !h.wall) AUDIO.playSfx('meteor', 0.45); continue; }
      h.t -= dt; h.x += h.vx * dt;
      if (rov.x + rov.w - 5 > h.x && rov.x + 5 < h.x + h.w && rov.y + rov.h - 3 > h.y && rov.y + 3 < h.y + h.h) { damageRover(1); if (!active) return; }
      if (h.t <= 0 || h.x + h.w < bossGateX - 20) bossFx.splice(i, 1);
    }
    if (!sb.buried && rov.x + rov.w > sb.x + 14 && rov.x < sb.x + sb.w - 14 && rov.y + rov.h > sb.y + 14 && rov.y < sb.y + sb.h) damageRover(1);
  }

  const BOSS_TIPS = { ignis: 'JUMP THE FLAME SWEEP. STEP OUT OF THE GLOWING COLUMNS.', hivemind: 'WHEN IT BURROWS, KEEP MOVING. IT SURFACES UNDER YOU.', bastion: 'FIRE OVER THE SHIELD, OR WAIT FOR THE BARRAGE.', aegis: 'LASER WALLS HAVE A GAP. JUMP THROUGH IT!', artillery: 'YELLOW COLUMNS MEAN INCOMING SHELLS.', warmaster: 'THREE PHASES. JUMP THE SHOCKWAVES!' };
  // ---------------- BATTLEFIELD CONDITIONS & SQUAD LINK ----------------
  function updateCondition(dt) {
    if ((ghostT -= dt) <= 0 && (rov.dashTimer > 0 || rushT > 0)) { ghostT = 0.035; ghosts.push({ x: rov.x, y: rov.y, f: rov.facing, a: 0.5 }); } for (let i = ghosts.length - 1; i >= 0; i--) if ((ghosts[i].a -= dt * 2.4) <= 0) ghosts.splice(i, 1);
    if (landT > 0) landT -= dt; if (rov.onGround && wasAir) { landT = 0.16; spawnPt(rov.x + rov.w / 2, rov.y + rov.h, [biome.top, '#a8b8d8'], 6, 120); } wasAir = !rov.onGround;
    condT -= dt;
    if (DIR.has('lightning') && condT <= 0) { condT = 2.3 + Math.random() * 1.6; for (let k = 0; k < 2; k++) bolts.push({ x: k ? camX + Math.random() * W : rov.x + rov.w / 2 + (Math.random() - 0.5) * 60, warn: 0.95 + k * 0.2, t: 0.22 }); }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i]; if (b.warn > 0) { b.warn -= dt; if (b.warn <= 0) { AUDIO.playSfx('thunder', 0.6); shakeT = Math.max(shakeT, 0.18); if (rov.y < SURFACE_Y && Math.abs(rov.x + rov.w / 2 - b.x) < 30) { damageRover(1); if (!active) return; } for (const f of foes) if (Math.abs(f.x + f.w / 2 - b.x) < 44 && !f.inCave) f.hp -= 12; if (bossTriggered && surfaceBoss && !surfaceBoss.dead && Math.abs(surfaceBoss.x + 55 - b.x) < 60) surfaceBoss.hp -= 12; } continue; }
      if ((b.t -= dt) <= 0) bolts.splice(i, 1);
    }
    if (DIR.has('supply') && condT <= 0) { condT = 13; const w = ['S', 'L', 'F', 'H', 'T'][(Math.random() * 5) | 0]; pods.push({ x: camX + W + 20, y: Math.max(120, rov.y - 90), wep: w, active: true, triggered: true }); addPop(rov.x, rov.y - 50, 'SUPPLY DROP INBOUND!', '#44ff66'); AUDIO.playSfx('rover_ping', 0.7); }
    if (DIR.has('swarm') && condT <= 0) { condT = 2.6; if (foes.length < 46) foes.push({ kind: 'drone', sprite: 'enemies/swarm_unit', x: camX + W + 30, y: camY + 90 + Math.random() * 260, w: 28, h: 24, vx: -120, vy: 0, hp: 2.5, maxHp: 2.5, fireCd: 1.8, pts: 180, star: 15, ph: tGlobal }); }
    if (DIR.has('blizzard')) for (let i = 0; i < MAX_EB; i++) if (ebPool[i].active) ebPool[i].vy -= 90 * dt;
  }
  function drawCondition(ctx, cx, cy) {
    for (const b of bolts) { const x = b.x - cx, y = SURFACE_Y - cy; if (b.warn > 0) { ctx.fillStyle = `rgba(159,216,255,${0.12 + 0.12 * Math.sin(tGlobal * 22)})`; ctx.fillRect(x - 26, 0, 52, y); ctx.fillStyle = '#9fd8ff'; ctx.fillRect(x - 26, y - 4, 52, 4); } else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, -10); for (let k = 1; k <= 7; k++) ctx.lineTo(x + (k === 7 ? 0 : (Math.random() - 0.5) * 46), y * k / 7); ctx.stroke(); ctx.strokeStyle = '#38a8ff'; ctx.lineWidth = 2; ctx.stroke(); } }
    if (DIR.has('blizzard')) { ctx.fillStyle = 'rgba(230,246,255,0.7)'; for (let i = 0; i < 60; i++) ctx.fillRect(W - ((i * 67 + tGlobal * (260 + i % 5 * 60)) % (W + 20)), (i * 83 + tGlobal * 70) % H, 7 + i % 4 * 3, 1.6); }
    if (DIR.has('lightning')) { ctx.strokeStyle = 'rgba(160,200,255,0.28)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 46; i++) { const x = (i * 71 - tGlobal * 90) % W, y = (i * 113 + tGlobal * 760) % H; ctx.moveTo((x + W) % W, y); ctx.lineTo((x + W) % W - 4, y + 15); } ctx.stroke(); }
    if (DIR.has('lowgrav')) { ctx.fillStyle = 'rgba(192,112,255,0.45)'; for (let i = 0; i < 26; i++) ctx.fillRect((i * 97 + Math.sin(tGlobal + i) * 18) % W, H - ((i * 61 + tGlobal * (18 + i % 4 * 9)) % H), 3, 3); }
    for (const g of ghosts) { ctx.globalAlpha = g.a; ctx.save(); ctx.translate(g.x - cx + rov.w / 2, g.y - cy + rov.h / 2); if (g.f < 0) ctx.scale(-1, 1); ctx.drawImage(SPR.getSprite(roverDef.sprite), -rov.w / 2, -rov.h / 2, rov.w, rov.h); ctx.restore(); } ctx.globalAlpha = 1;
  }
  const assist = {
    strike: (p) => { for (const f of foes) if (Math.abs(f.x - rov.x) < W && Math.abs(f.y - rov.y) < H) { f.hp -= 26 * p; spawnPt(f.x + f.w / 2, f.y + f.h / 2, ['#ff3355', '#ffd447'], 8); } if (bossTriggered && surfaceBoss && !surfaceBoss.dead && !surfaceBoss.buried) { surfaceBoss.hp -= surfaceBoss.maxHp * 0.09 * p; surfaceBoss.flash = 0.2; } shakeT = 0.5; },
    clear: () => { for (let i = 0; i < MAX_EB; i++) ebPool[i].active = false; }, guard: (n) => { rov.shields = Math.min(8, rov.shields + n); rov.hp = Math.min(rov.maxHp, rov.hp + 1); }, rush: (s) => { rushT = s; }, slow: (s) => { slowT = s; }
  };

  function finishExpedition(victory) {
    active = false;
    const d = STORE.get();
    if (runScore > d.highScore) d.highScore = runScore;
    if (victory) { d.stats.roverClears = (d.stats.roverClears || 0) + 1; AUDIO.playSfx('extract', 1.0); }
    const xp = Math.round(runScore / 20 + runKills * 12 + treasuresFound * 85 + (victory ? 450 : 0));
    const rankRes = STORE.addXp(xp); STORE.save();
    if (onFinishCb) onFinishCb({
      victory, score: runScore, creditsEarned: runCredits, xpEarned: xp,
      kills: runKills, treasuresFound, artifactsNew, zoneNum, biomeName: biome.name, storyMission, rankResult: rankRes
    });
  }

  function fireRover() {
    const wDef = ROVER_WEPS[rov.wep] || ROVER_WEPS.M;
    const rofM = 1 + (bonuses.rovRof || 0) + (bonuses.rof || 0) + (rov.lootBuffT > 0 ? 0.55 : 0);
    rov.fireCd = Math.max(0.055, wDef.cd / rofM);
    const dmgM = (1 + (bonuses.rovDmg || 0) + (bonuses.dmg || 0)) * (1 + (rov.wepLv - 1) * 0.25);

    const mx = rov.x + rov.w * 0.5 + Math.cos(rov.aimAng) * 20;
    const my = rov.y + 10 + Math.sin(rov.aimAng) * 14;
    AUDIO.playSfx(wDef.code === 'L' ? 'laser' : (wDef.code === 'S' ? 'spread' : (wDef.code === 'T' ? 'tesla' : (wDef.code === 'H' ? 'missile' : 'shoot'))), 0.44);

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
    if (rov.lootBuffT > 0) rov.lootBuffT = Math.max(0, rov.lootBuffT - dt);

    if (bonuses.rovShdRegen && (rov.shdRegenT += dt) >= 18) { rov.shdRegenT = 0; if (rov.shields < 6) rov.shields++; }

    const moveSpd = roverDef.speed * (1 + (bonuses.rovSpd || 0) + (bonuses.speed || 0)) * (rushT > 0 ? 1.5 : 1) * (DIR.has('blizzard') ? 0.86 : 1);
    const wdt = dt * (slowT > 0 ? 0.28 : 1); if (slowT > 0) slowT -= dt; if (rushT > 0) { rushT -= dt; rov.invuln = Math.max(rov.invuln, 0.1); }
    updateCondition(dt); if (!active) return;
    const left = keys['a'] || keys['arrowleft'], right = keys['d'] || keys['arrowright'];
    const upAim = keys['w'] || keys['arrowup'], downAim = keys['s'] || keys['arrowdown'];

    const split = STORE.get().settings.roverSplitJump; // W/Up only aims; K jumps
    if (rov.dashTimer > 0) { rov.vx = rov.facing * moveSpd * 2.45; rov.vy = 0; }
    else {
      rov.vx = 0;
      if (left)  { rov.vx = -moveSpd; rov.facing = -1; }
      if (right) { rov.vx =  moveSpd; rov.facing =  1; }
      const grav = (bonuses.rovGlide && rov.vy > 0 && ((!split && (keys['w'] || keys['arrowup'])) || keys['k'])) ? 380 : (DIR.has('lowgrav') ? 640 : 1220);
      rov.vy += grav * dt;
    }

    // Jump / Double / Triple Jump!
    if ((!split && (wasJustPressed('w') || wasJustPressed('arrowup'))) || wasJustPressed('k')) {
      if (rov.jumpsLeft > 0) {
        rov.vy = -roverDef.jump * (1 + (bonuses.rovJump || 0));
        rov.jumpsLeft--; rov.onGround = false;
        AUDIO.playSfx('rover_jump', 0.65);
        spawnPt(rov.x + rov.w / 2, rov.y + rov.h, ['#00ffdd', '#ffe44d'], 7, 110);
      }
    }
    if ((wasJustPressed('shift') || wasJustPressed('l')) && rov.dashCd <= 0) {
      rov.dashTimer = 0.22; rov.dashCd = Math.max(0.5, 1.35 * (1 - (bonuses.rovDash || 0)));
      AUDIO.playSfx('rover_dash', 0.75);
      spawnPt(rov.x + rov.w / 2, rov.y + rov.h / 2, ['#00ffdd', '#fff'], 10, 140);
      if (bonuses.rovDashBoom) spawnPB(rov.x + rov.w / 2, rov.y + rov.h / 2, 0, 0, 4, '#ff7700', { splash: 65, life: 0.08, kind: 'F' });
    }
    if (wasJustPressed('e') || wasJustPressed('q')) triggerOrbitalArtillery();
    if (wasJustPressed('b')) triggerMegaMortar();

    if (left || right || upAim || downAim) useMouseAim = false;
    if (stickAim !== null) { rov.aimAng = stickAim; rov.facing = Math.cos(stickAim) >= 0 ? 1 : -1; }
    else if (useMouseAim && mouseDown) {
      rov.aimAng = Math.atan2((mouseScreenY + camY) - (rov.y + 10), (mouseScreenX + camX) - (rov.x + rov.w / 2));
      rov.facing = Math.cos(rov.aimAng) >= 0 ? 1 : -1;
    } else {
      let ax = (right ? 1 : (left ? -1 : 0));
      let ay = (upAim && (split || !rov.onGround) ? -1 : (keys['i'] ? -1 : (downAim && !rov.onGround ? 1 : 0)));
      if (upAim && (left || right)) ay = -0.85;
      else if (upAim && !left && !right) { ax = 0; ay = -1; }
      if (ax === 0 && ay === 0) ax = rov.facing;
      rov.aimAng = Math.atan2(ay, ax);
    }

    // Gravity Lift Beams (Vertical Elevation between Underground <-> Surface <-> Sky!)
    const rcx = rov.x + rov.w * 0.5, rcy = rov.y + rov.h * 0.5;
    for (const lb of liftBeams) {
      if (rcx > lb.x && rcx < lb.x + lb.w && rcy >= lb.yTop && rcy <= lb.yBot) {
        if (!downAim) { rov.vy = Math.max(-360, rov.vy - 1850 * dt); rov.jumpsLeft = rov.maxJumps; }
      }
    }

    const prevBottom = rov.y + rov.h;
    rov.x += rov.vx * dt; rov.y += rov.vy * dt;
    if (rov.onGround && Math.abs(rov.vx) > 40 && Math.random() < dt * 16) spawnPt(rov.x + (rov.facing > 0 ? 6 : rov.w - 6), rov.y + rov.h - 2, [biome.top, '#a8b8d8'], 1, 55);

    // Block against unbroken Secret Walls
    for (const sw of secretWalls) {
      if (rov.x + rov.w > sw.x && rov.x < sw.x + sw.w && rov.y + rov.h > sw.y && rov.y < sw.y + sw.h) {
        if (rov.vx > 0) rov.x = sw.x - rov.w; else if (rov.vx < 0) rov.x = sw.x + sw.w;
      }
    }

    const minX = bossTriggered ? bossGateX + 8 : 16;
    rov.x = Math.max(minX, Math.min(WORLD_W - rov.w - 16, rov.x));
    rov.y = Math.max(40, rov.y);

    rov.onGround = false;
    // Spring Jump Pads!
    for (const jp of jumpPads) {
      if (rov.vy >= 0 && rov.x + rov.w > jp.x && rov.x < jp.x + jp.w && prevBottom <= jp.y + 12 && rov.y + rov.h >= jp.y - 4) {
        rov.vy = -jp.power * (1 + (bonuses.rovPadBoost || 0));
        rov.jumpsLeft = rov.maxJumps;
        AUDIO.playSfx('rover_jump', 0.9);
        spawnPt(jp.x + jp.w / 2, jp.y, ['#00ffdd', '#ffe038', '#fff'], 14, 180);
      }
    }

    // One-Way Platforms
    if (rov.vy >= 0 && !downAim) {
      for (const pl of platforms) {
        if (rov.x + rov.w - 6 > pl.x && rov.x + 6 < pl.x + pl.w && prevBottom <= pl.y + 10 && rov.y + rov.h >= pl.y) {
          rov.y = pl.y - rov.h; rov.vy = 0; rov.onGround = true; rov.jumpsLeft = rov.maxJumps; break;
        }
      }
    }

    // Surface Floor (with Open Cavern Shafts dropping Underground!)
    if (!isInShaft(rov.x + rov.w * 0.5) && prevBottom <= SURFACE_Y + 12 && rov.y + rov.h >= SURFACE_Y && rov.vy >= 0) {
      rov.y = SURFACE_Y - rov.h; rov.vy = 0; rov.onGround = true; rov.jumpsLeft = rov.maxJumps;
      if (roverDef.id !== 'apex' && !bonuses.rovHazImm) {
        for (const hz of hazards) if (rov.x + rov.w * 0.5 > hz.x && rov.x + rov.w * 0.5 < hz.x + hz.w) { damageRover(bonuses.rovHazRes ? 0.5 : 1); rov.vy = -340; }
      }
    }

    // Underground Deep-Core Cavern Floor!
    if (rov.y + rov.h >= CAVE_FLOOR_Y) {
      rov.y = CAVE_FLOOR_Y - rov.h; rov.vy = 0; rov.onGround = true; rov.jumpsLeft = rov.maxJumps;
    }

    // 2D Smooth Camera (Horizontal + Vertical!)
    const targetCamX = bossTriggered ? bossGateX : Math.max(0, Math.min(WORLD_W - W, rov.x - W * 0.35 + rov.facing * 45));
    const targetCamY = bossTriggered ? Math.max(0, Math.min(SURFACE_Y - H * 0.66, rov.y - H * 0.50)) : Math.max(0, Math.min(WORLD_H - H, rov.y - H * 0.56));
    camX += (targetCamX - camX) * Math.min(1, dt * 6.8);
    camY += (targetCamY - camY) * Math.min(1, dt * 6.0);

    if (!bossTriggered && rov.x > bossGateX + 40 && rov.y < SURFACE_Y + 20) {
      bossTriggered = true;
      AUDIO.playSfx('boss_warn', 1.0); AUDIO.playBgm('bgm_rover_boss', 1.15);
      FX.bossCard({ name: bossNameOverride || 'SURFACE WARDEN', sub: BOSS_TIPS[bossKind] || 'KEEP MOVING AND SHOOT THE CORE!', color: biome.top, sprite: bossKind ? 'rovers/boss_' + bossKind : 'rovers/surface_boss' }); rov.invuln = Math.max(rov.invuln, 2);
    }

    if ((keys[' '] || keys['j'] || keys['z'] || mouseDown || stickAim !== null) && rov.fireCd <= 0) fireRover();

    if ((bonuses.rovAutoAA || roverDef.id === 'crawler') && (rov.aaCd -= dt) <= 0) {
      const air = foes.find(f => f.kind === 'drone' && Math.hypot(f.x - rov.x, f.y - rov.y) < 340);
      if (air) { rov.aaCd = 0.62; const a = Math.atan2(air.y - rov.y, air.x - rov.x); spawnPB(rov.x + rov.w / 2, rov.y, Math.cos(a) * 620, Math.sin(a) * 620, 1.6, '#00ffdd', { kind: 'T', chain: 2 }); }
    }

    // Player Bullets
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
      if (b.x < camX - 60 || b.x > camX + W + 60 || b.y < camY - 60 || b.y > camY + H + 60) { b.active = false; continue; }

      // Hit Destructible Secret Walls!
      for (let k = secretWalls.length - 1; k >= 0; k--) {
        const sw = secretWalls[k];
        if (b.x > sw.x && b.x < sw.x + sw.w && b.y > sw.y && b.y < sw.y + sw.h) {
          sw.hp -= b.dmg * (1 + (bonuses.rovBunker || 0)); b.active = false;
          AUDIO.playSfx('hit', 0.5);
          if (sw.hp <= 0) {
            AUDIO.playSfx('bunker_break', 0.9);
            spawnPt(sw.x + sw.w / 2, sw.y + sw.h / 2, ['#ffaa22', '#00ffdd', '#fff'], 18, 200);
            if (bonuses.rovWallLoot) { earnStar(60); addPop(sw.x, sw.y, 'SECRET VAULT +60✦!', '#ffd447'); }
            else addPop(sw.x, sw.y, 'SECRET VAULT OPENED!', '#00ffdd');
            secretWalls.splice(k, 1);
          }
          break;
        }
      }
      if (!b.active) continue;

      for (const pd of pods) {
        if (!pd.active || !pd.triggered) continue;
        if (Math.abs(b.x - pd.x) < 22 && Math.abs(b.y - pd.y) < 22) {
          pd.active = false; b.active = false; AUDIO.playSfx('kill_hi', 0.8);
          spawnPt(pd.x, pd.y, ['#ff3355', '#ffe44d', '#fff'], 14);
          pickups.push({ x: pd.x, y: pd.y, vy: -120, wep: pd.wep }); break;
        }
      }
      if (!b.active) continue;

      for (let k = foes.length - 1; k >= 0; k--) {
        const f = foes[k];
        if (b.x > f.x - 4 && b.x < f.x + f.w + 4 && b.y > f.y - 4 && b.y < f.y + f.h + 4) {
          const d = b.dmg * (f.kind === 'bunker' ? (1 + (bonuses.rovBunker || 0) + (roverDef.id === 'drillrig' ? 0.8 : 0)) : 1);
          f.hp -= d; AUDIO.playSfx('hit', 0.45);
          if (b.splash > 0) { spawnPt(b.x, b.y, ['#ff7700', '#ffe44d'], 9); for (const f2 of foes) if (f2 !== f && Math.hypot(f2.x - b.x, f2.y - b.y) < b.splash) f2.hp -= d * 0.65; }
          if (b.chain > 0) { const nb = foes.find(f2 => f2 !== f && Math.hypot(f2.x - f.x, f2.y - f.y) < 170); if (nb) { nb.hp -= d * 0.7; arcs.push({ x1: f.x + f.w / 2, y1: f.y + f.h / 2, x2: nb.x + nb.w / 2, y2: nb.y + nb.h / 2, life: 0.14 }); } }
          if (b.pierce > 0) b.pierce--; else b.active = false;
          break;
        }
      }
      if (!b.active) continue;

      if (bossTriggered && surfaceBoss && !surfaceBoss.dead) {
        const sb = surfaceBoss;
        if (!sb.buried && b.x > sb.x && b.x < sb.x + sb.w && b.y > sb.y && b.y < sb.y + sb.h) {
          // Bastion's riot shield blocks frontal fire: jump and shoot down over it, or wait for the barrage
          if (sb.guard && b.y > sb.y + 30 && b.vx > 0) { b.active = false; AUDIO.playSfx('shield', 0.35); spawnPt(b.x, b.y, ['#c8e6ff'], 3); continue; }
          sb.hp -= b.dmg * (1 + (bonuses.bossDmg || 0)); sb.flash = 0.08; DIR.style(1.1);
          AUDIO.playSfx('boss_hit', 0.5);
          if (b.splash > 0) spawnPt(b.x, b.y, ['#ff7700', '#ffe44d'], 8);
          if (b.pierce > 0) b.pierce--; else b.active = false;
        }
      }
    }

    for (const pd of pods) {
      if (!pd.active) continue;
      if (!pd.triggered && rov.x > pd.x - 420) { pd.triggered = true; pd.x = camX + W + 30; }
      if (pd.triggered) { pd.x -= (bonuses.rovPodBonus ? 95 : 135) * dt; pd.y += Math.sin(tGlobal * 4.5) * 42 * dt; if (pd.x < camX - 60) pd.active = false; }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i]; pk.vy += 650 * dt; pk.y += pk.vy * dt;
      if (pk.y > SURFACE_Y - 16) { pk.y = SURFACE_Y - 16; pk.vy = 0; }
      if (Math.hypot(pk.x - (rov.x + rov.w / 2), pk.y - (rov.y + rov.h / 2)) < 34) {
        AUDIO.playSfx('powerup', 0.9);
        if (pk.wep === 'MED') { rov.hp = Math.min(rov.maxHp, rov.hp + 2); addPop(rov.x, rov.y - 20, '+2 HP REPAIR!', '#44ff66'); }
        else {
          if (rov.wep === pk.wep) rov.wepLv = Math.min(5, rov.wepLv + 1 + (bonuses.rovPodBonus ? 1 : 0));
          else { rov.wep = pk.wep; rov.wepLv = bonuses.rovPodBonus ? 2 : 1; }
          const wd = ROVER_WEPS[pk.wep]; addPop(rov.x, rov.y - 24, `[${wd.code}] ${wd.name} LV.${rov.wepLv}!`, wd.color);
        }
        pickups.splice(i, 1);
      }
    }

    // Treasures, Artifacts & Secret Subterra Token!
    for (const tr of treasures) {
      if (tr.collected) continue;
      if (Math.hypot(tr.x - (rov.x + rov.w / 2), tr.y - (rov.y + rov.h / 2)) < 36) {
        tr.collected = true; treasuresFound++; DIR.style(24); FX.shock(tr.x - camX, tr.y - camY, '#ffd447', 70, 0.4);
        if (bonuses.rovLootBuff) rov.lootBuffT = 5.0;
        const got = earnStar(tr.val); runScore += tr.val * 10;
        const d = STORE.get(); d.stats.treasuresCollected = (d.stats.treasuresCollected || 0) + 1;
        if (tr.kind === 'subterra_token') {
          AUDIO.playSfx('drill_rumble', 1.0);
          addPop(tr.x, tr.y - 22, `⛏ SUBTERRA DRILL SIGNAL FOUND! +${got}✦`, '#ff9922');
        } else if (tr.kind === 'artifact' && tr.trObj) {
          AUDIO.playSfx('treasure', 0.95);
          if (!d.ownedTreasures) d.ownedTreasures = [];
          if (!d.ownedTreasures.includes(tr.trObj.id)) { d.ownedTreasures.push(tr.trObj.id); artifactsNew.push(tr.trObj); addPop(tr.x, tr.y - 22, `★ ARTIFACT: ${tr.trObj.name}!`, '#00ffdd'); }
          else addPop(tr.x, tr.y - 18, `ARTIFACT +${got} ✦`, '#ffd447');
        } else { AUDIO.playSfx('treasure', 0.9); addPop(tr.x, tr.y - 18, `CHEST +${got} ✦`, '#ffd447'); }
        spawnPt(tr.x, tr.y, ['#ffd447', '#00ffdd', '#fff'], 18, 190); STORE.save();
      }
    }

    { const dt = wdt; // Time Hack slows the enemy side only
    // Enemies
    for (let i = foes.length - 1; i >= 0; i--) {
      const f = foes[i];
      if (f.hp <= 0) {
        DIR.style(f.kind === 'bunker' ? 26 : 15); runKills++; { const d = STORE.get(); d.stats.totalKills = (d.stats.totalKills || 0) + 1; } runScore += f.pts; earnStar(f.star);
        if (bonuses.rovHealKills && ++rov.healKillCnt >= 15) { rov.healKillCnt = 0; rov.hp = Math.min(rov.maxHp, rov.hp + 1); addPop(rov.x, rov.y - 20, '+1 HP FIELD REPAIR!', '#44ff66'); }
        AUDIO.playSfx(f.kind === 'bunker' ? 'bunker_break' : 'kill', 0.7);
        spawnPt(f.x + f.w / 2, f.y + f.h / 2, ['#ff3355', '#ffe44d', biome.top], 14, 190);
        if (f.kind === 'bunker' && Math.random() < 0.45) pickups.push({ x: f.x + 20, y: f.y, vy: -140, wep: 'MED' });
        foes.splice(i, 1); continue;
      }
      if (Math.abs(f.x - rov.x) > W * 1.15 || Math.abs(f.y - rov.y) > H * 1.1) continue;
      const floorY = f.inCave ? CAVE_FLOOR_Y : SURFACE_Y;
      if (f.kind === 'walker') { f.x += f.vx * dt; if (Math.random() < dt * 0.6) f.vx *= -1; }
      else if (f.kind === 'drone') { f.x += f.vx * dt; f.y += Math.sin(tGlobal * 4 + f.ph) * 52 * dt; if (f.x < camX - 40) f.x = camX + W + 40; }
      else if (f.kind === 'beast') { f.vy += 900 * dt; f.x += Math.sign(rov.x - f.x) * 95 * dt; f.y += f.vy * dt; if (f.y + f.h >= floorY) { f.y = floorY - f.h; f.vy = 0; if ((f.jumpCd -= dt) <= 0) { f.vy = -420; f.jumpCd = 1.4 + Math.random(); } } }
      if ((f.fireCd -= dt) <= 0) { f.fireCd = f.kind === 'bunker' ? 1.5 : 1.9; const a = Math.atan2((rov.y + 12) - (f.y + f.h / 2), (rov.x + 20) - (f.x + f.w / 2)); spawnEB(f.x + f.w / 2, f.y + f.h / 2, Math.cos(a) * 240, Math.sin(a) * 240); }
      if (rov.x < f.x + f.w && rov.x + rov.w > f.x && rov.y < f.y + f.h && rov.y + rov.h > f.y) {
        if (rov.dashTimer > 0 && (roverDef.id === 'goliath' || bonuses.rovDashRam)) { f.hp = 0; shakeT = 0.14; } else damageRover(1);
      }
    }

    // Surface Boss
    if (bossTriggered && surfaceBoss && !surfaceBoss.dead) {
      const sb = surfaceBoss; if (sb.flash > 0) sb.flash -= dt;
      sb.phase = bossKind === 'warmaster' ? (sb.hp <= sb.maxHp * 0.33 ? 3 : (sb.hp <= sb.maxHp * 0.67 ? 2 : 1)) : (sb.hp <= sb.maxHp * 0.45 ? 2 : 1);
      if (bossKind) { bespokeBoss(sb, dt); if (!active) return; } else {
      sb.vy += 950 * dt; sb.y += sb.vy * dt;
      if (sb.y + sb.h >= SURFACE_Y) { sb.y = SURFACE_Y - sb.h; sb.vy = 0; }
      if ((sb.jumpCd -= dt) <= 0) { sb.vy = -480; sb.jumpCd = sb.phase === 2 ? 2.8 : 4.2; }
      sb.x = WORLD_W - 135 + Math.sin(tGlobal * (sb.phase === 2 ? 1.8 : 1.1)) * 55;
      if ((sb.fireCd -= dt) <= 0) { sb.fireCd = sb.phase === 2 ? 0.95 : 1.35; const baseA = Math.atan2((rov.y + 12) - (sb.y + 40), (rov.x + 20) - sb.x); for (let k = -1; k <= 1; k++) spawnEB(sb.x + 12, sb.y + 42, Math.cos(baseA + k * 0.22) * 265, Math.sin(baseA + k * 0.22) * 265, 6.5); }
      if ((sb.mortarCd -= dt) <= 0) { sb.mortarCd = sb.phase === 2 ? 2.1 : 3.0; for (let k = 0; k < 3; k++) spawnEB(sb.x + 40, sb.y + 12, -160 - k * 85, -360 - k * 45, 7); }
      }
      if (sb.hp <= 0) {
        sb.dead = true; bossDefeated = true; { const d = STORE.get(); d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1; } bossFx = []; DIR.style(160); FX.bossDown(sb.x + sb.w / 2 - camX, sb.y + sb.h / 2 - camY, biome.top); shakeT = 0.7; AUDIO.playSfx('boss_boom', 1.0);
        spawnPt(sb.x + sb.w / 2, sb.y + sb.h / 2, ['#ff1a3c', '#ffd447', '#00ffdd', '#fff'], 45, 280);
        runScore += 10000; earnStar(260 + zoneNum * 60);
        addPop(sb.x, sb.y, `${bossNameOverride || 'SURFACE WARDEN'} DESTROYED! ENTER EXTRACTION POD →`, '#44ff66');
      }
    }
    if (bossDefeated && rov.x > WORLD_W - 140) { finishExpedition(true); return; }

    for (let i = 0; i < MAX_EB; i++) {
      const b = ebPool[i]; if (!b.active) continue;
      b.life -= dt; if (b.r >= 7) b.vy += 420 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0 || b.y > CAVE_FLOOR_Y + 20 || b.x < camX - 50 || b.x > camX + W + 50) { b.active = false; continue; }
      let blocked = false;
      for (let swi = 0; swi < secretWalls.length; swi++) { const sw = secretWalls[swi]; if (b.x > sw.x && b.x < sw.x + sw.w && b.y > sw.y && b.y < sw.y + sw.h) { b.active = false; blocked = true; break; } }
      if (blocked) continue;
      if (b.x > rov.x + 4 && b.x < rov.x + rov.w - 4 && b.y > rov.y + 4 && b.y < rov.y + rov.h - 4) { b.active = false; damageRover(1); }
    }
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

    const cx = camX | 0, cy = camY | 0;

    // 1. Layered Sky -> Underground World Backdrop!
    const surfScreenY = SURFACE_Y - cy;
    const skyG = ctx.createLinearGradient(0, 0, 0, Math.max(120, surfScreenY));
    skyG.addColorStop(0, biome.sky1); skyG.addColorStop(1, biome.sky2);
    ctx.fillStyle = skyG; ctx.fillRect(-16, -16, W + 32, H + 32);

    // Eclipsed Moon & Distant Parallax Mountains
    if (surfScreenY > 40) {
      ctx.fillStyle = '#0c0818'; ctx.strokeStyle = biome.top; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(W - 95 - (cx * 0.02) % 60, Math.max(70, surfScreenY - 460), 40, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.beginPath(); ctx.moveTo(0, surfScreenY);
      for (let x = 0; x <= W + 60; x += 60) { const wx = x + cx * 0.25; ctx.lineTo(x, surfScreenY - 125 - Math.sin(wx * 0.008) * 58 - Math.cos(wx * 0.02) * 26); }
      ctx.lineTo(W, surfScreenY); ctx.closePath(); ctx.fill();
    }

    // Underground Deep-Core Cavern Layer Backdrop!
    if (surfScreenY < H) {
      ctx.fillStyle = biome.cave; ctx.fillRect(0, Math.max(0, surfScreenY), W, H - Math.max(0, surfScreenY) + 20);
      // Glowing crystal stalactites on cavern ceiling!
      ctx.fillStyle = biome.top; ctx.globalAlpha = 0.22;
      for (let wx = 80; wx < WORLD_W; wx += 140) {
        if (isInShaft(wx)) continue;
        const lx = wx - cx; if (lx < -30 || lx > W + 30) continue;
        ctx.beginPath(); ctx.moveTo(lx, surfScreenY + 18); ctx.lineTo(lx + 18, surfScreenY + 18); ctx.lineTo(lx + 9, surfScreenY + 46 + (wx % 24)); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 2. Biome Surface Landmarks (Giant Mushrooms, Spires, Towers, Monoliths!)
    for (const lm of landmarks) {
      const lx = (lm.x - cx) | 0, ly = (lm.y - cy) | 0;
      if (lx < -80 || lx > W + 80 || ly < -120 || ly > H + 120) continue;
      ctx.globalAlpha = 0.32;
      if (biome.prop === 'shroom') {
        ctx.fillStyle = '#2d5c38'; ctx.fillRect(lx, ly - lm.h, 12, lm.h);
        ctx.fillStyle = biome.top; ctx.beginPath(); ctx.arc(lx + 6, ly - lm.h, lm.w * 0.75, Math.PI, 0); ctx.fill();
      } else if (biome.prop === 'tower') {
        ctx.fillStyle = '#181038'; ctx.fillRect(lx, ly - lm.h, lm.w, lm.h);
        ctx.strokeStyle = biome.top; ctx.lineWidth = 1.5; ctx.strokeRect(lx, ly - lm.h, lm.w, lm.h);
      } else {
        ctx.fillStyle = biome.ground; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + lm.w * 0.5, ly - lm.h); ctx.lineTo(lx + lm.w, ly); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 3. Surface Crust (with open Cavern Shaft cutouts!) + Underground Deep-Core Floor!
    if (surfScreenY > -20 && surfScreenY < H + 40) {
      let curX = 0;
      for (const sh of shafts) {
        const sx0 = curX - cx, sw = sh.x - curX;
        if (sx0 + sw > 0 && sx0 < W) {
          ctx.fillStyle = biome.ground; ctx.fillRect(sx0, surfScreenY, sw, 22);
          ctx.fillStyle = biome.top;    ctx.fillRect(sx0, surfScreenY, sw, 5);
        }
        curX = sh.x + sh.w;
      }
      const tailX = curX - cx, tailW = WORLD_W - curX;
      if (tailX < W) { ctx.fillStyle = biome.ground; ctx.fillRect(tailX, surfScreenY, tailW, 22); ctx.fillStyle = biome.top; ctx.fillRect(tailX, surfScreenY, tailW, 5); }
    }
    const caveScreenY = CAVE_FLOOR_Y - cy;
    if (caveScreenY < H + 30) {
      ctx.fillStyle = biome.ground; ctx.fillRect(0, caveScreenY, W, H - caveScreenY + 40);
      ctx.fillStyle = '#00ffdd';    ctx.fillRect(0, caveScreenY, W, 5);
    }

    // 4. Gravity Lift Beams, Jump Pads, Hazards, Platforms & Secret Cracked Walls!
    for (const lb of liftBeams) {
      const lx = (lb.x - cx) | 0, ly0 = (lb.yTop - cy) | 0, lh = lb.yBot - lb.yTop;
      if (lx + lb.w < -10 || lx > W + 10) continue;
      ctx.fillStyle = 'rgba(0, 255, 221, 0.14)'; ctx.fillRect(lx, ly0, lb.w, lh);
      ctx.strokeStyle = 'rgba(0, 255, 221, 0.55)'; ctx.lineWidth = 2;
      for (let yy = ((tGlobal * -70) % 44 + 44) % 44; yy < lh; yy += 44) {
        ctx.beginPath(); ctx.moveTo(lx + 6, ly0 + yy + 8); ctx.lineTo(lx + lb.w / 2, ly0 + yy); ctx.lineTo(lx + lb.w - 6, ly0 + yy + 8); ctx.stroke();
      }
    }
    for (const jp of jumpPads) {
      const jx = (jp.x - cx) | 0, jy = (jp.y - cy) | 0;
      if (jx + jp.w < -10 || jx > W + 10 || jy < -20 || jy > H + 20) continue;
      ctx.fillStyle = '#00ffdd'; ctx.fillRect(jx, jy, jp.w, 8);
      ctx.fillStyle = '#ffe038'; ctx.fillRect(jx + 4, jy - 4, jp.w - 8, 4);
    }
    // Floating Biome Ambience (Fireflies / Embers / Snowflakes / Data Motes)
    ctx.fillStyle = biome.top; ctx.globalAlpha = 0.36;
    for (let m = 0; m < 18; m++) {
      const mx = ((m * 173 - cx * 0.65 + tGlobal * (14 + (m % 3) * 8)) % W + W) % W;
      const my = ((m * 97 - cy * 0.4 + Math.sin(tGlobal * 2 + m) * 24) % H + H) % H;
      ctx.fillRect(mx | 0, my | 0, 2 + (m % 2), 2 + (m % 2));
    }
    ctx.globalAlpha = 1;
    // Animated Rippling Hazard Pits
    for (const hz of hazards) {
      const hx = (hz.x - cx) | 0, hy = (hz.y - cy) | 0; if (hx + hz.w < -10 || hx > W + 10) continue;
      ctx.fillStyle = biome.haz; ctx.fillRect(hx, hy - 2, hz.w, 16);
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.45;
      for (let rx0 = 6; rx0 < hz.w - 10; rx0 += 20) ctx.fillRect(hx + rx0 + Math.sin(tGlobal * 6 + rx0) * 3, hy + 1, 10, 2);
      ctx.globalAlpha = 1;
    }
    for (const pl of platforms) {
      const px = (pl.x - cx) | 0, py = (pl.y - cy) | 0; if (px + pl.w < -10 || px > W + 10 || py < -20 || py > H + 20) continue;
      ctx.fillStyle = pl.layer === 'sky' ? '#1e3058' : '#182442'; ctx.fillRect(px, py, pl.w, pl.h);
      ctx.fillStyle = pl.layer === 'sky' ? '#00ffdd' : biome.top; ctx.fillRect(px, py, pl.w, 4);
    }
    for (const sw of secretWalls) {
      const sx0 = (sw.x - cx) | 0, sy0 = (sw.y - cy) | 0; if (sx0 < -40 || sx0 > W + 40) continue;
      ctx.fillStyle = '#3b2e4a'; ctx.fillRect(sx0, sy0, sw.w, sw.h);
      ctx.strokeStyle = (bonuses.rovRadar || radarIntel) ? '#ffd447' : '#7c6596'; ctx.lineWidth = 2; ctx.strokeRect(sx0, sy0, sw.w, sw.h);
      ctx.beginPath(); ctx.moveTo(sx0 + 6, sy0 + 18); ctx.lineTo(sx0 + 20, sy0 + 48); ctx.lineTo(sx0 + 8, sy0 + 78); ctx.stroke();
    }

    // 5. Treasures, Subterra Token, Pods, Pickups, Enemies & Boss!
    const chestImg = SPR.getSprite('rovers/chest'), orbImg = SPR.getSprite('rovers/relic_orb'), drImg = SPR.getSprite('items/subterra_drill');
    for (const tr of treasures) {
      if (tr.collected) continue;
      const tx = (tr.x - cx) | 0, ty = (tr.y - cy + Math.sin(tGlobal * 5 + tr.x) * 4) | 0;
      if (tx < -40 || tx > W + 40 || ty < -40 || ty > H + 40) continue;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tr.kind === 'subterra_token' ? drImg : (tr.kind === 'artifact' ? orbImg : chestImg), tx - 16, ty - 16, 32, 28);
    }
    const podImg = SPR.getSprite('rovers/weapon_pod');
    for (const pd of pods) if (pd.active && pd.triggered) ctx.drawImage(podImg, (pd.x - cx - 16) | 0, (pd.y - cy - 16) | 0, 32, 32);
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const pk of pickups) {
      const px = (pk.x - cx) | 0, py = (pk.y - cy) | 0;
      ctx.fillStyle = '#071024'; ctx.strokeStyle = pk.wep === 'MED' ? '#44ff66' : (ROVER_WEPS[pk.wep]?.color || '#ffe44d'); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, 13, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(pk.wep === 'MED' ? '+' : pk.wep, px, py + 1);
    }
    ctx.textBaseline = 'alphabetic';

    const walkImg = SPR.getSprite('rovers/walker'), bunkImg = SPR.getSprite('rovers/bunker');
    for (const f of foes) {
      const fx = (f.x - cx) | 0, fy = (f.y - cy) | 0; if (fx + f.w < -20 || fx > W + 20 || fy + f.h < -20 || fy > H + 20) continue;
      ctx.drawImage(f.kind === 'walker' ? walkImg : (f.kind === 'bunker' ? bunkImg : SPR.getSprite(f.sprite || 'rovers/walker')), fx, fy, f.w, f.h);
      if (f.hp < f.maxHp) { ctx.fillStyle = '#000'; ctx.fillRect(fx, fy - 6, f.w, 4); ctx.fillStyle = '#ff3355'; ctx.fillRect(fx, fy - 6, (f.w * Math.max(0, f.hp / f.maxHp)) | 0, 4); }
    }

    if (surfaceBoss && !surfaceBoss.dead) {
      const sb = surfaceBoss, bx = (sb.x - cx) | 0, by = (sb.y - cy) | 0;
      if (bx < W + 40) {
        for (const h of bossFx) {
          const hx = (h.x - cx) | 0, hy = (h.y - cy) | 0, hot = h.warn <= 0;
          ctx.fillStyle = h.col; ctx.globalAlpha = hot ? 0.8 : (Math.floor(tGlobal * 12) % 2 ? 0.34 : 0.16); ctx.fillRect(hx, hy, h.w, h.h);
          if (hot) { ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.65; if (h.h > h.w) ctx.fillRect(hx + h.w * 0.35, hy, h.w * 0.3, h.h); else ctx.fillRect(hx, hy + h.h * 0.4, h.w, h.h * 0.25); }
          ctx.globalAlpha = 1;
          if (!hot && h.label) { ctx.fillStyle = '#fff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.fillText(h.label, hx + h.w / 2, hy - 8); }
        }
        const bKey = bossKind ? 'rovers/boss_' + bossKind : 'rovers/surface_boss';
        if (!sb.buried) ctx.drawImage(sb.flash > 0 ? SPR.getFlashSprite(bKey) : SPR.getSprite(bKey), bx, by, sb.w, sb.h);
        if (sb.guard) { ctx.fillStyle = 'rgba(200,230,255,0.5)'; ctx.fillRect(bx - 8, by + 30, 9, sb.h - 30); }
        if (bossTriggered) {
          ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(90, 56, 360, 12);
          ctx.fillStyle = sb.phase === 2 ? '#ff1a3c' : '#ff7700'; ctx.fillRect(92, 58, (356 * Math.max(0, sb.hp / sb.maxHp)) | 0, 8);
          ctx.fillStyle = '#ffd447'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
          ctx.fillText(`${bossNameOverride || 'SURFACE WARDEN SIEGE-WALKER'} [PHASE ${sb.phase}/${bossKind === 'warmaster' ? 3 : 2}]`, W / 2, 52);
        }
      }
    }
    if (bossDefeated) {
      const ex = (WORLD_W - 95 - cx) | 0, ey = (SURFACE_Y - cy) | 0;
      ctx.fillStyle = 'rgba(0,255,221,0.22)'; ctx.fillRect(ex - 26, 0, 52, ey);
      ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 3; ctx.strokeRect(ex - 26, ey - 56, 52, 56);
      ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.fillText('EXTRACT →', ex, ey - 64);
    }

    // 6. Volumetric Rover Headlight Beam (especially atmospheric in Underground Caverns!) + Player Rover!
    {
      const hlx = (rov.x - cx + (rov.facing > 0 ? rov.w - 4 : 4)) | 0, hly = (rov.y - cy + 14) | 0;
      const inDeep = rov.y > SURFACE_Y;
      ctx.fillStyle = inDeep ? 'rgba(0, 255, 221, 0.16)' : 'rgba(255, 240, 180, 0.08)';
      ctx.beginPath();
      ctx.moveTo(hlx, hly - 5);
      ctx.lineTo(hlx + rov.facing * 155, hly - 34);
      ctx.lineTo(hlx + rov.facing * 155, hly + 28);
      ctx.lineTo(hlx, hly + 5);
      ctx.closePath(); ctx.fill();
    }
    drawCondition(ctx, cx, cy);
    const rx = (rov.x - cx) | 0, ry = (rov.y - cy) | 0;
    if (!(rov.invuln > 0 && Math.floor(tGlobal * 16) % 2 === 0)) {
      ctx.save(); ctx.translate(rx + rov.w / 2, ry + rov.h / 2);
      if (rov.facing < 0) ctx.scale(-1, 1);
      // Squash on landing, stretch in the air, rumble on the move
      const sq = landT > 0 ? landT / 0.16 * 0.22 : (rov.onGround ? 0 : -Math.min(0.12, Math.abs(rov.vy) / 5200)), rumble = rov.onGround && Math.abs(rov.vx) > 40 ? Math.sin(tGlobal * 42) * 0.8 : 0;
      ctx.translate(0, rov.h / 2 + rumble); ctx.scale(1 + sq, 1 - sq);
      ctx.drawImage(SPR.getSprite(roverDef.sprite), -rov.w / 2, -rov.h, rov.w, rov.h);
      ctx.restore();
      ctx.strokeStyle = ROVER_WEPS[rov.wep]?.color || '#ffe44d'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(rx + rov.w / 2, ry + 10);
      ctx.lineTo(rx + rov.w / 2 + Math.cos(rov.aimAng) * 24, ry + 10 + Math.sin(rov.aimAng) * 24); ctx.stroke();
      if (rov.fireCd > 0.03 && rov.fireCd > ((ROVER_WEPS[rov.wep] || ROVER_WEPS.M).cd * 0.45)) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rx + rov.w / 2 + Math.cos(rov.aimAng) * 28, ry + 10 + Math.sin(rov.aimAng) * 28, 5, 0, 6.283); ctx.fill(); }
      if (rov.shields > 0 || godMode) { ctx.strokeStyle = godMode ? '#44ff66' : '#38e8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(rx + rov.w / 2, ry + rov.h / 2, 28, 0, 6.283); ctx.stroke(); }
    }

    // Bullets, Arcs, Particles, Popups
    for (let i = 0; i < MAX_PB; i++) { const b = pbPool[i]; if (!b.active) continue; ctx.fillStyle = b.col; ctx.fillRect((b.x - cx - 4) | 0, (b.y - cy - 3) | 0, b.kind === 'L' ? 16 : 8, 6); }
    for (let i = 0; i < MAX_EB; i++) { const b = ebPool[i]; if (!b.active) continue; const bx = (b.x - cx) | 0, by = (b.y - cy) | 0; ctx.fillStyle = '#140008'; ctx.beginPath(); ctx.arc(bx, by, b.r + 2, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ff1a3c'; ctx.beginPath(); ctx.arc(bx, by, b.r, 0, 6.283); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, b.r * 0.45, 0, 6.283); ctx.fill(); }
    for (const a of arcs) { ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(a.x1 - cx, a.y1 - cy); ctx.lineTo(a.x2 - cx, a.y2 - cy); ctx.stroke(); }
    for (let i = 0; i < MAX_PT; i++) { const p = ptPool[i]; if (!p.active) continue; ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.col; ctx.fillRect((p.x - cx) | 0, (p.y - cy) | 0, p.sz, p.sz); }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    for (const p of popups) { ctx.fillStyle = p.col; ctx.fillText(p.text, (p.x - cx) | 0, (p.y - cy) | 0); }

    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 7. 2D VERTICAL + HORIZONTAL WORLD RADAR (Top-Right!)
    const rw = 124, rh = 38, rmx = W - rw - 10, rmy = 46;
    ctx.fillStyle = 'rgba(4,8,20,0.84)'; ctx.fillRect(rmx, rmy, rw, rh);
    ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 1; ctx.strokeRect(rmx, rmy, rw, rh);
    // Surface divider line on radar
    const surfLineY = rmy + (SURFACE_Y / WORLD_H) * rh;
    ctx.strokeStyle = biome.top; ctx.beginPath(); ctx.moveTo(rmx, surfLineY); ctx.lineTo(rmx + rw, surfLineY); ctx.stroke();
    for (const tr of treasures) if (!tr.collected) { ctx.fillStyle = tr.kind === 'artifact' ? '#00ffdd' : '#ffd447'; ctx.fillRect(rmx + (tr.x / WORLD_W) * rw - 1, rmy + (tr.y / WORLD_H) * rh - 1, 3, 3); }
    if (bonuses.rovRadar || radarIntel) for (const sw of secretWalls) { ctx.fillStyle = '#ff44ee'; ctx.fillRect(rmx + (sw.x / WORLD_W) * rw - 1, rmy + (sw.y / WORLD_H) * rh - 1, 3, 4); }
    if (surfaceBoss && !surfaceBoss.dead) { ctx.fillStyle = '#ff1a3c'; ctx.fillRect(rmx + (surfaceBoss.x / WORLD_W) * rw - 2, rmy + (surfaceBoss.y / WORLD_H) * rh - 2, 4, 4); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(rmx + (rov.x / WORLD_W) * rw - 2, rmy + (rov.y / WORLD_H) * rh - 2, 4, 4);

    // 8. HUD
    const depthLabel = rov.y < 440 ? 'SKY ISLANDS' : (rov.y > SURFACE_Y + 30 ? 'DEEP CAVERN' : 'SURFACE');
    ctx.fillStyle = 'rgba(4,8,20,0.80)'; ctx.fillRect(0, 0, W, 42);
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left';
    ctx.fillStyle = biome.top; ctx.fillText(`${biome.name} • ${depthLabel}`, 12, 17);
    ctx.fillStyle = '#ffd447'; ctx.fillText(`TREASURES: ${treasuresFound}  •  WEP: [${rov.wep}] LV.${rov.wepLv}`, 12, 34);

    ctx.fillStyle = 'rgba(4,8,20,0.86)'; ctx.fillRect(0, H - 50, W, 50);
    for (let i = 0; i < rov.maxHp; i++) { ctx.fillStyle = i < rov.hp ? '#44ff66' : '#1f2b48'; ctx.fillRect(12 + i * 16, H - 40, 12, 12); }
    ctx.textAlign = 'center'; ctx.font = 'bold 10px monospace';
    ctx.fillStyle = rov.artilleryCd <= 0 ? '#00ffdd' : '#7c8fb8';
    ctx.fillText(rov.artilleryCd <= 0 ? '[E] ORBITAL STRIKE READY' : `[E] ARTILLERY ${rov.artilleryCd.toFixed(1)}s`, W / 2, H - 30);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ff4466'; ctx.fillText(`MORTAR [B]: ${rov.bombs}`, W - 12, H - 30);
    ctx.textAlign = 'center'; ctx.font = '9.5px monospace'; ctx.fillStyle = '#8fa4ce';
    ctx.fillText('A/D DRIVE • W JUMP(2x) • SPACE/CLICK FIRE • SHIFT DASH • E STRIKE • B MORTAR', W / 2, H - 9);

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
    isPaused: () => paused,
    assist, isLow: () => rov.hp <= 1 && rov.maxHp > 1,
    setStickAim: (a) => { stickAim = a; },
    jumpToBoss: () => { if (active && !bossTriggered) { rov.x = bossGateX + 45; rov.y = SURFACE_Y - 60; } },
    inspect: () => ({ rov, boss: surfaceBoss, bossFx, bossDefeated, bossGateX, WORLD_W, SURFACE_Y }),
    setGodMode: (g) => { godMode = !!g; },
    endRun: () => finishExpedition(false),
    killAll: () => { for (const f of foes) f.hp = 0; if (bossTriggered && surfaceBoss && !surfaceBoss.dead) surfaceBoss.hp = 0; },
    getHudContext: () => ({ mode: 'ROVER', stage: zoneNum }),
    cooldowns: () => ({ shift: rov.dashCd, e: rov.artilleryCd, b: String(rov.bombs) }),
    aimPoint: (sx, sy) => Math.atan2(sy + camY - (rov.y + 10), sx + camX - (rov.x + rov.w / 2)),
    // Nearest threat on screen, for touch players. Null means hold fire.
    autoAim: () => { let bd = 1e9, a = null; const ox = rov.x + rov.w / 2, oy = rov.y + 10; for (const f of [...foes, ...(surfaceBoss && !bossDefeated && surfaceBoss.hp > 0 ? [surfaceBoss] : [])]) { const fx = f.x + (f.w || 0) / 2, fy = f.y + (f.h || 0) / 2; if (fx < camX - 10 || fx > camX + W + 10 || fy < camY - 10 || fy > camY + H + 10) continue; const d = (fx - ox) ** 2 + (fy - oy) ** 2; if (d < bd) { bd = d; a = Math.atan2(fy - oy, fx - ox); } } return a; }
  };
})();
