(() => {
  'use strict';

  const CFG    = window.NV_CONFIG;
  const STORE  = window.NV_STORAGE;
  const AUDIO  = window.NV_AUDIO;
  const SPR    = window.NV_SPRITES;
  const ROGUE  = window.NV_ROGUELIKE;
  const BOSSES = window.NV_BOSSES;
  const UI     = window.NV_UI;
  const TEX    = SPR.TEX;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d', { alpha: false });
  const crtEl = document.getElementById('crt-overlay');
  const csWrap = document.getElementById('corner-starlight');
  const csValEl = document.getElementById('cs-val');
  const csDeltaEl = document.getElementById('cs-delta');

  const W = canvas.width;
  const H = canvas.height;

  // 256-entry trig LUT (zero Math.sin/cos in explosion loops!)
  const LUT_N = 256;
  const SIN_LUT = new Float32Array(LUT_N), COS_LUT = new Float32Array(LUT_N);
  for (let i = 0; i < LUT_N; i++) { const a = (i / LUT_N) * 6.2831853; SIN_LUT[i] = Math.sin(a); COS_LUT[i] = Math.cos(a); }

  // =========================================================
  // 1. GRAPHICS / GPU / TOASTER PERFORMANCE GOVERNOR
  // =========================================================
  const TIER_NAMES = ['TOASTER', 'MED', 'HIGH', 'ULTRA GPU'];
  let activeTier = 3;
  let shakeMult = 1.0, showFps = false, showPopups = true;
  let fpsAvg = 60, fpsFrames = 0, fpsAccum = 0, lowFpsStreak = 0;

  function applySettings() {
    const s = STORE.get().settings;
    AUDIO.syncSettings(s);
    const gm = s.gfxMode || 0;
    activeTier = gm === 0 ? 3 : Math.max(0, 4 - gm);
    shakeMult = s.shakeMult ?? 1.0;
    showFps = !!s.showFps;
    showPopups = s.showPopups !== false;
    crtEl.classList.toggle('off', s.crtOn === false || activeTier === 0);
  }
  applySettings();

  // =========================================================
  // 2. SPATIAL HASH GRID (6x8 = 48 cells) FOR O(1) COLLISIONS!
  // =========================================================
  const GRID_COLS = 6, GRID_ROWS = 8;
  const CELL_W = W / GRID_COLS, CELL_H = H / GRID_ROWS;
  const gridCells = Array.from({ length: GRID_COLS * GRID_ROWS }, () => []);

  function rebuildSpatialGrid() {
    for (let c = 0; c < gridCells.length; c++) gridCells[c].length = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.t < 0 || e.dead) continue;
      const gx = Math.max(0, Math.min(GRID_COLS - 1, (e.x / CELL_W) | 0));
      const gy = Math.max(0, Math.min(GRID_ROWS - 1, (e.y / CELL_H) | 0));
      gridCells[gy * GRID_COLS + gx].push(e);
    }
  }

  // =========================================================
  // 3. ZERO-ALLOCATION PRE-ALLOCATED POOLS (0 GC STUTTER!)
  // =========================================================
  // Batched Additive Glow Queue (1 GPU pass per frame!)
  const MAX_GLOWS = 120;
  const glowTex = new Array(MAX_GLOWS);
  const glowX = new Float32Array(MAX_GLOWS), glowY = new Float32Array(MAX_GLOWS);
  const glowR = new Float32Array(MAX_GLOWS), glowA = new Float32Array(MAX_GLOWS);
  let glowCount = 0;

  function queueGlow(tex, x, y, r, a) {
    if (activeTier <= 1 || glowCount >= MAX_GLOWS) return;
    const i = glowCount++;
    glowTex[i] = tex; glowX[i] = x; glowY[i] = y; glowR[i] = r; glowA[i] = a;
  }
  function flushGlows() {
    if (glowCount === 0) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < glowCount; i++) {
      const r = glowR[i];
      ctx.globalAlpha = glowA[i];
      ctx.drawImage(glowTex[i], (glowX[i] - r) | 0, (glowY[i] - r) | 0, (r * 2) | 0, (r * 2) | 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    glowCount = 0;
  }

  // Player Bullet Pool (260 fixed slots)
  const MAX_BULLETS = 260;
  const bPool = Array.from({ length: MAX_BULLETS }, () => ({
    x: 0, y: 0, vx: 0, vy: 0, dmg: 1, pierce: 0, kind: 'std', life: 3,
    homing: false, boomerang: false, bounces: 0, chill: false, acid: false,
    voltFork: false, chainJumps: 0, chainShot: false, necroShot: false,
    hellfire: false, thermo: false, shrapnel: 0, refracts: 0, clusterN: 0,
    acidMeteor: false, scytheSide: 1, tickCd: 0, lastHitId: -1, splitDone: false
  }));
  let bCount = 0, nextUid = 1;

  function spawnBullet(x, y, vx, vy, dmg, kind, o) {
    if (bCount >= MAX_BULLETS) return null;
    const b = bPool[bCount++];
    b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.dmg = dmg; b.kind = kind;
    b.pierce = (o && o.pierce) || 0;
    b.life = (o && o.life !== undefined) ? o.life : 3.0;
    b.homing = !!(o && o.homing);
    b.boomerang = !!(o && o.boomerang);
    b.bounces = (o && o.bounces) || 0;
    b.chill = !!(o && o.chill);
    b.acid = !!(o && o.acid);
    b.voltFork = !!(o && o.voltFork);
    b.chainJumps = (o && o.chainJumps) || 0;
    b.chainShot = !!(o && o.chainShot);
    b.necroShot = !!(o && o.necroShot);
    b.hellfire = !!(o && o.hellfire);
    b.thermo = !!(o && o.thermo);
    b.shrapnel = (o && o.shrapnel) || 0;
    b.refracts = (o && o.refracts) || 0;
    b.clusterN = (o && o.clusterN) || 0;
    b.acidMeteor = !!(o && o.acidMeteor);
    b.scytheSide = (o && o.scytheSide) || 1;
    b.tickCd = 0; b.lastHitId = -1; b.splitDone = !!(o && o.splitDone);
    return b;
  }
  function killBullet(idx) {
    const last = --bCount;
    if (idx < last) { const tmp = bPool[idx]; bPool[idx] = bPool[last]; bPool[last] = tmp; }
  }

  // Enemy Bullet Pool (240 fixed slots)
  const MAX_EBULLETS = 240;
  const ebPool = Array.from({ length: MAX_EBULLETS }, () => ({
    x: 0, y: 0, vx: 0, vy: 0, r: 5.5, spr: 0, bounce: false, homing: false, curve: 0, hp: 0, life: 7.5, grazed: false
  }));
  let ebCount = 0;
  function spawnEBullet(x, y, vx, vy, r, spr, bounce, homing, curve, hp, life) {
    if (ebCount >= MAX_EBULLETS) return;
    const b = ebPool[ebCount++];
    b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.r = r; b.spr = spr;
    b.bounce = bounce; b.homing = homing; b.curve = curve; b.hp = hp; b.life = life; b.grazed = false;
  }
  function killEBullet(idx) {
    const last = --ebCount;
    if (idx < last) { const tmp = ebPool[idx]; ebPool[idx] = ebPool[last]; ebPool[last] = tmp; }
  }

  // Particle Pool (200 fixed slots — LUT powered)
  const MAX_PARTICLES = 200;
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, size: 2, color: '#fff', life: 0, maxLife: 1 }));
  let particleCur = 0;
  function spawnParticles(x, y, colors, count, speed = 175, sizeMax = 3.2) {
    if (activeTier === 0) return; // Toaster mode skips particle debris for pure 60+ FPS!
    const mult = activeTier === 3 ? 1 : (activeTier === 2 ? 0.6 : 0.3);
    const n = Math.max(1, (count * mult) | 0), clen = colors.length;
    for (let i = 0; i < n; i++) {
      const p = particles[particleCur]; particleCur = (particleCur + 1) % MAX_PARTICLES;
      const li = (Math.random() * LUT_N) | 0, sp = (0.25 + Math.random() * 0.85) * speed;
      p.active = true; p.x = x; p.y = y; p.vx = COS_LUT[li] * sp; p.vy = SIN_LUT[li] * sp;
      p.size = 1.8 + Math.random() * sizeMax; p.color = colors[(Math.random() * clen) | 0];
      p.maxLife = 0.18 + Math.random() * 0.30; p.life = p.maxLife;
    }
  }

  // Ring Pool (20 fixed slots)
  const MAX_RINGS = 20;
  const rings = Array.from({ length: MAX_RINGS }, () => ({ active: false, x: 0, y: 0, r: 6, maxR: 80, texKey: 'ringCyan', life: 0, maxLife: 0.3 }));
  let ringCur = 0;
  function spawnRing(x, y, maxR, texKey = 'ringCyan', dur = 0.28) {
    if (activeTier === 0) return;
    const r = rings[ringCur]; ringCur = (ringCur + 1) % MAX_RINGS;
    r.active = true; r.x = x; r.y = y; r.r = 6; r.maxR = maxR;
    r.texKey = TEX[texKey] ? texKey : 'ringCyan'; r.life = dur; r.maxLife = dur;
  }

  // Popup Pool (32 fixed slots)
  const MAX_POPUPS = 32;
  const popups = Array.from({ length: MAX_POPUPS }, () => ({ active: false, x: 0, y: 0, text: '', color: '#fff', life: 0, maxLife: 0.7, size: 12 }));
  let popupCur = 0;
  function spawnPopup(x, y, text, color = '#ffe44d', size = 12, dur = 0.68, force = false) {
    if (!showPopups && !force) return;
    const p = popups[popupCur]; popupCur = (popupCur + 1) % MAX_POPUPS;
    p.active = true; p.x = x; p.y = y; p.text = text; p.color = color; p.life = dur; p.maxLife = dur; p.size = size;
  }

  // Auxiliary capped lists
  let arcs = [], fireZones = [], allyTurrets = [], ghostAllies = [], chains = [];
  let starSlowY = 0, starFastY = 0, nebulaY1 = 0, nebulaY2 = -360;
  const atmoDots = Array.from({ length: 24 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 2 + Math.random() * 4, sp: 24 + Math.random() * 45, ph: Math.random() * 6.28 }));

  function swapRemove(arr, i) { const last = arr.length - 1; if (i < last) arr[i] = arr[last]; arr.pop(); }

  // =========================================================
  // 4. GAME STATE & ESCALATING THREAT SYSTEM
  // =========================================================
  let state = 'MENU', paused = false;
  let globalTime = 0, stateTimer = 0, runTime = 0;
  let diveTimer = 1.1, formFireTimer = 1.3, reinforceTimer = 4.5, endlessBossTimer = 75;
  let shakeTime = 0, shakeMag = 0, flashAlpha = 0, flashColor = '#ffffff';
  let timeScale = 1.0;

  let mode = 'ODYSSEY', dailyMut = null, curGalaxy = CFG.GALAXIES[0], curGalaxyIdx = 0;
  let isEliteSector = false, threatLv = 1, bossCounter = 0;
  let score = 0, stage = 1, nextExtraLife = 45000;
  let runKills = 0, runCredits = 0, runBosses = 0, shotsFired = 0, shotsHit = 0;
  let combo = 0, comboTimer = 0, maxCombo = 0;
  let diffCfg = CFG.DIFFICULTIES.VETERAN || Object.values(CFG.DIFFICULTIES)[0];
  let build = null, cachedStats = null;

  let bonusHits = 0, bonusTotal = 40;
  let boss = null, enemies = [], powerups = [];
  let wepCds = {}, vehSpecialCd = 0, pulseShotCounter = 0, ripSawHitCd = 0, chainPulseCd = 0;
  let csPulseTimer = 0, csAccumDelta = 0;

  const player = {
    x: W / 2, y: H - 64, baseSpeed: 315, hitbox: 12,
    lives: 3, maxLives: 3, dual: false, bombs: 1,
    shieldHp: 0, shieldTimer: 0,
    spreadTimer: 0, laserTimer: 0, homingTimer: 0, rapidTimer: 0,
    timeTimer: 0, droneTimer: 0, overdriveTimer: 0, rageTimer: 0,
    fortressTimer: 0, jackpotTimer: 0, triMirrorTimer: 0,
    activeCd: 0, activeMaxCd: 13, droneFireCd: 0, invuln: 0
  };

  function getCosmetic(cat) { const d = STORE.get(); return CFG.COSMETICS[cat].find(i => i.id === d.equipped[cat]) || CFG.COSMETICS[cat][0]; }

  // =========================================================
  // 5. INPUT
  // =========================================================
  const keys = {};
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ', 'spacebar'].includes(k)) e.preventDefault();
    AUDIO.ensureWebAudio();
    const wasDown = keys[k]; keys[k] = true;
    if (!wasDown) {
      if (UI.isDraftOpen()) {
        if (k === '1') UI.pickDraftIndex(0); else if (k === '2') UI.pickDraftIndex(1);
        else if (k === '3') UI.pickDraftIndex(2); else if (k === '4') UI.pickDraftIndex(3);
        return;
      }
      if (k === 'p' && (state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY')) paused = !paused;
      if ((k === 'e' || k === 'q') && (state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY') && !paused) triggerActiveSkill();
      if ((k === 'b' || k === 'shift') && (state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY') && !paused) triggerNovaBomb();
      if (k === 'escape' && paused) { paused = false; csWrap.classList.add('hidden'); state = 'MENU'; UI.showScreen('home'); }
    }
  });
  window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    if (state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY') paused = true;
  });

  // =========================================================
  // 6. SILENT AUTO-COLLECT STARLIGHT + DEFERRED SAFE FX
  // =========================================================
  function addShake(mag, dur = 0.14) {
    if (shakeMult <= 0 || activeTier === 0) return;
    mag *= shakeMult * (activeTier === 1 ? 0.5 : 1);
    if (mag > shakeMag || shakeTime <= 0) { shakeMag = mag; shakeTime = Math.max(shakeTime, dur); }
  }
  function screenFlash(color, alpha = 0.30) { if (activeTier <= 1) return; flashColor = color; flashAlpha = Math.max(flashAlpha, alpha); }
  function getMultiplier() { return Math.min(10, 1 + Math.floor(combo / 4)); }

  function addScore(pts, x, y, color = '#ffe44d', size = 11) {
    score += pts;
    const d = STORE.get(); if (score > d.highScore) d.highScore = score;
    if (score >= nextExtraLife) {
      player.lives = Math.min(player.maxLives, player.lives + 1); nextExtraLife += 65000;
      AUDIO.playSfx('powerup', 0.85); spawnPopup(player.x, player.y - 34, '1UP!', '#2de370', 16, 1.2, true);
    }
    if (x !== undefined) spawnPopup(x, y, '+' + pts, color, size, 0.6);
  }

  // SILENT AUTO-COLLECT STARLIGHT: Zero floating entities! Just quietly ticks the corner counter with a clean pulse!
  function earnStarlight(baseAmount) {
    const st = cachedStats || { creditMult: 1 };
    const mutMult = dailyMut === 'hyper_swarm' ? 2.0 : (dailyMut ? 1.5 : 1.0);
    const amt = Math.max(1, Math.round(baseAmount * diffCfg.creditMult * st.creditMult * mutMult));
    runCredits += amt;
    STORE.addCredits(amt);
    csValEl.textContent = STORE.get().credits.toLocaleString();
    csAccumDelta += amt;
    csDeltaEl.textContent = `+${csAccumDelta}`;
    csPulseTimer = 0.9;
    csWrap.classList.add('pulse');
  }

  function spawnKillFx(x, y, fallbackColors, isBig = false) {
    const exp = getCosmetic('explosions'), cols = exp.colors || fallbackColors;
    spawnParticles(x, y, cols, isBig ? 20 : 10, isBig ? 210 : 160, isBig ? 3.5 : 2.6);
    if (exp.style === 'shock') { spawnRing(x, y, isBig ? 80 : 42, 'ringCyan', 0.24); spawnRing(x, y, isBig ? 56 : 28, 'ringMagenta', 0.18); }
    else if (exp.style === 'void') spawnRing(x, y, isBig ? 84 : 46, 'ringViolet', 0.26);
    else if (exp.style === 'nova') spawnRing(x, y, isBig ? 90 : 50, 'ringGold', 0.28);
    else if (isBig) spawnRing(x, y, 64, 'ringGold', 0.25);
  }

  function spawnGhostAlly(x, y, giant = false) {
    const cap = cachedStats ? cachedStats.maxGhosts : 6;
    if (ghostAllies.length >= cap) return;
    ghostAllies.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: -180, life: 7.5, giant, hp: giant ? 3 : 1 });
  }

  function linkChain(e1, e2) {
    if (!e1 || !e2 || e1 === e2 || e1.dead || e2.dead || chains.length >= 22) return;
    for (let i = 0; i < chains.length; i++) {
      const c = chains[i];
      if ((c.a === e1 && c.b === e2) || (c.a === e2 && c.b === e1)) { c.life = 4.5; return; }
    }
    chains.push({ a: e1, b: e2, life: 4.5 });
  }

  function triggerChainLightning(sx, sy, dmg, jumps, excludeE = null, color = '#ffe44d') {
    let cx = sx, cy = sy;
    const hit = new Set(); if (excludeE) hit.add(excludeE);
    const isPlague = build && build.synergies.has('plague_storm');
    AUDIO.playSfx('tesla', 0.45);
    const maxJ = Math.min(8, jumps);
    for (let j = 0; j < maxJ; j++) {
      let best = null, bestD2 = 195 * 195;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i]; if (e.t < 0 || e.dead || hit.has(e)) continue;
        const dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = e; }
      }
      if (best) {
        hit.add(best);
        if (isPlague) best.acidTimer = Math.max(best.acidTimer, 4.0);
        if (arcs.length < 24) arcs.push({ x1: cx, y1: cy, x2: best.x, y2: best.y, color: isPlague ? '#a8ff33' : color, life: 0.14 });
        cx = best.x; cy = best.y;
        // SAFE NON-RECURSIVE DAMAGE!
        applyEnemyDamage(best, dmg, true, 99, isPlague ? 'acid' : 'electric');
      } else if (boss && !boss.dying && state === 'BOSS_PLAY' && !hit.has(boss)) {
        hit.add(boss);
        if (arcs.length < 24) arcs.push({ x1: cx, y1: cy, x2: boss.x, y2: boss.y, color: isPlague ? '#a8ff33' : color, life: 0.14 });
        damageBossCore(dmg); break;
      } else break;
    }
  }

  function spawnFireZone(x, y, r = 46, dur = 2.8, isAcid = false) {
    const areaM = cachedStats ? cachedStats.areaMult : 1;
    if (fireZones.length >= 10) fireZones.shift();
    fireZones.push({ x, y, r: r * areaM, life: dur, maxLife: dur, dmgCd: 0, isAcid });
  }

  function dropStarfallMeteor(targetX, dmg, isAcidRain = false) {
    const sx = Math.max(20, Math.min(W - 20, targetX - 125 + Math.random() * 60));
    AUDIO.playSfx('meteor', 0.45);
    spawnBullet(sx, -20, (targetX - sx) * 0.9, 440, dmg, 'meteor', { pierce: 2, life: 2.0, acidMeteor: isAcidRain });
  }

  // =========================================================
  // 7. ALL 16 CLASS ACTIVE SKILLS [E / Q]!
  // =========================================================
  function triggerActiveSkill() {
    if (!build || player.activeCd > 0) return;
    const cls = build.cls, st = cachedStats;
    player.activeCd = Math.max(3.5, cls.activeCd * (1 - st.skillCdr));
    player.activeMaxCd = player.activeCd;
    AUDIO.playSfx('skill', 0.9);
    spawnPopup(player.x, player.y - 34, cls.activeName.toUpperCase() + '!', cls.color, 13, 1.1, true);
    spawnRing(player.x, player.y, 110, 'ringCyan', 0.32);

    // Skill-Trigger Mutation Perks!
    if (st.fx.skillMeteor) {
      for (let k = 0; k < st.fx.skillMeteor; k++) dropStarfallMeteor(60 + Math.random() * (W - 120), 2.8 * st.dmgMult, build.synergies.has('acid_rain'));
    }
    if (st.fx.skillClear) {
      for (let i = ebCount - 1; i >= 0; i--) {
        if ((ebPool[i].x - player.x) ** 2 + (ebPool[i].y - player.y) ** 2 < 210 * 210) killEBullet(i);
      }
    }

    const id = cls.id;
    if (id === 'vanguard') { player.overdriveTimer = 4.2; player.invuln = Math.max(player.invuln, 1.2); screenFlash('#38e8ff', 0.25); }
    else if (id === 'pyromancer') {
      for (let k = 0; k < 8; k++) { const a = -Math.PI * 0.85 + (k / 7) * Math.PI * 0.7; spawnBullet(player.x, player.y - 12, Math.cos(a) * 280, Math.sin(a) * 280, 3.6 * st.dmgMult, 'fireball', { homing: true, life: 2.8 }); }
    } else if (id === 'technomancer') { allyTurrets.push({ x: player.x, y: player.y - 34, life: 9.5, fireCd: 0.1 }); }
    else if (id === 'voltrunner') {
      for (let i = ebCount - 1; i >= 0; i--) if ((ebPool[i].x - player.x) ** 2 + (ebPool[i].y - player.y) ** 2 < 185 * 185) killEBullet(i);
      triggerChainLightning(player.x, player.y, 3.8 * st.dmgMult, 6 + st.chainJumps, null, '#ffe44d');
      player.invuln = Math.max(player.invuln, 0.8);
    } else if (id === 'alchemist') {
      for (let i = ebCount - 1; i >= 0; i--) if ((ebPool[i].x - player.x) ** 2 + (ebPool[i].y - player.y) ** 2 < 220 * 220) killEBullet(i);
      spawnRing(player.x, player.y, 250, 'ringLime', 0.42);
      for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead) { enemies[i].acidTimer = 5.5; applyEnemyDamage(enemies[i], 2.4 * st.dmgMult, true, 99, 'acid'); }
      if (boss && !boss.dying) { boss.acidTimer = 5.5; if (!BOSSES.hasShieldedPylons(boss)) damageBossCore(6 * st.dmgMult); }
    } else if (id === 'chrono') { player.timeTimer = Math.max(player.timeTimer, 4.2); screenFlash('#a855ff', 0.30); }
    else if (id === 'bladedancer') {
      AUDIO.playSfx('scythe', 0.8);
      for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283185; spawnBullet(player.x, player.y - 10, Math.cos(a) * 440, Math.sin(a) * 440, 2.8 * st.dmgMult, 'bladestorm', { pierce: 8, bounces: 3, life: 2.0 }); }
    } else if (id === 'astromancer') {
      for (let k = 0; k < 12; k++) dropStarfallMeteor(40 + (k / 11) * (W - 80), 3.4 * st.dmgMult, build.synergies.has('acid_rain'));
    } else if (id === 'architect') {
      AUDIO.playSfx('prism', 0.85);
      for (let k = -2; k <= 2; k++) { const a = k * 0.24; spawnBullet(player.x, player.y - 20, Math.sin(a) * 860, -Math.cos(a) * 860, 3.2 * st.dmgMult, 'prism_beam', { pierce: 4, refracts: 2, life: 1.4 }); }
    } else if (id === 'berserker') {
      player.rageTimer = 4.5; player.invuln = Math.max(player.invuln, 1.0); spawnRing(player.x, player.y, 190, 'ringRed', 0.36);
      for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead && (enemies[i].x - player.x) ** 2 + (enemies[i].y - player.y) ** 2 < 200 * 200) applyEnemyDamage(enemies[i], 4.2 * st.dmgMult, true);
    } else if (id === 'necromancer') {
      AUDIO.playSfx('necro', 0.9);
      for (let k = 0; k < 6; k++) spawnGhostAlly(player.x + (k - 2.5) * 26, player.y - 20, k === 0);
    } else if (id === 'chainwarden') {
      AUDIO.playSfx('chain', 0.9);
      const alive = enemies.filter(e => e.t >= 0 && !e.dead);
      for (let i = 0; i < Math.min(alive.length - 1, 14); i++) linkChain(alive[i], alive[i + 1]);
      spawnRing(player.x, player.y, 240, 'ringGold', 0.4);
    } else if (id === 'behemoth') {
      player.fortressTimer = 4.2; player.invuln = Math.max(player.invuln, 4.2);
      ebCount = 0; addShake(12, 0.35); spawnRing(player.x, player.y, 240, 'ringGold', 0.42);
      for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead && (enemies[i].x - player.x) ** 2 + (enemies[i].y - player.y) ** 2 < 220 * 220) applyEnemyDamage(enemies[i], 6.0 * st.dmgMult, true);
    } else if (id === 'gambler') {
      player.jackpotTimer = 5.0; screenFlash('#ff44ee', 0.28); AUDIO.playSfx('victory', 0.75);
    } else if (id === 'assassin') {
      if (boss && !boss.dying) { boss.markedTimer = 6.0; damageBossCore(12 * st.dmgMult * st.bossDmgMult); }
      else {
        let strongest = null;
        for (const e of enemies) if (e.t >= 0 && !e.dead && (!strongest || e.hp > strongest.hp)) strongest = e;
        if (strongest) { strongest.markedTimer = 6.0; applyEnemyDamage(strongest, 12 * st.dmgMult, false); }
      }
      spawnBullet(player.x, player.y - 24, 0, -1250, 8 * st.dmgMult, 'laser', { pierce: 10, life: 1.0 });
    } else if (id === 'mirrortwin') {
      player.triMirrorTimer = 5.5; screenFlash('#00ffdd', 0.25);
    }
  }

  function triggerNovaBomb() {
    if (player.bombs <= 0) return;
    player.bombs--;
    AUDIO.playSfx('nova', 1.0); addShake(14, 0.38); screenFlash('#ff1a3c', 0.48);
    spawnRing(player.x, player.y, 440, 'ringRed', 0.48); spawnRing(player.x, player.y, 340, 'ringGold', 0.38);
    const bBonus = ebCount * 30; ebCount = 0;
    if (bBonus > 0) addScore(bBonus, W / 2, H / 2 - 40, '#ffe44d', 14);
    const novaMult = 1 + (cachedStats ? (cachedStats.fx.novaDmg || 0) : 0);
    for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead) applyEnemyDamage(enemies[i], 8 * novaMult, true);
    if (boss && !boss.dying && state === 'BOSS_PLAY') {
      const bd = 26 * novaMult;
      for (const p of boss.parts) if (p.hp > 0) p.hp = Math.max(0, p.hp - Math.round(bd * 0.6));
      if (!BOSSES.hasShieldedPylons(boss)) damageBossCore(bd);
    }
  }

  // =========================================================
  // 8. ALL 20 WEAPONS + MIRROR CLONES + MUTATIONS FIRING!
  // =========================================================
  function getFireOrigins() {
    const list = (player.dual || build.veh.bonusWeapon === 'twin_barrels') ? [player.x - 15, player.x + 15] : [player.x];
    if (build.cls.id === 'mirrortwin') {
      list.push(W - player.x);
      if (player.triMirrorTimer > 0) { list.push(Math.max(24, player.x - 75)); list.push(Math.min(W - 24, player.x + 75)); }
    }
    return list;
  }

  function fireWeaponVolley(wepId, lv, st, origins, isEcho = false) {
    const syns = build.synergies, fx = st.fx;
    const dmgScale = st.dmgMult * (player.rageTimer > 0 ? 1.85 : 1.0) * (1 + (lv - 1) * 0.24);
    const extraP = st.extraProj, bPierce = st.pierceBonus, wb = fx.wallBounce || 0, sh = !!fx.softHoming;
    const spdM = 1 + (fx.projSpd || 0);

    // Wild Gambler Passive: 14% chance to fire a surprise bonus random weapon!
    if (!isEcho && build.cls.id === 'gambler' && Math.random() < 0.14) {
      const rndW = CFG.WEAPONS[(Math.random() * CFG.WEAPONS.length) | 0].id;
      if (rndW !== 'orbital_saws') fireWeaponVolley(rndW, 2, st, [player.x], true);
    }

    if (wepId === 'pulse') {
      const cnt = (lv >= 4 ? 3 : (lv >= 2 ? 2 : 1)) + extraP, isVolt = syns.has('arc_pulse');
      if (!isEcho) AUDIO.playSfx('shoot', 0.48);
      for (const ox of origins) for (let k = 0; k < cnt; k++) {
        const off = cnt === 1 ? 0 : (k - (cnt - 1) / 2) * 10;
        spawnBullet(ox + off, player.y - 18, cnt >= 3 ? (k - (cnt - 1) / 2) * 32 : 0, -700 * spdM, 1.0 * dmgScale, 'std', {
          pierce: bPierce, bounces: wb, homing: sh, voltFork: isVolt || (build.cls.id === 'voltrunner' && (++pulseShotCounter % 4 === 0))
        });
        shotsFired++;
      }
    } else if (wepId === 'shotgun') {
      const isPrism = syns.has('prism_wall'), pellets = Math.min(13, (isPrism ? 11 : 5 + lv) + extraP), fan = isPrism ? 0.62 : 0.44;
      if (!isEcho) AUDIO.playSfx('spread', 0.52);
      for (const ox of origins) for (let k = 0; k < pellets; k++) {
        const a = -fan + (k / Math.max(1, pellets - 1)) * fan * 2;
        spawnBullet(ox, player.y - 16, Math.sin(a) * 620 * spdM, -Math.cos(a) * 620 * spdM, (isPrism ? 0.95 : 0.72) * dmgScale, isPrism ? 'prism' : 'spread', {
          pierce: (isPrism ? 1 : 0) + bPierce, bounces: wb, life: isPrism ? 1.1 : 0.62
        });
        shotsFired++;
      }
    } else if (wepId === 'railgun') {
      const isSing = syns.has('singularity'), isCat = syns.has('prism_cataclysm'), archM = build.cls.id === 'architect' ? 1.3 : 1.0;
      if (!isEcho) AUDIO.playSfx('laser', 0.56);
      for (const ox of origins) {
        spawnBullet(ox, player.y - 24, 0, -1150, (isSing ? 2.8 : 2.1) * dmgScale * archM, isSing ? 'sing_beam' : 'laser', { pierce: 8, refracts: isCat ? 5 : 0, life: 1.0 });
        shotsFired++;
      }
    } else if (wepId === 'missiles') {
      const isHell = syns.has('hellfire'), cnt = (lv >= 3 ? 2 : 1) + (lv >= 5 ? 1 : 0);
      if (!isEcho) AUDIO.playSfx('missile', 0.46);
      for (let k = 0; k < cnt; k++) {
        const side = (k % 2 === 0 ? -1 : 1);
        spawnBullet(player.x + side * 16, player.y - 8, side * (130 + k * 35), -240, (isHell ? 2.2 : 1.7) * dmgScale, isHell ? 'fireball' : 'missile', { homing: true, hellfire: isHell, life: 2.7 });
        shotsFired++;
      }
    } else if (wepId === 'tesla') {
      if (!isEcho) AUDIO.playSfx('tesla', 0.46);
      for (const ox of origins) { spawnBullet(ox, player.y - 18, 0, -670 * spdM, 1.1 * dmgScale, 'tesla', { chainJumps: 2 + Math.floor(lv / 2) + st.chainJumps }); shotsFired++; }
    } else if (wepId === 'sawblade') {
      const isStorm = syns.has('bladestorm'), bm = st.bladeDmgMult;
      if (!isEcho) AUDIO.playSfx('saw', 0.50);
      for (let k = 0; k < (lv >= 4 ? 2 : 1); k++) {
        spawnBullet(player.x, player.y - 20, isStorm ? (k === 0 ? -240 : 240) : (k === 0 ? -70 : 70), -480, (isStorm ? 2.0 : 1.45) * dmgScale * bm, isStorm ? 'bladestorm' : 'saw', {
          pierce: 10, boomerang: !isStorm, bounces: isStorm ? 6 : 0, life: isStorm ? 2.8 : 2.1
        });
        shotsFired++;
      }
    } else if (wepId === 'cryo') {
      const cnt = (lv >= 3 ? 2 : 1) + extraP;
      if (!isEcho) AUDIO.playSfx('cryo', 0.44);
      for (const ox of origins) for (let k = 0; k < cnt; k++) {
        const off = cnt === 1 ? 0 : (k - (cnt - 1) / 2) * 14;
        spawnBullet(ox + off, player.y - 18, off * 2.5, -690 * spdM, 1.05 * dmgScale, 'cryo', { pierce: (lv >= 4 ? 1 : 0) + bPierce, chill: true, homing: sh });
        shotsFired++;
      }
    } else if (wepId === 'napalm') {
      if (!isEcho) AUDIO.playSfx('spread', 0.48);
      spawnBullet(player.x, player.y - 18, (Math.random() - 0.5) * 40, -460, (syns.has('thermo_echo') ? 2.6 : 1.7) * dmgScale, 'napalm', { thermo: syns.has('thermo_echo'), life: 1.5 });
      shotsFired++;
    } else if (wepId === 'vortex') {
      if (!isEcho) AUDIO.playSfx('vortex', 0.48);
      spawnBullet(player.x, player.y - 20, 0, -195, 0.80 * dmgScale, 'vortex', { pierce: 99, life: 3.0 });
      shotsFired++;
    } else if (wepId === 'chakram') {
      const cnt = (lv >= 3 ? 2 : 1) + extraP;
      if (!isEcho) AUDIO.playSfx('saw', 0.42);
      for (let k = 0; k < cnt; k++) {
        spawnBullet(player.x, player.y - 16, (k % 2 === 0 ? 1 : -1) * (185 + k * 40), -520, 1.2 * dmgScale * st.bladeDmgMult, 'chakram', { pierce: 4, bounces: 3 + Math.floor(lv / 2), life: 2.4 });
        shotsFired++;
      }
    } else if (wepId === 'flak') {
      const cnt = 1 + (lv >= 4 ? 1 : 0) + extraP;
      if (!isEcho) AUDIO.playSfx('spread', 0.42);
      for (let k = 0; k < cnt; k++) {
        spawnBullet(player.x + (k - (cnt - 1) / 2) * 16, player.y - 18, (Math.random() - 0.5) * 50, -560, 1.1 * dmgScale, 'flak', { life: 0.52 + Math.random() * 0.25, shrapnel: 4 + lv });
        shotsFired++;
      }
    } else if (wepId === 'wingmen') {
      if (!isEcho) AUDIO.playSfx('shoot', 0.36);
      for (const ox of origins) {
        spawnBullet(ox - 18, player.y - 10, -135, -640 * spdM, 0.88 * dmgScale, 'wing', { pierce: (lv >= 4 ? 1 : 0) + bPierce, bounces: wb });
        spawnBullet(ox + 18, player.y - 10,  135, -640 * spdM, 0.88 * dmgScale, 'wing', { pierce: (lv >= 4 ? 1 : 0) + bPierce, bounces: wb });
        shotsFired += 2;
      }
    } else if (wepId === 'acid') {
      const cnt = (lv >= 3 ? 2 : 1) + extraP;
      if (!isEcho) AUDIO.playSfx('acid', 0.48);
      for (const ox of origins) for (let k = 0; k < cnt; k++) {
        spawnBullet(ox, player.y - 16, (Math.random() - 0.5) * 70, -540 * spdM, 1.0 * dmgScale, 'acid', { acid: true, pierce: bPierce, life: 1.4 });
        shotsFired++;
      }
    } else if (wepId === 'boomerang') {
      const isReaper = syns.has('phantom_reaper');
      if (!isEcho) AUDIO.playSfx('scythe', 0.48);
      for (const side of [-1, 1]) {
        spawnBullet(player.x + side * 12, player.y - 16, side * 190, -520, (isReaper ? 1.9 : 1.35) * dmgScale * st.bladeDmgMult, isReaper ? 'reaper' : 'scythe', { pierce: 6, boomerang: true, scytheSide: side, life: 2.0 });
        shotsFired++;
      }
    } else if (wepId === 'cluster') {
      if (!isEcho) AUDIO.playSfx('cluster', 0.50);
      spawnBullet(player.x, player.y - 18, (Math.random() - 0.5) * 35, -490, 1.6 * dmgScale, 'cluster', { clusterN: 5 + Math.floor(lv / 2), life: 1.4 });
      shotsFired++;
    } else if (wepId === 'prism_beam') {
      const archM = build.cls.id === 'architect' ? 1.3 : 1.0;
      if (!isEcho) AUDIO.playSfx('prism', 0.48);
      for (const ox of origins) { spawnBullet(ox, player.y - 20, 0, -820, 1.35 * dmgScale * archM, 'prism_beam', { pierce: 1 + bPierce, refracts: 3, life: 1.25 }); shotsFired++; }
    } else if (wepId === 'meteor') {
      const isAcidRain = syns.has('acid_rain');
      for (let k = 0; k < (lv >= 4 ? 2 : 1); k++) {
        let tx = 60 + Math.random() * (W - 120);
        if (enemies.length > 0) { const e = enemies[(Math.random() * enemies.length) | 0]; if (e.t >= 0 && !e.dead) tx = e.x; }
        else if (boss && !boss.dying) tx = boss.x;
        dropStarfallMeteor(tx, 2.3 * dmgScale, isAcidRain); shotsFired++;
      }
    } else if (wepId === 'chain_gun') {
      // NEW: Tether Chain Harpoon!
      if (!isEcho) AUDIO.playSfx('chain', 0.50);
      for (const ox of origins) {
        spawnBullet(ox, player.y - 18, 0, -760 * spdM, 1.25 * dmgScale, 'chain', { pierce: 2, chainShot: true, life: 1.6 });
        shotsFired++;
      }
    } else if (wepId === 'necro_orb') {
      // NEW: Wraith Siphon Orb!
      if (!isEcho) AUDIO.playSfx('necro', 0.48);
      const cnt = (lv >= 3 ? 2 : 1) + extraP;
      for (const ox of origins) for (let k = 0; k < cnt; k++) {
        spawnBullet(ox + (k - (cnt - 1) / 2) * 14, player.y - 16, (k - (cnt - 1) / 2) * 40, -560 * spdM, 1.2 * dmgScale, 'necro', { homing: true, necroShot: true, life: 2.2 });
        shotsFired++;
      }
    }

    // Mutation extras: Tailgun & Sidewinders
    if (!isEcho && fx.tailgun && wepId === build.cls.startWeapon) {
      spawnBullet(player.x - 16, player.y, -260, -240, 0.75 * dmgScale, 'wing', { life: 0.9 });
      spawnBullet(player.x + 16, player.y,  260, -240, 0.75 * dmgScale, 'wing', { life: 0.9 });
    }
    if (!isEcho && fx.sidewinder && wepId === build.cls.startWeapon) {
      spawnBullet(player.x - 14, player.y - 8, -480, -80, 0.85 * dmgScale, 'spread', { bounces: 1, life: 1.2 });
      spawnBullet(player.x + 14, player.y - 8,  480, -80, 0.85 * dmgScale, 'spread', { bounces: 1, life: 1.2 });
    }
  }

  function tickPlayerWeapons(dt, st) {
    const firing = (keys[' '] || keys['z'] || keys['arrowup']);
    const rateMult = st.rofMult * (player.rapidTimer > 0 ? 1.55 : 1.0) * (player.overdriveTimer > 0 ? 1.75 : 1.0);
    const origins = getFireOrigins();

    const BASE_CD = {
      pulse: 0.16, shotgun: 0.48, railgun: 0.62, missiles: 0.72, tesla: 0.40, sawblade: 0.78,
      cryo: 0.28, napalm: 0.92, vortex: 1.75, chakram: 0.44, flak: 0.54, wingmen: 0.26,
      acid: 0.24, boomerang: 0.66, cluster: 0.88, prism_beam: 0.34, meteor: 1.05,
      chain_gun: 0.34, necro_orb: 0.36
    };

    const eff = { ...build.weapons };
    if (player.spreadTimer > 0) eff.shotgun = Math.max(eff.shotgun || 0, 2);
    if (player.laserTimer > 0)  eff.railgun = Math.max(eff.railgun || 0, 2);
    if (player.homingTimer > 0) eff.missiles = Math.max(eff.missiles || 0, 2);

    for (const [wid, lv] of Object.entries(eff)) {
      if (wid === 'orbital_saws') continue;
      wepCds[wid] = Math.max(0, (wepCds[wid] || 0) - dt);
      if (firing && wepCds[wid] <= 0 && bCount < MAX_BULLETS - 20) {
        wepCds[wid] = Math.max(0.075, (BASE_CD[wid] || 0.35) / (rateMult * (1 + (lv - 1) * 0.08)));
        fireWeaponVolley(wid, lv, st, origins, false);
        if (st.echoChance > 0 && Math.random() < st.echoChance) fireWeaponVolley(wid, lv, st, origins, true);
      }
    }

    // Vehicle Special Auto-Weapons
    vehSpecialCd -= dt;
    if (firing && vehSpecialCd <= 0) {
      const bw = build.veh.bonusWeapon;
      if (bw === 'shoulder_rockets') { vehSpecialCd = 1.3 / rateMult; fireWeaponVolley('missiles', 1, st, origins, true); }
      else if (bw === 'solar_lance') { vehSpecialCd = 2.2 / rateMult; fireWeaponVolley('railgun', 2, st, [player.x], false); }
      else if (bw === 'prism_needles') { vehSpecialCd = 0.72 / rateMult; fireWeaponVolley('prism_beam', 1, st, [player.x - 14, player.x + 14], true); }
      else if (bw === 'carpet_bombs') { vehSpecialCd = 1.55 / rateMult; fireWeaponVolley('cluster', 1, st, [player.x], true); }
      else if (bw === 'ufo_pulse') { vehSpecialCd = 1.9 / rateMult; triggerChainLightning(player.x, player.y, 1.8 * st.dmgMult, 4, null, '#a8ff33'); }
      else if (bw === 'bio_spit') { vehSpecialCd = 0.65 / rateMult; fireWeaponVolley('acid', 1, st, [player.x], true); }
      else if (bw === 'auto_vortex') { vehSpecialCd = 2.8 / rateMult; fireWeaponVolley('vortex', 1, st, [player.x], true); }
    }

    if (build.cls.id === 'astromancer') {
      build.astroMeteorCd -= dt;
      if (build.astroMeteorCd <= 0 && (enemies.length > 0 || (boss && !boss.dying))) { build.astroMeteorCd = 4.5; fireWeaponVolley('meteor', 1, st, origins, true); }
    }
  }

  // =========================================================
  // 9. RUN LIFECYCLE, 6 GALAXIES & INTERMISSION NODES
  // =========================================================
  function selectGalaxyByIdx(idx) {
    curGalaxyIdx = idx % CFG.GALAXIES.length;
    curGalaxy = CFG.GALAXIES[curGalaxyIdx];
  }

  function startNewRun() {
    const d = STORE.get();
    mode = d.mode || 'ODYSSEY';
    diffCfg = CFG.DIFFICULTIES[d.difficulty] || CFG.DIFFICULTIES.VETERAN || Object.values(CFG.DIFFICULTIES)[0];
    dailyMut = d.dailyMutator ? CFG.getDailyMutator().id : null;
    const gIdx = CFG.GALAXIES.findIndex(g => g.id === d.startGalaxy);
    selectGalaxyByIdx(gIdx >= 0 ? gIdx : 0);

    const cls = UI.getActiveClass(), veh = UI.getActiveVehicle();
    const skillB = STORE.getSkillTreeBonuses();
    build = ROGUE.createRunBuild(cls, veh, skillB);
    if (veh.bonusWeapon === 'built_saws') build.weapons.orbital_saws = 1;
    if (dailyMut === 'synergy_chaos') {
      for (let k = 0; k < 2; k++) {
        const rw = CFG.WEAPONS[(Math.random() * CFG.WEAPONS.length) | 0].id;
        build.weapons[rw] = (build.weapons[rw] || 0) + 1;
      }
    }

    wepCds = {}; vehSpecialCd = 0.5; pulseShotCounter = 0;
    score = 0; stage = 1; bossCounter = 0; threatLv = 1; runTime = 0; endlessBossTimer = 75;
    nextExtraLife = 45000; runKills = 0; runCredits = 0; runBosses = 0; shotsFired = 0; shotsHit = 0;
    combo = 0; comboTimer = 0; maxCombo = 0; paused = false; isEliteSector = false;

    let baseHp = veh.hp + (cls.id === 'behemoth' ? 4 : 0) + (skillB.maxHp || 0);
    if (dailyMut === 'glass_odyssey') baseHp = Math.min(2, baseHp);
    player.maxLives = Math.max(1, baseHp);
    player.lives = player.maxLives;
    player.x = W / 2; player.dual = false;
    player.bombs = Math.min(4, 1 + (skillB.addNova || 0));
    player.shieldHp = Math.min(6, veh.shield + (cls.id === 'behemoth' ? 2 : 0) + (skillB.addShield || 0));
    player.shieldTimer = player.shieldHp > 0 ? 22 : 0;
    player.spreadTimer = 0; player.laserTimer = 0; player.homingTimer = 0; player.rapidTimer = 0;
    player.timeTimer = 0; player.droneTimer = 0; player.overdriveTimer = 0; player.rageTimer = 0;
    player.fortressTimer = 0; player.jackpotTimer = 0; player.triMirrorTimer = 0;
    player.activeCd = 0; player.activeMaxCd = cls.activeCd; player.invuln = 1.6;

    bCount = 0; ebCount = 0; enemies.length = 0; powerups.length = 0;
    arcs.length = 0; fireZones.length = 0; allyTurrets.length = 0; ghostAllies.length = 0; chains.length = 0; boss = null;
    cachedStats = ROGUE.computeStats(build, combo, player, dailyMut);
    player.hitbox = cachedStats.hitbox;

    csValEl.textContent = STORE.get().credits.toLocaleString();
    csDeltaEl.textContent = '';
    csWrap.classList.remove('hidden');

    // Warfare Capstone: APEX ARSENAL free starting draft!
    if (skillB.startDraft > 0) {
      openDraftModal('APEX ARSENAL // BONUS STARTING DRAFT', false, () => beginCurrentModeStage());
    } else {
      beginCurrentModeStage();
    }
  }

  function beginCurrentModeStage() {
    if (mode === 'BOSSRUSH') {
      openDraftModal(`BOSS #${bossCounter + 1} PREP // DRAFT 1`, true, () => {
        openDraftModal(`BOSS #${bossCounter + 1} PREP // DRAFT 2`, true, () => startBossStage());
      });
      return;
    }
    startCombatStage(false);
  }

  function openDraftModal(title, isEliteOrBoss, onDone) {
    state = 'DRAFT'; bCount = 0; ebCount = 0;
    AUDIO.playSfx('draft', 0.85);
    const present = () => {
      const choices = ROGUE.generateDraftChoices(build, isEliteOrBoss);
      UI.showDraft(title, build, choices, (picked) => {
        ROGUE.applyChoice(build, picked, player);
        cachedStats = ROGUE.computeStats(build, combo, player, dailyMut);
        player.hitbox = cachedStats.hitbox;
        if (picked.kind === 'synergy') {
          AUDIO.playSfx('synergy', 1.0); screenFlash(picked.color, 0.40);
          spawnPopup(W / 2, H / 2 - 40, `⚡ ${picked.name}!`, picked.color, 18, 1.6, true);
        } else AUDIO.playSfx('buy', 0.85);
        if (onDone) onDone();
      }, () => {
        if (build.rerolls <= 0) return;
        build.rerolls--; AUDIO.playSfx('coin', 0.7); present();
      }, (cardToBanish) => {
        if (build.banishes <= 0) return;
        build.banishes--; build.banished.add(cardToBanish.id);
        AUDIO.playSfx('hit', 0.7); present();
      });
    };
    present();
  }

  function openIntermissionMap() {
    state = 'EVENT'; bCount = 0; ebCount = 0;
    // Rotate Galaxy every 3 stages so players explore all 6 Galaxies!
    if (stage % 3 === 0) selectGalaxyByIdx(curGalaxyIdx + 1);
    // Boss Gate every 3rd stage (Stages 3, 6, 9, 12... -> 10 unique bosses rapidly experienced!)
    if (stage % 3 === 0) { startBossStage(); return; }

    const nodes = ROGUE.generateRouteNodes(stage);
    const cards = nodes.map(n => ({
      icon: n.icon, color: n.color, name: n.name, badge: n.sub, desc: n.desc, btnText: 'JUMP →',
      onClick: () => {
        AUDIO.playSfx('stage_start', 0.75);
        UI.hideOverlay();
        if (n.id === 'standard') startCombatStage(false);
        else if (n.id === 'elite') startCombatStage(true);
        else if (n.id === 'bonus') startBonusStage();
        else if (n.id === 'merchant') openMerchant();
        else if (n.id === 'shrine') openShrine();
      }
    }));
    AUDIO.playBgm('bgm_shop', 1.1);
    UI.showEventScreen(`GALAXY: ${curGalaxy.name} // SECTOR ${stage}`, 'Choose your next jump destination', player, cards, false, null);
  }

  function openMerchant() {
    const stock = ROGUE.generateMerchantStock(build, cachedStats ? cachedStats.shopDisc : 0);
    const renderShop = () => {
      const d = STORE.get();
      const cards = stock.map(it => ({
        icon: it.kind === 'service' ? '♥' : (it.kind === 'relic' ? '◆' : '⚔'),
        color: it.color, name: it.name, badge: it.badge || 'SUPPLY', desc: it.desc,
        btnText: it.bought ? '✓ SOLD' : `${it.cost} ✦`,
        disabled: it.bought || d.credits < it.cost,
        onClick: () => {
          if (it.bought || d.credits < it.cost) return;
          d.credits -= it.cost; it.bought = true; STORE.save(); AUDIO.playSfx('buy', 0.95);
          if (it.id === 'heal_hp') player.lives = Math.min(player.maxLives, player.lives + 1);
          else if (it.id === 'buy_shd') { player.shieldHp = Math.min(6, player.shieldHp + 2); player.shieldTimer = 22; }
          else if (it.id === 'buy_nova') player.bombs = Math.min(4, player.bombs + 1);
          else ROGUE.applyChoice(build, it, player);
          cachedStats = ROGUE.computeStats(build, combo, player, dailyMut);
          csValEl.textContent = d.credits.toLocaleString();
          renderShop();
        }
      }));
      UI.showEventScreen('🛒 BLACK MARKET MERCHANT', 'Trade Starlight ✦ for rare relics, weapons & repairs', player, cards, true, () => startCombatStage(false));
    };
    renderShop();
  }

  function openShrine() {
    const cards = [
      {
        icon: '☣', color: '#ff1a3c', name: 'ALTAR OF BLOOD', badge: 'HIGH RISK',
        desc: 'Sacrifice 1 HP to receive TWO instant Epic Relic/Power-Up Drafts!', btnText: 'SACRIFICE (-1 HP)',
        disabled: player.lives <= 1,
        onClick: () => {
          player.lives = Math.max(1, player.lives - 1); AUDIO.playSfx('boss_warn', 0.8); UI.hideOverlay();
          openDraftModal('ALTAR BLESSING // DRAFT 1', true, () => openDraftModal('ALTAR BLESSING // DRAFT 2', true, () => startCombatStage(false)));
        }
      },
      {
        icon: '✦', color: '#00ffdd', name: 'FOUNTAIN OF STARLIGHT', badge: 'SAFE',
        desc: 'Restore +1 HP, +2 Shields & gain +120 ✦ Starlight Credits.', btnText: 'DRINK',
        onClick: () => {
          player.lives = Math.min(player.maxLives, player.lives + 1); player.shieldHp = Math.min(6, player.shieldHp + 2);
          earnStarlight(120); AUDIO.playSfx('victory', 0.85); UI.hideOverlay(); startCombatStage(false);
        }
      },
      {
        icon: '🎲', color: '#a855ff', name: 'SHRINE OF CHAOS', badge: 'MYSTERY',
        desc: 'Gain +2 Free Rerolls, +2 Banishes & 1 Random Relic immediately!', btnText: 'GAMBLE',
        onClick: () => {
          build.rerolls += 2; build.banishes += 2;
          const r = CFG.RELICS[(Math.random() * CFG.RELICS.length) | 0];
          ROGUE.applyChoice(build, { kind: 'relic', id: r.id }, player);
          AUDIO.playSfx('synergy', 0.85); UI.hideOverlay(); startCombatStage(false);
        }
      }
    ];
    UI.showEventScreen('⛩ ANCIENT VOID SHRINE', 'Choose a blessing from the abyss', player, cards, false, null);
  }

  // SPAWN GALAXY MONSTERS + CONTINUOUS ESCALATING REINFORCEMENTS!
  function spawnGalaxySquad(count, eliteChance, fromSides = true) {
    if (enemies.length >= 110) return; // Hard cap for locked 60+ FPS!
    const roster = curGalaxy.enemies;
    const hpScale = (1 + (threatLv - 1) * 0.24 + (stage - 1) * 0.16) * (diffCfg.id === 'NIGHTMARE' ? 1.25 : 1.0);
    const affixes = ['ARMORED', 'SPLITTER', 'ENRAGED', 'SHIELDED', 'TELEPORTER'];

    for (let k = 0; k < count; k++) {
      if (enemies.length >= 110) break;
      const eType = roster[k % roster.length];
      const isElite = Math.random() < eliteChance;
      const affix = isElite ? affixes[(Math.random() * affixes.length) | 0] : null;
      const baseHp = (k % 3 === 2 ? 2.8 : (k % 3 === 1 ? 1.6 : 1.15)) * hpScale * (isElite ? (affix === 'ARMORED' ? 3.2 : 2.1) : 1.0);
      const col = k % 9, row = Math.floor(k / 9) % 5;
      const homeX = 56 + col * 52, homeY = 88 + row * 38;
      const fromLeft = (k % 2 === 0);
      enemies.push({
        uid: nextUid++, kind: eType, sprite: 'enemies/' + eType,
        isElite, affix, hp: Math.max(1, Math.round(baseHp)), maxHp: Math.max(1, Math.round(baseHp)),
        pts: isElite ? 350 : 90, starVal: isElite ? 14 : 4,
        col, row, homeX, homeY,
        x: fromSides ? (fromLeft ? -25 : W + 25) : homeX,
        y: fromSides ? (-20 - (k % 6) * 18) : -30,
        angle: 0, mode: 'ENTERING', t: -0.05 * (k % 12), fromLeft, diveT: 0,
        diveOriginX: homeX, diveOriginY: homeY, diveTargetX: W / 2,
        shotsLeft: isElite ? 3 : 1, animOffset: Math.random() * 10,
        burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, blinkCd: 2.2, dead: false
      });
    }
  }

  function startCombatStage(eliteFlag) {
    isEliteSector = eliteFlag;
    bCount = 0; ebCount = 0; enemies.length = 0; fireZones.length = 0; allyTurrets.length = 0; chains.length = 0; boss = null;
    state = 'STAGE_INTRO'; stateTimer = 1.45;
    diveTimer = Math.max(0.38, 1.15 / diffCfg.diveRate);
    formFireTimer = Math.max(0.55, 1.40 / diffCfg.fireRate);
    reinforceTimer = mode === 'ENDLESS' ? 3.8 : 6.2;

    AUDIO.playSfx('stage_start', 0.80);
    AUDIO.playBgm(curGalaxy.bgm, 1.15);

    const baseCount = Math.min(54, 28 + stage * 4 + (eliteFlag ? 10 : 0));
    const eliteChance = (dailyMut === 'elite_crisis' ? 0.42 : (eliteFlag ? 0.34 : Math.min(0.28, 0.06 + stage * 0.025)));
    spawnGalaxySquad(baseCount, eliteChance, true);
  }

  function startBonusStage() {
    bCount = 0; ebCount = 0; enemies.length = 0; boss = null;
    state = 'BONUS_INTRO'; stateTimer = 1.8; bonusHits = 0; bonusTotal = 40;
    AUDIO.playSfx('victory', 0.85); AUDIO.playBgm('bgm_bonus', 1.1);
    for (let wave = 0; wave < 5; wave++) {
      for (let k = 0; k < 8; k++) {
        enemies.push({
          uid: nextUid++, kind: 'bonus', sprite: 'enemies/bonus_prism', isElite: false, affix: null,
          wave, idxInWave: k, hp: 1, maxHp: 1, pts: 180, starVal: 4,
          x: -60, y: -60, angle: 0, mode: 'BONUS_PATH', t: -(0.35 + wave * 2.9 + k * 0.18),
          animOffset: k * 0.3, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, dead: false
        });
      }
    }
  }

  function startBossStage() {
    bCount = 0; ebCount = 0; enemies.length = 0; fireZones.length = 0; chains.length = 0;
    state = 'BOSS_INTRO'; stateTimer = 2.3;
    boss = BOSSES.createBoss(bossCounter, diffCfg, W, 0);
    if (dailyMut === 'synergy_chaos') { boss.hp = Math.round(boss.hp * 1.5); boss.maxHp = boss.hp; }
    // Switch galaxy backdrop to match this Boss's home galaxy & CROSSFADE into Boss's unique theme!
    const bgIdx = CFG.GALAXIES.findIndex(g => g.id === boss.spec.galaxy);
    if (bgIdx >= 0) selectGalaxyByIdx(bgIdx);
    AUDIO.playSfx('boss_warn', 1.0);
    AUDIO.playBgm(boss.spec.bgm, 1.25);
  }

  function damageBossCore(dmg) {
    if (!boss || boss.dying) return;
    let m = (boss.acidTimer > 0 ? 1.4 : 1.0) * (boss.markedTimer > 0 ? 2.5 : 1.0) * (cachedStats ? cachedStats.bossDmgMult : 1.0);
    boss.hp -= dmg * m; boss.flash = 0.05;
    if (boss.hp <= 0) handleBossDefeated();
  }

  function handleBossDefeated() {
    if (!boss || boss.dying) return;
    boss.dying = true; boss.dyingTimer = 1.8; ebCount = 0; runBosses++; bossCounter++; build.rerolls++;
    AUDIO.playSfx('boss_boom', 1.0); addShake(14, 1.2); screenFlash('#ffffff', 0.55);
    spawnRing(boss.x, boss.y, 260, 'ringRed', 0.55);
    addScore(boss.spec.scoreBonus + stage * 400, boss.x, boss.y - 16, '#38e8ff', 19);
    earnStarlight(boss.spec.bounty);

    const d = STORE.get();
    STORE.discover('bosses', boss.spec.id);
    d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1;
    if (d.difficulty === 'ACE' || d.difficulty === 'NIGHTMARE') d.stats.aceBossClears = (d.stats.aceBossClears || 0) + 1;
    if (stage > d.stats.maxStageCleared) d.stats.maxStageCleared = stage;
    d.stats.stagesClearedTotal = (d.stats.stagesClearedTotal || 0) + 1;
    STORE.save();
  }

  // =========================================================
  // 10. DEFERRED NON-RECURSIVE DAMAGE & DEATH PROCESSOR (0 CRASHES!)
  // =========================================================
  function applyEnemyDamage(e, rawDmg, fromAoE = false, bulletVx = 0, elem = 'normal') {
    if (!e || e.dead) return;
    const st = cachedStats, fx = st.fx;
    let dmg = rawDmg;
    if (e.isElite) dmg *= st.eliteDmgMult;
    if (e.markedTimer > 0) dmg *= 2.5;
    if (e.acidTimer > 0) dmg *= 1.40;
    if (e.chillTimer > 0 && fx.chillBonus) dmg *= (1 + fx.chillBonus);
    if (fx.chaosDmg) dmg *= (0.5 + Math.random() * 3.0);

    // Elemental Mastery: +80% dmg if enemy has 2+ statuses
    const statusCnt = (e.burnTimer > 0 ? 1 : 0) + (e.chillTimer > 0 ? 1 : 0) + (e.acidTimer > 0 ? 1 : 0);
    if (fx.elemMaster && statusCnt >= 2) dmg *= (1 + fx.elemMaster);

    // Crit Roll (including Gambler 5x JACKPOT & Over-Crit!)
    let isCrit = false;
    const effCrit = player.jackpotTimer > 0 ? 1.0 : st.critChance;
    if (!fromAoE && Math.random() < effCrit) {
      isCrit = true;
      const isJackpot = build.cls.id === 'gambler' && Math.random() < 0.25;
      const absZero = build.synergies.has('chrono_shatter') && e.chillTimer > 0;
      dmg *= isJackpot ? 5.0 : (absZero ? 3.5 : (effCrit > 1.0 ? st.critMult * 1.5 : st.critMult));
      if (isJackpot) spawnPopup(e.x, e.y - 16, 'JACKPOT 5x!', '#ffe44d', 12, 0.55);
      if (fx.critNova || absZero) {
        spawnRing(e.x, e.y, 70, absZero ? 'ringCyan' : 'ringMagenta', 0.24);
        const r2 = 70 * 70;
        for (let k = 0; k < enemies.length; k++) {
          const ne = enemies[k];
          if (ne !== e && !ne.dead && ne.t >= 0 && (ne.x - e.x) ** 2 + (ne.y - e.y) ** 2 < r2) {
            ne.hp -= rawDmg * 0.9; if (ne.hp <= 0) ne.dead = true;
          }
        }
      }
    }

    // Status applications
    if (elem === 'cryo' || (st.chillChance > 0 && Math.random() < st.chillChance)) e.chillTimer = Math.max(e.chillTimer, 3.5);
    if (elem === 'acid' || (st.acidChance > 0 && Math.random() < st.acidChance)) e.acidTimer = Math.max(e.acidTimer, 4.2);
    if (elem === 'burn' || (st.burnChance > 0 && Math.random() < st.burnChance)) e.burnTimer = Math.max(e.burnTimer, 3.2);

    // Shielded Elite / Firewall frontal reduction (unless Armor Piercer!)
    if ((e.affix === 'SHIELDED' || e.kind === 'cyber_wall' || e.kind === 'aegis_paladin') && !fromAoE && !fx.armorPierce && e.acidTimer <= 0 && Math.abs(bulletVx) < 20 && dmg < 1.5) {
      dmg *= 0.45;
    }

    e.hp -= dmg;
    // Guillotine / Assassin Execute check!
    if (st.executePct > 0 && e.hp > 0 && (e.hp / e.maxHp) <= st.executePct) e.hp = 0;

    // Chain Warden / Tether Shared Damage (non-recursive!)
    if (!fromAoE && chains.length > 0) {
      for (let i = 0; i < chains.length; i++) {
        const c = chains[i];
        const other = c.a === e ? c.b : (c.b === e ? c.a : null);
        if (other && !other.dead) { other.hp -= dmg * 0.48; if (other.hp <= 0) other.dead = true; }
      }
    }

    if (e.hp <= 0) {
      e.dead = true;
      e.killedByCrit = isCrit;
    } else {
      AUDIO.playSfx('hit', 0.45);
      if (isCrit) spawnPopup(e.x, e.y - 10, 'CRIT!', '#ff44ee', 10, 0.35);
    }
  }

  // Single flat pass per frame processes ALL deaths safely — ZERO recursion, ZERO array-splice crashes!
  function processEnemyDeaths() {
    const st = cachedStats, fx = st.fx, d = STORE.get();
    const toSplit = [];

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e.dead) continue;

      const ex = e.x, ey = e.y;
      runKills++; d.stats.totalKills = (d.stats.totalKills || 0) + 1;
      if (e.isElite) d.stats.elitesKilled = (d.stats.elitesKilled || 0) + 1;

      combo++; comboTimer = fx.comboFlow ? 5.0 : 2.5;
      if (combo > maxCombo) maxCombo = combo;
      if (combo > d.stats.bestCombo) d.stats.bestCombo = combo;

      // Combo Rail-Surge mutation
      if (fx.comboLaser && combo >= build.comboLaserMark + 10) {
        build.comboLaserMark = combo;
        spawnBullet(player.x, player.y - 24, 0, -1180, 3.5 * st.dmgMult, 'laser', { pierce: 8, life: 1.0 });
      }

      // Kill-streak Shield/HP sustain
      if (fx.siphonKills && ++build.killsForSiphon >= 26) {
        build.killsForSiphon = 0;
        if (player.shieldHp < 6) { player.shieldHp++; player.shieldTimer = 18; }
      }
      if (build.cls.id === 'berserker' && ++build.killsForBerserk >= 22) {
        build.killsForBerserk = 0; player.shieldHp = Math.min(6, player.shieldHp + 1); player.shieldTimer = 18;
      }
      if (build.veh.bonusWeapon === 'bio_spit' && ++build.killsForBio >= 18) {
        build.killsForBio = 0; player.shieldHp = Math.min(6, player.shieldHp + 1);
      }

      AUDIO.playSfx(combo >= 8 ? 'kill_hi' : 'kill', e.isElite ? 0.78 : 0.55);
      spawnKillFx(ex, ey, [curGalaxy.accent, '#ffe44d', '#ffffff'], e.isElite);
      addScore(e.pts * getMultiplier(), ex, ey, e.killedByCrit ? '#ff44ee' : '#ffe44d', e.isElite ? 13 : 10);

      // SILENT AUTO-COLLECT STARLIGHT!
      earnStarlight(e.starVal * (player.jackpotTimer > 0 ? 2 : 1));

      if (e.kind === 'bonus') bonusHits++;
      else {
        const dropCh = e.isElite ? 0.30 : 0.032;
        if (Math.random() < dropCh) {
          const keysD = Object.keys(CFG.POWER_DROPS);
          powerups.push({ x: Math.max(28, Math.min(W - 28, ex)), y: ey, type: keysD[(Math.random() * keysD.length) | 0], phase: Math.random() * 6.28 });
        }
      }

      // Starlight Surge Synergy
      if (build.synergies.has('star_overdrive')) {
        build.starSurgeTimer = 3.0;
        if (Math.random() < 0.35) spawnBullet(player.x, player.y - 16, (Math.random() - 0.5) * 140, -320, 1.4 * st.dmgMult, 'starbolt', { homing: true, life: 2.0 });
      }

      // Necromancer / Soul Harvester Ghost Ally Resurrection!
      if (st.killGhost > 0 && Math.random() < st.killGhost) {
        const giant = fx.ghostCap && (++build.killsForGiantGhost % 12 === 0);
        spawnGhostAlly(ex, ey, giant);
      }
      // Kill-Trigger Mutations (non-recursive!)
      if (fx.killVolt && arcs.length < 18) triggerChainLightning(ex, ey, 1.2 * st.dmgMult, fx.killVolt, e, '#ffe44d');
      if (fx.killAcid) spawnFireZone(ex, ey, 38, 2.0, true);
      if (e.burnTimer > 0 && build.cls.id === 'pyromancer') {
        spawnRing(ex, ey, 65, 'ringRed', 0.22);
        for (let k = 0; k < enemies.length; k++) if (!enemies[k].dead && (enemies[k].x - ex) ** 2 + (enemies[k].y - ey) ** 2 < 65 * 65) enemies[k].hp -= 2.0;
      }
      if ((e.acidTimer > 0 || e.burnTimer > 0 || e.chillTimer > 0) && build.cls.id === 'alchemist') {
        for (let k = 0; k < enemies.length; k++) if (!enemies[k].dead && (enemies[k].x - ex) ** 2 + (enemies[k].y - ey) ** 2 < 78 * 78) {
          if (e.acidTimer > 0) enemies[k].acidTimer = 3.8; if (e.burnTimer > 0) enemies[k].burnTimer = 2.8;
        }
      }

      // Chain Warden Explosion: linked neighbors take blast damage (+ Soul Shackles raises ghosts!)
      for (let c = chains.length - 1; c >= 0; c--) {
        if (chains[c].a === e || chains[c].b === e) {
          const other = chains[c].a === e ? chains[c].b : chains[c].a;
          if (other && !other.dead) {
            other.hp -= 3.2 * st.dmgMult;
            spawnRing(other.x, other.y, 48, 'ringGold', 0.22);
            if (build.synergies.has('soul_chains')) spawnGhostAlly(other.x, other.y, false);
          }
          swapRemove(chains, c);
        }
      }

      // Acid Blob / Splitter Affix: splits into 2 mini-blobs on death!
      if ((e.kind === 'acid_blob' || e.affix === 'SPLITTER') && !e.isMini && enemies.length + toSplit.length < 105) {
        for (const sx of [-18, 18]) {
          toSplit.push({
            uid: nextUid++, kind: e.kind, sprite: e.sprite, isElite: false, affix: null, isMini: true,
            hp: Math.max(1, Math.round(e.maxHp * 0.35)), maxHp: Math.max(1, Math.round(e.maxHp * 0.35)),
            pts: 45, starVal: 2, col: e.col, row: e.row, homeX: Math.max(40, Math.min(W - 40, ex + sx)), homeY: Math.min(260, ey),
            x: ex + sx, y: ey, angle: 0, mode: 'DIVING', t: 1, diveT: 0.45,
            diveOriginX: ex + sx, diveOriginY: ey, diveTargetX: player.x, shotsLeft: 0,
            animOffset: Math.random() * 10, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, blinkCd: 9, dead: false
          });
        }
      }
      // Magma Core bursts radial warning sparks on death!
      if (e.kind === 'magma_core' && Math.random() < 0.45) {
        for (let k = 0; k < 4; k++) fireEnemyRadial(ex, ey, (k / 4) * 6.283185 + 0.4, 155 * diffCfg.bulletSpeed, 4);
      }

      swapRemove(enemies, i);
    }

    for (let i = 0; i < toSplit.length; i++) enemies.push(toSplit[i]);
  }

  function fireEnemyAimed(ex, ey, speedMult = 1, angleOffset = 0, spriteIdx = 0) {
    let tx = player.x;
    if ((diffCfg.id === 'ACE' || diffCfg.id === 'NIGHTMARE') && Math.random() < 0.55) {
      tx += ((keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0)) * 68;
    }
    const mutSpd = dailyMut === 'bullet_blitz' ? 1.35 : 1.0;
    const spd = Math.min(430, (215 + stage * 11 + threatLv * 7) * diffCfg.bulletSpeed * speedMult * mutSpd);
    const ang = Math.atan2(player.y - ey, tx - ex) + (Math.random() - 0.5) * 0.10 + angleOffset;
    spawnEBullet(ex, ey, Math.cos(ang) * spd, Math.sin(ang) * spd, 5.5, spriteIdx, false, false, 0, 0, 7.0);
  }

  function fireEnemyRadial(ex, ey, ang, speed, spriteIdx = 3, opts = {}) {
    spawnEBullet(ex, ey, Math.cos(ang) * speed, Math.sin(ang) * speed, spriteIdx === 7 ? 7 : 5.5, spriteIdx,
      !!opts.bounce, !!opts.homing, opts.curve || 0, opts.hp || 0, 7.0);
  }

  function hitPlayer(ramEnemy = null) {
    if (player.invuln > 0) {
      if (ramEnemy && (player.fortressTimer > 0 || build.cls.id === 'behemoth' || build.veh.bonusWeapon === 'leviathan_hull')) {
        applyEnemyDamage(ramEnemy, 15 * cachedStats.dmgMult, true);
      }
      return;
    }
    if (state !== 'PLAYING' && state !== 'BOSS_PLAY') return;
    const st = cachedStats, fx = st.fx;

    // Behemoth / Leviathan / Thorns ram crush!
    if (ramEnemy && (build.cls.id === 'behemoth' || build.veh.bonusWeapon === 'leviathan_hull' || fx.thorns)) {
      applyEnemyDamage(ramEnemy, 18 * st.dmgMult, true);
      if (player.shieldHp > 0) { player.shieldHp--; player.invuln = 0.7 * st.invulnMult; AUDIO.playSfx('shield', 0.85); spawnRing(player.x, player.y, 130, 'ringGold', 0.28); return; }
    }

    if (player.shieldHp > 0) {
      player.shieldHp--;
      player.invuln = (build.veh.id === 'spectre' ? 1.8 : 0.85) * st.invulnMult;
      AUDIO.playSfx('shield', 0.9); addShake(6, 0.16);
      spawnRing(player.x, player.y, (build.veh.bonusWeapon === 'ram_nova' || fx.hitNova) ? 185 : 88, 'ringCyan', 0.28);
      if (fx.hitSlow) player.timeTimer = Math.max(player.timeTimer, fx.hitSlow);
      if (build.veh.bonusWeapon === 'ram_nova' || fx.hitNova) {
        for (let i = 0; i < enemies.length; i++) if (!enemies[i].dead && (enemies[i].x - player.x) ** 2 + (enemies[i].y - player.y) ** 2 < 190 * 190) applyEnemyDamage(enemies[i], 8, true);
      }
      return;
    }

    combo = 0;
    if (player.dual) { player.dual = false; player.invuln = 1.6 * st.invulnMult; AUDIO.playSfx('kill', 0.85); spawnPopup(player.x, player.y - 26, 'WINGMAN LOST!', '#ff5c7c', 12, 0.9, true); return; }

    player.lives--; ebCount = 0;
    if (fx.hitSlow) player.timeTimer = Math.max(player.timeTimer, fx.hitSlow);

    // Phoenix Protocol / Bastion Keystone IMMORTAL CORE cheat-death!
    if (player.lives <= 0 && build.revivesLeft > 0) {
      build.revivesLeft--;
      player.lives = Math.max(1, Math.ceil(player.maxLives * 0.5));
      player.shieldHp = Math.min(6, player.shieldHp + 2);
      player.invuln = 3.0;
      AUDIO.playSfx('synergy', 1.0); screenFlash('#ffe44d', 0.55); spawnRing(player.x, player.y, 400, 'ringGold', 0.5);
      spawnPopup(W / 2, H / 2 - 20, '★ PHOENIX REVIVE! ★', '#ffe44d', 18, 1.6, true);
      for (let i = 0; i < enemies.length; i++) if (!enemies[i].dead) applyEnemyDamage(enemies[i], 10, true);
      return;
    }

    AUDIO.playSfx('player_die', 1.0); addShake(13, 0.36); screenFlash('#ff1a3c', 0.45);
    spawnRing(player.x, player.y, 120, 'ringRed', 0.4);
    if (player.lives <= 0) finishRun();
    else { state = 'PLAYER_DEAD'; stateTimer = 1.5; }
  }

  function finishRun() {
    state = 'GAME_OVER';
    csWrap.classList.add('hidden');
    const d = STORE.get(), prevHigh = d.highScore;
    if (score > d.highScore) d.highScore = score;
    const xpMult = diffCfg.xpMult * (1 + (cachedStats ? (cachedStats.fx.xpGain || 0) : 0));
    const xpEarned = Math.round((score / 32 + runKills * 5 + runBosses * 260) * xpMult);
    STORE.addClassXp(build.cls.id, xpEarned);
    const rankRes = STORE.addXp(xpEarned);
    if (maxCombo > d.stats.bestCombo) d.stats.bestCombo = maxCombo;
    STORE.save();
    UI.showGameOver({
      score, stage, kills: runKills, maxCombo, threatLv, bossesSlain: runBosses,
      mode, creditsEarned: runCredits, xpEarned, newHigh: score > 0 && score >= prevHigh, rankResult: rankRes, build
    });
  }

  // =========================================================
  // 11. MAIN UPDATE LOOP
  // =========================================================
  function update(dt) {
    globalTime += dt;
    UI.tickPreview(dt);

    // Silent corner Starlight pulse decay
    if (csPulseTimer > 0) {
      csPulseTimer -= dt;
      if (csPulseTimer <= 0) { csWrap.classList.remove('pulse'); csDeltaEl.textContent = ''; csAccumDelta = 0; }
    }

    // 60+ FPS Adaptive Governor (AUTO mode scales smoothly ULTRA -> HIGH -> MED -> TOASTER)
    fpsFrames++; fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      fpsAvg = Math.round(fpsFrames / fpsAccum); fpsFrames = 0; fpsAccum = 0;
      if ((STORE.get().settings.gfxMode || 0) === 0 && !paused && state !== 'MENU' && state !== 'DRAFT' && state !== 'EVENT') {
        if (fpsAvg < 54) {
          if (++lowFpsStreak >= 2 && activeTier > 0) {
            activeTier--; lowFpsStreak = 0;
            crtEl.classList.toggle('off', STORE.get().settings.crtOn === false || activeTier === 0);
          }
        } else lowFpsStreak = Math.max(0, lowFpsStreak - 1);
      }
    }

    const warpMult = (state === 'STAGE_INTRO' || state === 'BONUS_INTRO' || state === 'BOSS_INTRO') ? 3.5 : (player.timeTimer > 0 ? 0.35 : 1.0);
    starSlowY = (starSlowY + 34 * warpMult * dt) % H;
    starFastY = (starFastY + 106 * warpMult * dt) % H;
    if (activeTier >= 2) {
      nebulaY1 += 18 * warpMult * dt; nebulaY2 += 12 * warpMult * dt;
      if (nebulaY1 > H) nebulaY1 = -540; if (nebulaY2 > H) nebulaY2 = -540;
      for (let i = 0; i < atmoDots.length; i++) {
        atmoDots[i].y += atmoDots[i].sp * warpMult * dt;
        if (atmoDots[i].y > H + 10) { atmoDots[i].y = -10; atmoDots[i].x = Math.random() * W; }
      }
    }

    if (paused || state === 'MENU' || state === 'DRAFT' || state === 'EVENT' || state === 'GAME_OVER') return;

    timeScale = player.timeTimer > 0 ? (build && build.cls.id === 'chrono' ? 0.22 : 0.38) : 1.0;
    const edt = dt * timeScale;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 2.5);

    // Threat escalation over time!
    if (state === 'PLAYING' || state === 'BOSS_PLAY') {
      runTime += dt;
      const newThreat = 1 + Math.floor((runTime / 28) * (diffCfg.threatRate || 1.0));
      if (newThreat > threatLv) {
        threatLv = newThreat;
        spawnPopup(W / 2, 72, `⚠ THREAT LEVEL ${threatLv}!`, '#ff4466', 13, 1.4, true);
      }
    }

    // Update FX Pools
    for (let i = 0; i < MAX_PARTICLES; i++) { const p = particles[i]; if (!p.active) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; p.life -= dt; if (p.life <= 0) p.active = false; }
    for (let i = 0; i < MAX_RINGS; i++) { const r = rings[i]; if (!r.active) continue; r.life -= dt; if (r.life <= 0) { r.active = false; continue; } r.r = r.maxR * (1 - Math.pow(r.life / r.maxLife, 2.2)); }
    for (let i = 0; i < MAX_POPUPS; i++) { const p = popups[i]; if (!p.active) continue; p.y -= 32 * dt; p.life -= dt; if (p.life <= 0) p.active = false; }
    for (let i = arcs.length - 1; i >= 0; i--) { arcs[i].life -= dt; if (arcs[i].life <= 0) swapRemove(arcs, i); }
    if (combo > 0) { comboTimer -= dt; if (comboTimer <= 0) { combo = 0; build.comboLaserMark = 0; } }

    if (state === 'STAGE_INTRO') { stateTimer -= dt; if (stateTimer <= 0) state = 'PLAYING'; }
    else if (state === 'BONUS_INTRO') { stateTimer -= dt; if (stateTimer <= 0) state = 'BONUS_PLAY'; }
    else if (state === 'BONUS_SUMMARY') { stateTimer -= dt; if (stateTimer <= 0) { stage++; openDraftModal('BONUS DRAFT', false, () => openIntermissionMap()); } return; }
    else if (state === 'BOSS_INTRO') { stateTimer -= dt; if (boss) boss.y += (boss.targetY - boss.y) * Math.min(1, dt * 3.0); if (stateTimer <= 0) state = 'BOSS_PLAY'; }
    else if (state === 'PLAYER_DEAD') { stateTimer -= dt; if (stateTimer <= 0) { player.x = W / 2; player.invuln = 2.4; state = boss ? 'BOSS_PLAY' : 'PLAYING'; } }

    cachedStats = ROGUE.computeStats(build, combo, player, dailyMut);
    const st = cachedStats, fx = st.fx;
    player.hitbox = st.hitbox;

    const canControl = (state === 'PLAYING' || state === 'STAGE_INTRO' || state === 'BONUS_INTRO' || state === 'BONUS_PLAY' || state === 'BOSS_INTRO' || state === 'BOSS_PLAY');
    if (canControl) {
      if (player.spreadTimer > 0) player.spreadTimer = Math.max(0, player.spreadTimer - dt);
      if (player.laserTimer > 0)  player.laserTimer  = Math.max(0, player.laserTimer - dt);
      if (player.homingTimer > 0) player.homingTimer = Math.max(0, player.homingTimer - dt);
      if (player.rapidTimer > 0)  player.rapidTimer  = Math.max(0, player.rapidTimer - dt);
      if (player.timeTimer > 0)   player.timeTimer   = Math.max(0, player.timeTimer - dt);
      if (player.droneTimer > 0)  player.droneTimer  = Math.max(0, player.droneTimer - dt);
      if (player.overdriveTimer > 0) player.overdriveTimer = Math.max(0, player.overdriveTimer - dt);
      if (player.rageTimer > 0)      player.rageTimer      = Math.max(0, player.rageTimer - dt);
      if (player.fortressTimer > 0)  player.fortressTimer  = Math.max(0, player.fortressTimer - dt);
      if (player.jackpotTimer > 0)   player.jackpotTimer   = Math.max(0, player.jackpotTimer - dt);
      if (player.triMirrorTimer > 0) player.triMirrorTimer = Math.max(0, player.triMirrorTimer - dt);
      if (build.starSurgeTimer > 0)  build.starSurgeTimer  = Math.max(0, build.starSurgeTimer - dt);
      if (player.activeCd > 0)       player.activeCd       = Math.max(0, player.activeCd - dt);
      if (player.invuln > 0)         player.invuln         = Math.max(0, player.invuln - dt);
      if (player.droneFireCd > 0)    player.droneFireCd   -= dt;

      const moving = (keys['arrowleft'] || keys['a'] || keys['arrowright'] || keys['d']);
      if (moving) { build.kineticCharge = Math.min(1, build.kineticCharge + dt * 0.6); build.siegeCharge = Math.max(0, build.siegeCharge - dt * 1.5); }
      else { build.siegeCharge = Math.min(1, build.siegeCharge + dt * 0.7); build.kineticCharge = Math.max(0, build.kineticCharge - dt * 1.2); }

      const spd = player.baseSpeed * st.speedMult * (player.rapidTimer > 0 || player.overdriveTimer > 0 ? 1.18 : 1);
      const margin = player.dual ? 38 : Math.round(22 * st.shipScale);
      if (keys['arrowleft'] || keys['a']) player.x -= spd * dt;
      if (keys['arrowright'] || keys['d']) player.x += spd * dt;
      player.x = Math.max(margin, Math.min(W - margin, player.x));

      const canFire = (state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY');
      if (canFire) tickPlayerWeapons(dt, st);

      // Shield Regen & Auto-Turret & Tesla Aura Perks
      if (fx.shdRegen && canFire) {
        build.shdRegenTimer += dt;
        const iv = fx.shdRegen >= 2 ? 14 : 22;
        if (build.shdRegenTimer >= iv) { build.shdRegenTimer = 0; if (player.shieldHp < 6) player.shieldHp++; }
      }
      if (fx.autoTurret && canFire) {
        build.autoTurretTimer += dt;
        if (build.autoTurretTimer >= 16) { build.autoTurretTimer = 0; allyTurrets.push({ x: player.x, y: player.y - 32, life: 8.5, fireCd: 0.1 }); }
      }
      if (fx.voltAura && canFire) {
        build.voltAuraTimer += dt;
        if (build.voltAuraTimer >= 0.85) { build.voltAuraTimer = 0; triggerChainLightning(player.x, player.y, 1.5 * st.dmgMult, 2 + st.chainJumps, null, '#ffe44d'); }
      }

      // Frost / Burn Proximity Auras
      if ((fx.frostAura || fx.burnAura) && canFire) {
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i]; if (e.t < 0 || e.dead) continue;
          const d2 = (e.x - player.x) ** 2 + (e.y - player.y) ** 2;
          if (fx.frostAura && d2 < fx.frostAura * fx.frostAura) e.chillTimer = Math.max(e.chillTimer, 1.0);
          if (fx.burnAura && d2 < fx.burnAura * fx.burnAura) { e.burnTimer = Math.max(e.burnTimer, 1.5); applyEnemyDamage(e, dt * 3.0 * st.dmgMult, true, 99, 'burn'); }
        }
      }

      // Orbiting Rip-Saws
      const ripLv = build.weapons.orbital_saws || 0;
      if (ripLv > 0 && canFire) {
        const isReaper = build.synergies.has('phantom_reaper');
        const sawCount = Math.min(6, 2 + Math.floor(ripLv / 2) + (isReaper ? 1 : 0));
        const orbitR = (54 + ripLv * 4) * Math.min(1.3, st.areaMult);
        ripSawHitCd -= dt; const doDmg = ripSawHitCd <= 0; if (doDmg) ripSawHitCd = 0.14;
        for (let k = 0; k < sawCount; k++) {
          const a = globalTime * (isReaper ? 5.6 : 4.4) + (k / sawCount) * 6.283185;
          const sx = player.x + Math.cos(a) * orbitR, sy = player.y + Math.sin(a) * orbitR * 0.72;
          for (let j = ebCount - 1; j >= 0; j--) if ((ebPool[j].x - sx) ** 2 + (ebPool[j].y - sy) ** 2 < 256) killEBullet(j);
          if (doDmg) for (let j = 0; j < enemies.length; j++) if (!enemies[j].dead && (enemies[j].x - sx) ** 2 + (enemies[j].y - sy) ** 2 < 676) applyEnemyDamage(enemies[j], (isReaper ? 2.4 : 1.5) * st.dmgMult * st.bladeDmgMult, true);
        }
        if (isReaper) { build.reaperWaveCd -= dt; if (build.reaperWaveCd <= 0) { build.reaperWaveCd = 1.65; fireWeaponVolley('boomerang', ripLv, st, [player.x], true); } }
      }

      // Orbital Drones
      const totalDrones = Math.min(6, st.permDrones + (player.droneTimer > 0 ? 2 : 0));
      if (totalDrones > 0 && canFire) {
        const droneDmg = st.minionDmgMult * st.dmgMult;
        const isFlak = build.synergies.has('flak_matrix');
        const fireNow = player.droneFireCd <= 0 && (enemies.length > 0 || (boss && !boss.dying));
        if (fireNow) player.droneFireCd = isFlak ? 0.62 : 0.44;
        for (let k = 0; k < totalDrones; k++) {
          const ang = globalTime * 3.8 + (k / totalDrones) * 6.283185;
          const dx = player.x + Math.cos(ang) * 44, dy = player.y + Math.sin(ang) * 24;
          if (fireNow) spawnBullet(dx, dy - 8, 0, -640, droneDmg, isFlak ? 'flak' : 'rapid', { life: isFlak ? 0.55 : 2.0, shrapnel: 4 });
          for (let j = ebCount - 1; j >= 0; j--) if ((ebPool[j].x - dx) ** 2 + (ebPool[j].y - dy) ** 2 < 225) killEBullet(j);
        }
      }

      // Ally Turrets & Necromancer Ghost Allies!
      for (let i = allyTurrets.length - 1; i >= 0; i--) {
        const tu = allyTurrets[i]; tu.life -= dt; tu.fireCd -= dt;
        if (tu.fireCd <= 0 && canFire && (enemies.length > 0 || (boss && !boss.dying))) {
          tu.fireCd = 0.22; spawnBullet(tu.x, tu.y - 10, (Math.random() - 0.5) * 45, -680, 1.5 * st.minionDmgMult * st.dmgMult, 'rapid');
        }
        if (tu.life <= 0) swapRemove(allyTurrets, i);
      }

      for (let i = ghostAllies.length - 1; i >= 0; i--) {
        const g = ghostAllies[i]; g.life -= dt;
        let tx = W / 2, ty = 120, bestD2 = 9999999, targetE = null;
        for (let k = 0; k < enemies.length; k++) {
          const e = enemies[k]; if (e.t < 0 || e.dead) continue;
          const d2 = (e.x - g.x) ** 2 + (e.y - g.y) ** 2;
          if (d2 < bestD2) { bestD2 = d2; tx = e.x; ty = e.y; targetE = e; }
        }
        if (!targetE && boss && !boss.dying) { tx = boss.x; ty = boss.y; }
        const ang = Math.atan2(ty - g.y, tx - g.x);
        const sp = g.giant ? 260 : 340;
        g.vx += (Math.cos(ang) * sp - g.vx) * Math.min(1, dt * 6);
        g.vy += (Math.sin(ang) * sp - g.vy) * Math.min(1, dt * 6);
        g.x += g.vx * dt; g.y += g.vy * dt;

        if (targetE && (targetE.x - g.x) ** 2 + (targetE.y - g.y) ** 2 < 484) {
          applyEnemyDamage(targetE, (g.giant ? 5.0 : 2.6) * st.minionDmgMult * st.dmgMult, true);
          if (build.synergies.has('plague_legion')) spawnFireZone(g.x, g.y, 44, 2.5, true);
          g.hp--; spawnParticles(g.x, g.y, ['#7dffaa', '#ffffff'], 6, 140);
        } else if (boss && !boss.dying && !BOSSES.hasShieldedPylons(boss) && Math.abs(g.x - boss.x) < 55 && Math.abs(g.y - boss.y) < 38) {
          damageBossCore((g.giant ? 6.0 : 3.0) * st.minionDmgMult * st.dmgMult); g.hp--;
        }
        if (g.hp <= 0 || g.life <= 0) swapRemove(ghostAllies, i);
      }
    }

    // Active Plasma Chains tick (Lightning Bind synergy surges voltage along chains!)
    chainPulseCd -= dt;
    const doVoltChain = build.synergies.has('volt_chains') && chainPulseCd <= 0;
    if (doVoltChain) chainPulseCd = 0.32;
    for (let i = chains.length - 1; i >= 0; i--) {
      const c = chains[i]; c.life -= dt;
      if (c.life <= 0 || c.a.dead || c.b.dead) { swapRemove(chains, i); continue; }
      // Pull chained enemies gently closer!
      const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
      c.a.x += dx * 0.45 * dt; c.b.x -= dx * 0.45 * dt;
      if (doVoltChain) { applyEnemyDamage(c.a, 0.9 * st.dmgMult, true, 99, 'electric'); applyEnemyDamage(c.b, 0.9 * st.dmgMult, true, 99, 'electric'); }
    }

    // Fire / Acid Crater Zones
    for (let i = fireZones.length - 1; i >= 0; i--) {
      const fz = fireZones[i]; fz.life -= dt; fz.dmgCd -= dt;
      if (fz.dmgCd <= 0) {
        fz.dmgCd = 0.26; const r2 = fz.r * fz.r, zd = 0.95 * st.dotMult;
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j]; if (e.t < 0 || e.dead) continue;
          if ((e.x - fz.x) ** 2 + (e.y - fz.y) ** 2 < r2) {
            if (fz.isAcid) e.acidTimer = 3.5; else e.burnTimer = 2.5;
            applyEnemyDamage(e, zd, true, 99, fz.isAcid ? 'acid' : 'burn');
          }
        }
        if (boss && !boss.dying && !BOSSES.hasShieldedPylons(boss) && (boss.x - fz.x) ** 2 + (boss.y - fz.y) ** 2 < (fz.r + 48) ** 2) damageBossCore(0.9);
      }
      if (fz.life <= 0) swapRemove(fireZones, i);
    }

    // Rebuild Spatial Hash Grid BEFORE bullet checks (O(1) collision!)
    rebuildSpatialGrid();

    // Update Player Bullets + O(1) Spatial-Grid Enemy Collision!
    for (let i = bCount - 1; i >= 0; i--) {
      const b = bPool[i];
      b.life -= dt;
      if (b.life <= 0) {
        if (b.kind === 'flak') {
          const cnt = b.shrapnel || 5; spawnRing(b.x, b.y, 44, 'ringGold', 0.20);
          for (let k = 0; k < cnt; k++) { const a = (k / cnt) * 6.283185; spawnBullet(b.x, b.y, Math.cos(a) * 420, Math.sin(a) * 420, b.dmg * 0.72, 'spread', { life: 0.34 }); }
        }
        killBullet(i); continue;
      }
      if (b.boomerang) { b.vy += (b.kind === 'scythe' || b.kind === 'reaper') ? 700 * dt : 640 * dt; if (b.kind === 'scythe' || b.kind === 'reaper') b.vx -= b.scytheSide * 260 * dt; }
      if (b.homing) {
        let tx = null, ty = null, bestD2 = 9999999;
        for (let k = 0; k < enemies.length; k++) { const e = enemies[k]; if (e.t < 0 || e.dead) continue; const d2 = (e.x - b.x) ** 2 + (e.y - b.y) ** 2; if (d2 < bestD2) { bestD2 = d2; tx = e.x; ty = e.y; } }
        if (boss && !boss.dying && state === 'BOSS_PLAY') { const ap = boss.parts.find(p => p.hp > 0); const bx = ap ? boss.x + ap.ox : boss.x, by = ap ? boss.y + ap.oy : boss.y; if ((bx - b.x) ** 2 + (by - b.y) ** 2 < bestD2) { tx = bx; ty = by; } }
        if (tx !== null) {
          const des = Math.atan2(ty - b.y, tx - b.x), cur = Math.atan2(b.vy, b.vx);
          let diff = des - cur; while (diff > Math.PI) diff -= 6.283185; while (diff < -Math.PI) diff += 6.283185;
          const sp = Math.hypot(b.vx, b.vy) || 480, na = cur + Math.max(-7.2 * dt, Math.min(7.2 * dt, diff));
          b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
        }
      }
      if (b.kind === 'vortex') {
        const pullR2 = (125 * st.areaMult) ** 2; b.tickCd -= dt;
        for (let k = 0; k < enemies.length; k++) {
          const e = enemies[k]; if (e.t < 0 || e.dead) continue;
          const dx = b.x - e.x, dy = b.y - e.y, d2 = dx * dx + dy * dy;
          if (d2 < pullR2 && d2 > 16) { const d = Math.sqrt(d2); e.x += (dx / d) * 120 * dt; e.y += (dy / d) * 120 * dt; }
        }
        if (b.tickCd <= 0) {
          b.tickCd = 0.25;
          for (let k = 0; k < enemies.length; k++) if (!enemies[k].dead && (b.x - enemies[k].x) ** 2 + (b.y - enemies[k].y) ** 2 < 3600) applyEnemyDamage(enemies[k], b.dmg, true, 99, 'vortex');
          if (build.synergies.has('meteor_vortex') && Math.random() < 0.35) dropStarfallMeteor(b.x, b.dmg * 2.4, build.synergies.has('acid_rain'));
        }
      }

      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.bounces > 0) {
        if (b.x < 10 || b.x > W - 10) { b.vx *= -1; b.x = Math.max(10, Math.min(W - 10, b.x)); b.bounces--; }
        if (b.y < 14 || b.y > H - 14) { b.vy *= -1; b.y = Math.max(14, Math.min(H - 14, b.y)); b.bounces--; }
      } else if (b.y < -45 || b.y > H + 45 || b.x < -35 || b.x > W + 35) { killBullet(i); continue; }

      // Nullifier Rounds mutation: heavy shots erase enemy bullets!
      if (fx.bulletEat && (b.kind === 'laser' || b.kind === 'sing_beam' || b.kind === 'saw' || b.kind === 'bladestorm') && ebCount > 0) {
        for (let eb = ebCount - 1; eb >= 0; eb--) {
          if ((ebPool[eb].x - b.x) ** 2 + (ebPool[eb].y - b.y) ** 2 < 324 && Math.random() < fx.bulletEat) killEBullet(eb);
        }
      }

      // O(1) Spatial Hash Grid lookup (only checks the 1 cell the bullet is in!)
      if (b.kind !== 'vortex') {
        const gx = Math.max(0, Math.min(GRID_COLS - 1, (b.x / CELL_W) | 0));
        const gy = Math.max(0, Math.min(GRID_ROWS - 1, (b.y / CELL_H) | 0));
        const cell = gridCells[gy * GRID_COLS + gx];
        const hw = (b.kind === 'sing_beam') ? 32 : (b.kind === 'laser' || b.kind === 'bladestorm' || b.kind === 'meteor') ? 26 : 19;
        let removed = false;
        for (let c = 0; c < cell.length; c++) {
          const e = cell[c];
          if (e.dead || b.lastHitId === e.uid) continue;
          if (Math.abs(b.x - e.x) < hw && Math.abs(b.y - e.y) < 19) {
            b.lastHitId = e.uid; shotsHit++;

            if (b.kind === 'tesla' || b.voltFork) triggerChainLightning(e.x, e.y, b.dmg * 0.72, b.chainJumps || (2 + st.chainJumps), e, '#ffe44d');
            if (b.chainShot || (st.chainChance > 0 && Math.random() < st.chainChance)) {
              // Link hit enemy to closest unlinked neighbor!
              let nb = null, nd2 = 175 * 175;
              for (let k = 0; k < enemies.length; k++) { const ne = enemies[k]; if (ne !== e && !ne.dead && ne.t >= 0) { const d2 = (ne.x - e.x) ** 2 + (ne.y - e.y) ** 2; if (d2 < nd2) { nd2 = d2; nb = ne; } } }
              if (nb) linkChain(e, nb);
            }
            if (b.kind === 'napalm' || b.hellfire || b.kind === 'fireball' || b.kind === 'meteor') {
              spawnFireZone(e.x, e.y, b.thermo ? 64 : (b.kind === 'meteor' ? 54 : 44), 2.8, b.acidMeteor);
              spawnRing(e.x, e.y, b.thermo ? 82 : 52, b.acidMeteor ? 'ringLime' : 'ringRed', 0.24);
            }
            if (b.kind === 'cluster' && b.clusterN > 0) {
              const isStar = build.synergies.has('cluster_prism'), isInf = build.synergies.has('cluster_nova');
              spawnRing(e.x, e.y, 58, isStar ? 'ringCyan' : 'ringRed', 0.24);
              const n = isStar ? 10 : b.clusterN;
              for (let k = 0; k < n; k++) { const a = (k / n) * 6.283185; spawnBullet(e.x, e.y, Math.cos(a) * 280, Math.sin(a) * 280, b.dmg * 0.68, isStar ? 'prism' : (isInf ? 'fireball' : 'napalm'), { life: 0.34, splitDone: true }); }
            }
            if (b.refracts > 0) {
              for (let k = 0; k < b.refracts; k++) { const a = -0.7 + (k / Math.max(1, b.refracts - 1)) * 1.4; spawnBullet(e.x, e.y - 6, Math.sin(a) * 700, -Math.cos(a) * 700, b.dmg * 0.62, 'prism', { pierce: 1, life: 0.72, splitDone: true }); }
            }
            if (fx.splitOnHit && !b.splitDone && b.pierce === 0) {
              spawnBullet(e.x, e.y, -210, -480, b.dmg * 0.55, 'std', { life: 0.7, splitDone: true });
              spawnBullet(e.x, e.y,  210, -480, b.dmg * 0.55, 'std', { life: 0.7, splitDone: true });
            }
            if (fx.pullOnHit) {
              for (let k = 0; k < cell.length; k++) if (cell[k] !== e && !cell[k].dead) { cell[k].x += (e.x - cell[k].x) * 0.14; cell[k].y += (e.y - cell[k].y) * 0.14; }
            }
            if (b.kind === 'flak') {
              spawnRing(b.x, b.y, 44, 'ringGold', 0.2);
              for (let k = 0; k < (b.shrapnel || 5); k++) { const a = (k / (b.shrapnel || 5)) * 6.283185; spawnBullet(b.x, b.y, Math.cos(a) * 400, Math.sin(a) * 400, b.dmg * 0.7, 'spread', { life: 0.30, splitDone: true }); }
            }

            const elem = b.acid ? 'acid' : (b.chill ? 'cryo' : (b.kind === 'tesla' ? 'electric' : (b.kind === 'napalm' ? 'burn' : 'normal')));
            applyEnemyDamage(e, b.dmg, false, b.vx, elem);
            if (b.pierce > 0) b.pierce--; else { killBullet(i); removed = true; break; }
          }
        }
        if (removed) continue;
      }

      // Boss Collision Check
      if (boss && !boss.dying && state === 'BOSS_PLAY') {
        const coreShielded = BOSSES.hasShieldedPylons(boss);
        let hit = false;
        for (const p of boss.parts) {
          if (p.hp <= 0) continue;
          const px = boss.x + p.ox, py = boss.y + p.oy;
          if (Math.abs(b.x - px) < 22 && Math.abs(b.y - py) < 22) {
            p.hp -= b.dmg * st.bossDmgMult; shotsHit++; hit = true; AUDIO.playSfx('boss_hit', 0.55);
            if (p.hp <= 0) { AUDIO.playSfx('kill_hi', 0.9); addShake(7, 0.22); spawnRing(px, py, 68, 'ringGold', 0.30); addScore(1200, px, py, '#ffe44d', 13); earnStarlight(35); }
            break;
          }
        }
        if (!hit && Math.abs(b.x - boss.x) < 58 && Math.abs(b.y - boss.y) < 36) {
          shotsHit++; hit = true;
          if (coreShielded) AUDIO.playSfx('shield', 0.5);
          else {
            if (b.chill) boss.chillTimer = 2.5;
            if (b.acid || b.acidMeteor) boss.acidTimer = 4.0;
            if (b.kind === 'napalm' || b.hellfire || st.burnChance > 0.5) boss.burnTimer = 3.0;
            AUDIO.playSfx('boss_hit', 0.45);
            damageBossCore(b.dmg);
          }
        }
        if (hit && b.kind !== 'vortex') { if (b.pierce > 0) b.pierce--; else killBullet(i); }
      }
    }

    // Powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i]; p.y += 118 * dt; p.x += Math.sin(globalTime * 5 + p.phase) * 28 * dt;
      if (p.y > H + 26) { swapRemove(powerups, i); continue; }
      if (canControl && Math.abs(p.x - player.x) < (player.dual ? 38 : 26) && Math.abs(p.y - player.y) < 26) {
        const def = CFG.POWER_DROPS[p.type];
        AUDIO.playSfx('powerup', 0.85); spawnRing(player.x, player.y, 68, 'ringCyan', 0.28);
        spawnPopup(player.x, player.y - 26, def.name + '!', def.color, 12, 1.0, true);
        if (p.type === 'DUAL') player.dual = true;
        else if (p.type === 'SPREAD') player.spreadTimer = Math.min(20, player.spreadTimer + def.dur);
        else if (p.type === 'LASER')  player.laserTimer  = Math.min(16, player.laserTimer + def.dur);
        else if (p.type === 'HOMING') player.homingTimer = Math.min(20, player.homingTimer + def.dur);
        else if (p.type === 'SHIELD') { player.shieldHp = Math.min(6, player.shieldHp + 2); player.shieldTimer = def.dur; }
        else if (p.type === 'RAPID')  player.rapidTimer  = Math.min(18, player.rapidTimer + def.dur);
        else if (p.type === 'TIME')   player.timeTimer   = Math.min(12, player.timeTimer + def.dur);
        else if (p.type === 'DRONES') player.droneTimer  = Math.min(22, player.droneTimer + def.dur);
        else if (p.type === 'NOVA')   player.bombs = Math.min(4, player.bombs + 1);
        swapRemove(powerups, i);
      }
    }

    // Enemy Bullets + Graze
    const hitR = player.dual ? 24 : player.hitbox, grazeR2 = (hitR + 24) * (hitR + 24);
    for (let i = ebCount - 1; i >= 0; i--) {
      const b = ebPool[i]; b.life -= edt; if (b.life <= 0) { killEBullet(i); continue; }
      if (b.homing && canControl) {
        const des = Math.atan2(player.y - b.y, player.x - b.x), cur = Math.atan2(b.vy, b.vx);
        let diff = des - cur; while (diff > Math.PI) diff -= 6.283185; while (diff < -Math.PI) diff += 6.283185;
        const sp = Math.hypot(b.vx, b.vy), na = cur + Math.max(-2.0 * edt, Math.min(2.0 * edt, diff));
        b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
      }
      if (b.curve) { const a = Math.atan2(b.vy, b.vx) + b.curve * edt, sp = Math.hypot(b.vx, b.vy); b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; }
      b.x += b.vx * edt; b.y += b.vy * edt;
      if (b.bounce && (b.x < 10 || b.x > W - 10)) { b.vx *= -1; b.x = Math.max(10, Math.min(W - 10, b.x)); }
      if (b.x < -24 || b.x > W + 24 || b.y < -24 || b.y > H + 24) { killEBullet(i); continue; }

      if (state === 'PLAYING' || state === 'BOSS_PLAY') {
        const dx = b.x - player.x, dy = b.y - player.y;
        if (Math.abs(dx) < hitR + b.r * 0.45 && Math.abs(dy) < 13) { killEBullet(i); hitPlayer(); continue; }
        if (!b.grazed && player.invuln <= 0 && dx * dx + dy * dy < grazeR2) {
          b.grazed = true;
          const cdr = (dailyMut === 'bullet_blitz' ? 1.2 : 0.35) * (fx.grazeBonus || build.cls.id === 'chrono' || build.veh.bonusWeapon === 'chrono_graze' ? 2.5 : 1);
          player.activeCd = Math.max(0, player.activeCd - cdr);
          if (fx.grazeBonus || build.cls.id === 'chrono') earnStarlight(6);
          if (build.veh.bonusWeapon === 'chrono_graze') player.timeTimer = Math.max(player.timeTimer, 1.2);
          if (fx.grazeMissile) { spawnBullet(player.x - 14, player.y - 10, -140, -260, 1.8 * st.dmgMult, 'missile', { homing: true, life: 2.4 }); spawnBullet(player.x + 14, player.y - 10, 140, -260, 1.8 * st.dmgMult, 'missile', { homing: true, life: 2.4 }); }
          if (fx.grazeVolt) triggerChainLightning(player.x, player.y, 1.6 * st.dmgMult, 2, null, '#ffe44d');
        }
      }
    }

    // Escalating Enemy Reinforcements (Focus on A + Endless Mode!)
    if (state === 'PLAYING') {
      const spawnBonus = 1 + (fx.spawnRate || 0) + (dailyMut === 'hyper_swarm' ? 0.85 : 0);
      reinforceTimer -= edt * spawnBonus;
      if (reinforceTimer <= 0 && (mode === 'ENDLESS' || (enemies.length > 0 && enemies.length < 36 && runTime > 12))) {
        const waveSize = Math.min(18, 6 + threatLv * 2);
        const elCh = Math.min(0.45, 0.10 + threatLv * 0.04 + (isEliteSector ? 0.2 : 0));
        spawnGalaxySquad(waveSize, elCh, true);
        reinforceTimer = Math.max(2.6, (mode === 'ENDLESS' ? 5.2 : 8.5) - threatLv * 0.25);
      }

      if (mode === 'ENDLESS') {
        endlessBossTimer -= dt;
        if (endlessBossTimer <= 0) {
          endlessBossTimer = 78;
          selectGalaxyByIdx(curGalaxyIdx + 1);
          openDraftModal('ENDLESS SURGE // DRAFT UPGRADE', true, () => startBossStage());
          return;
        }
      }

      const inForm = enemies.filter(e => e.mode === 'FORMATION' && !e.dead);
      const rage = enemies.length <= 7 ? 1.6 : 1.0;
      diveTimer -= edt * rage;
      if (diveTimer <= 0 && inForm.length > 0) {
        const e = inForm[(Math.random() * inForm.length) | 0];
        e.mode = 'DIVING'; e.diveT = 0; e.diveOriginX = e.x; e.diveOriginY = e.y; e.diveTargetX = player.x + (Math.random() - 0.5) * 55;
        e.shotsLeft = e.isElite ? 3 : 2; AUDIO.playSfx('dive', 0.4);
        diveTimer = Math.max(0.35, (1.25 - threatLv * 0.06) / diffCfg.diveRate);
      }
      formFireTimer -= edt * diffCfg.fireRate * (dailyMut === 'glass_odyssey' ? 1.4 : 1.0) * rage;
      if (formFireTimer <= 0 && inForm.length > 0) {
        const sh = inForm[(Math.random() * inForm.length) | 0];
        fireEnemyAimed(sh.x, sh.y + 12, 0.96, 0, sh.isElite ? 2 : 0);
        if (sh.isElite) { fireEnemyAimed(sh.x, sh.y + 12, 0.94, -0.18, 1); fireEnemyAimed(sh.x, sh.y + 12, 0.94, 0.18, 1); }
        formFireTimer = Math.max(0.42, 1.35 - threatLv * 0.06) + Math.random() * 0.4;
      }
    }

    // Update Enemies (Movement + Status DoTs + Player Ram)
    const dotS = st.dotMult, enemySpdM = diffCfg.enemySpeed * (1 + (fx.enemySpd || 0) + (dailyMut === 'hyper_swarm' ? 0.3 : 0));
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (e.dead) continue;
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.markedTimer > 0) e.markedTimer = Math.max(0, e.markedTimer - dt);
      if (e.acidTimer > 0) { e.acidTimer = Math.max(0, e.acidTimer - dt); e.hp -= dt * 1.4 * dotS; if (e.hp <= 0) { e.dead = true; continue; } }
      if (e.burnTimer > 0) { e.burnTimer = Math.max(0, e.burnTimer - dt); e.hp -= dt * 1.7 * dotS; if (e.hp <= 0) { e.dead = true; continue; } }

      const prevX = e.x, prevY = e.y;
      const myDt = edt * (e.chillTimer > 0 ? 0.55 : 1.0) * (e.affix === 'ENRAGED' ? 1.32 : 1.0);

      if (e.mode === 'BONUS_PATH') {
        e.t += myDt; if (e.t < 0) continue;
        const p = e.t / 3.4;
        if (e.wave === 0) { e.x = -30 + p * (W + 60); e.y = 195 + Math.sin(p * 6.8) * 145; }
        else if (e.wave === 1) { const s = e.idxInWave % 2 === 0 ? 1 : -1; e.x = W / 2 + s * Math.cos(p * 7.2) * 200; e.y = -20 + p * 540; }
        else { e.x = W / 2 + Math.sin(p * 8.0 + e.wave) * 210; e.y = 120 + p * 360 + Math.cos(p * 12) * 55; }
        e.angle = Math.atan2(e.y - prevY, e.x - prevX) + Math.PI / 2;
        if (p >= 1.05) { e.dead = true; e.starVal = 0; e.pts = 0; }
      } else if (e.mode === 'ENTERING') {
        e.t += myDt * 1.35 * enemySpdM; if (e.t < 0) continue;
        const p = Math.min(1, e.t), ease = 1 - Math.pow(1 - p, 3);
        const sx = e.fromLeft ? -25 : W + 25;
        e.x = sx + (e.homeX - sx) * ease + Math.sin(p * Math.PI) * (e.fromLeft ? 150 : -150) * (1 - p);
        e.y = -20 + (e.homeY + 20) * ease + Math.sin(p * Math.PI * 1.5) * 85 * (1 - p);
        e.angle = Math.atan2(e.y - prevY, e.x - prevX) + Math.PI / 2;
        if (p >= 1) { e.mode = 'FORMATION'; e.angle = 0; }
      } else if (e.mode === 'FORMATION') {
        e.x = W / 2 + (e.homeX - W / 2) * (1 + Math.sin(globalTime * 2.2) * 0.04) + Math.sin(globalTime * 1.5 * enemySpdM) * 28;
        e.y = e.homeY + Math.cos(globalTime * 2.2 + e.col * 0.35) * 4;
        e.angle = 0;
      } else if (e.mode === 'DIVING') {
        e.diveT += myDt * enemySpdM;
        if ((e.kind === 'frost_wraith' || e.affix === 'TELEPORTER') && (e.blinkCd -= myDt) <= 0) {
          e.blinkCd = 2.4; e.x = Math.max(40, Math.min(W - 40, e.x + (Math.random() < 0.5 ? -85 : 85)));
        }
        e.x += Math.sin(e.diveT * 4.5) * 145 * myDt + Math.sign(player.x - e.x) * 48 * myDt;
        e.y += (240 + threatLv * 12) * enemySpdM * myDt;
        if (e.shotsLeft > 0 && e.y > 140 && e.y < H - 150 && Math.random() < myDt * 2.5 * diffCfg.fireRate) {
          e.shotsLeft--; fireEnemyAimed(e.x, e.y + 10, 1.05, 0, e.isElite ? 2 : 0);
        }
        e.angle = Math.atan2(e.y - prevY, e.x - prevX) + Math.PI / 2;
        if (e.y > H + 28) { e.y = -24; e.mode = 'ENTERING'; e.t = 0.2; }
      }

      if ((state === 'PLAYING' || state === 'BOSS_PLAY') && e.t >= 0 && Math.abs(e.x - player.x) < (hitR + 14) && Math.abs(e.y - player.y) < 19) {
        hitPlayer(e);
      }
    }

    // SINGLE SAFE FLAT DEATH PASS (ZERO CRASHES!)
    processEnemyDeaths();

    // Update Boss
    if (boss && state === 'BOSS_PLAY') {
      const bStat = BOSSES.updateBoss(boss, dt, edt, {
        W, H, player, diffCfg, fireBullet: fireEnemyAimed, fireRadial: fireEnemyRadial,
        hitPlayer: () => hitPlayer(null), onBossKilled: () => handleBossDefeated(),
        spawnMinion: (kind, mx, my) => {
          if (enemies.length >= 100) return;
          enemies.push({
            uid: nextUid++, kind, sprite: 'enemies/' + kind, isElite: false, affix: null,
            hp: 2, maxHp: 2, pts: 100, starVal: 3, col: 4, row: 2, homeX: mx, homeY: my + 30,
            x: mx, y: my, angle: Math.PI, mode: 'DIVING', t: 1, diveT: 0.4, diveOriginX: mx, diveOriginY: my,
            diveTargetX: player.x, shotsLeft: 1, animOffset: 0, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, blinkCd: 9, dead: false
          });
        },
        spawnPowerup: (x, y) => { const ks = Object.keys(CFG.POWER_DROPS); powerups.push({ x, y, type: ks[(Math.random() * ks.length) | 0], phase: 0 }); },
        spawnParticles, spawnRing, addShake, screenFlash, spawnPopup, playSfx: (n, v) => AUDIO.playSfx(n, v)
      });
      if (bStat === 'DEAD') {
        boss = null;
        if (mode === 'BOSSRUSH') {
          stage++;
          beginCurrentModeStage();
        } else if (mode === 'ENDLESS') {
          AUDIO.playBgm(curGalaxy.bgm, 1.2);
          startCombatStage(false);
        } else {
          stage++;
          openDraftModal('BOSS DEFEATED // EPIC REWARD DRAFT', true, () => openIntermissionMap());
        }
        return;
      }
    }

    // Check Stage Clear
    if (state === 'PLAYING' && mode !== 'ENDLESS' && enemies.length === 0) {
      const d = STORE.get();
      if (stage > d.stats.maxStageCleared) d.stats.maxStageCleared = stage;
      d.stats.stagesClearedTotal = (d.stats.stagesClearedTotal || 0) + 1;
      earnStarlight(isEliteSector ? 65 : 28);
      STORE.save();
      stage++;
      if (isEliteSector) {
        openDraftModal('ELITE AMBUSH CLEARED // RELIC DRAFT 1', true, () => openDraftModal('ELITE AMBUSH // BONUS DRAFT 2', true, () => openIntermissionMap()));
      } else {
        openDraftModal(`SECTOR ${stage - 1} CLEARED // DRAFT UPGRADE`, false, () => openIntermissionMap());
      }
    } else if (state === 'BONUS_PLAY' && enemies.length === 0) {
      state = 'BONUS_SUMMARY'; stateTimer = 2.6;
      const isPerf = bonusHits >= bonusTotal;
      addScore(isPerf ? 12000 : bonusHits * 180);
      earnStarlight(isPerf ? 180 : Math.round(bonusHits * 3));
      if (isPerf) { AUDIO.playSfx('victory', 1.0); player.shieldHp = Math.min(6, player.shieldHp + 2); player.bombs = Math.min(4, player.bombs + 1); }
    }
  }

  // =========================================================
  // 12. ULTRA-FAST GPU / TOASTER RENDERER
  // =========================================================
  let lastSmooth = false, shakeOx = 0, shakeOy = 0;

  function drawSpriteFitted(img, x, y, maxW, maxH, angle = 0) {
    const nw = img.naturalWidth || img.width || maxW, nh = img.naturalHeight || img.height || maxH;
    const sc = Math.min(maxW / nw, maxH / nh), w = nw * sc, h = nh * sc;
    const sm = nw > 96; if (sm !== lastSmooth) { ctx.imageSmoothingEnabled = sm; lastSmooth = sm; }
    if (angle === 0) ctx.drawImage(img, (x - w * 0.5) | 0, (y - h * 0.5) | 0, w | 0, h | 0);
    else {
      const c = Math.cos(angle), s = Math.sin(angle);
      ctx.setTransform(c, s, -s, c, x + shakeOx, y + shakeOy);
      ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
      ctx.setTransform(1, 0, 0, 1, shakeOx, shakeOy);
    }
  }
  function drawTexRot(tex, x, y, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    ctx.setTransform(c, s, -s, c, x + shakeOx, y + shakeOy);
    ctx.drawImage(tex, -(tex.width * 0.5) | 0, -(tex.height * 0.5) | 0);
    ctx.setTransform(1, 0, 0, 1, shakeOx, shakeOy);
  }

  const EB_SPRITES = [TEX.ebDartRed, TEX.ebDartOrg, TEX.ebDartMag, TEX.ebOrbRed, TEX.ebOrbOrg, TEX.ebOrbMag, TEX.ebHazard];

  function draw() {
    shakeOx = shakeTime > 0 ? (((Math.random() - 0.5) * shakeMag * (shakeTime / 0.35) * 2) | 0) : 0;
    shakeOy = shakeTime > 0 ? (((Math.random() - 0.5) * shakeMag * (shakeTime / 0.35) * 2) | 0) : 0;
    ctx.setTransform(1, 0, 0, 1, shakeOx, shakeOy);

    // Per-Galaxy Tinted Space Background!
    ctx.fillStyle = player.timeTimer > 0 ? '#09031c' : (curGalaxy ? curGalaxy.bg : '#02030a');
    ctx.fillRect(-16, -16, W + 32, H + 32);

    // Per-Galaxy Pre-Baked Nebula + Atmosphere (HIGH & ULTRA GPU only — zero cost on Toaster!)
    if (activeTier >= 2 && curGalaxy) {
      const neb = SPR.galaxyNebulae[curGalaxy.id];
      if (neb) { ctx.drawImage(neb, 0, nebulaY1 | 0); ctx.drawImage(neb, 0, nebulaY2 | 0); }
      if (activeTier >= 3) {
        ctx.fillStyle = curGalaxy.accent;
        if (curGalaxy.particle === 'grid') {
          ctx.strokeStyle = 'rgba(255, 0, 204, 0.14)'; ctx.lineWidth = 1;
          const off = (globalTime * 40) % 45;
          ctx.beginPath();
          for (let x = 0; x <= W; x += 45) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
          for (let y = off; y <= H; y += 45) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
          ctx.stroke();
        } else {
          ctx.globalAlpha = 0.22;
          for (let i = 0; i < atmoDots.length; i++) {
            const ad = atmoDots[i];
            ctx.fillRect(ad.x | 0, ad.y | 0, ad.r | 0, ad.r | 0);
          }
          ctx.globalAlpha = 1;
        }
      }
    }

    const sy1 = starSlowY | 0, sy2 = starFastY | 0;
    ctx.drawImage(TEX.starSlow, 0, sy1 - H); ctx.drawImage(TEX.starSlow, 0, sy1);
    if (activeTier >= 1) { ctx.drawImage(TEX.starFast, 0, sy2 - H); ctx.drawImage(TEX.starFast, 0, sy2); }

    if (state === 'MENU' || state === 'DRAFT' || state === 'EVENT') { ctx.setTransform(1, 0, 0, 1, 0, 0); return; }

    // Fire & Acid Craters
    for (let i = 0; i < fireZones.length; i++) {
      const fz = fireZones[i];
      ctx.globalAlpha = Math.min(0.28, (fz.life / fz.maxLife) * 0.40);
      ctx.fillStyle = fz.isAcid ? '#66ee22' : '#ff4400';
      ctx.beginPath(); ctx.arc(fz.x, fz.y, fz.r, 0, 6.283185); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Powerups
    ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < powerups.length; i++) {
      const p = powerups[i], def = CFG.POWER_DROPS[p.type];
      queueGlow(TEX[def.glow] || TEX.glowCyan, p.x, p.y, 24, 0.55);
      ctx.fillStyle = '#071126'; ctx.strokeStyle = def.color; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, 13.5, 0, 6.283185); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillText(def.code, p.x, p.y + 1);
    }
    ctx.textBaseline = 'alphabetic';

    // Active Plasma Chains between Enemies!
    if (chains.length > 0) {
      ctx.strokeStyle = build && build.synergies.has('volt_chains') ? '#ffe44d' : '#ff9944';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < chains.length; i++) { ctx.moveTo(chains[i].a.x, chains[i].a.y); ctx.lineTo(chains[i].b.x, chains[i].b.y); }
      ctx.stroke();
    }

    if (boss) BOSSES.drawBoss(ctx, boss, globalTime, SPR, drawSpriteFitted, queueGlow, W, H);

    // Enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (e.t < 0 || e.dead) continue;
      const sz = e.isMini ? 20 : (e.isElite ? 38 : 30);
      drawSpriteFitted(SPR.getSprite(e.sprite), e.x, e.y, sz, sz * 0.85, e.angle);
      if (e.isElite) {
        ctx.strokeStyle = e.affix === 'SHIELDED' ? '#38e8ff' : (e.affix === 'ENRAGED' ? '#ff1a3c' : '#ffe44d');
        ctx.lineWidth = 1.8; ctx.strokeRect((e.x - 19) | 0, (e.y - 16) | 0, 38, 32);
      }
      if (e.markedTimer > 0) { ctx.strokeStyle = '#ff1a3c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, 20, 0, 6.283185); ctx.stroke(); }
      else if (e.acidTimer > 0) { ctx.strokeStyle = '#7dff2b'; ctx.lineWidth = 1.5; ctx.strokeRect((e.x - 13) | 0, (e.y - 11) | 0, 26, 22); }
      else if (e.chillTimer > 0) { ctx.strokeStyle = '#66f0ff'; ctx.lineWidth = 1.5; ctx.strokeRect((e.x - 13) | 0, (e.y - 11) | 0, 26, 22); }
      if (e.burnTimer > 0) { ctx.fillStyle = '#ff6622'; ctx.fillRect((e.x - 3) | 0, (e.y - 16) | 0, 6, 4); }
    }

    // Ally Turrets & Necromancer Ghost Allies
    const allyImg = SPR.getSprite('enemies/turret_ally'), ghostImg = SPR.getSprite('enemies/ghost_ally');
    for (let i = 0; i < allyTurrets.length; i++) drawSpriteFitted(allyImg, allyTurrets[i].x, allyTurrets[i].y, 24, 24, 0);
    for (let i = 0; i < ghostAllies.length; i++) {
      const g = ghostAllies[i], s = g.giant ? 28 : 19;
      ctx.globalAlpha = 0.85; drawSpriteFitted(ghostImg, g.x, g.y, s, s, 0); ctx.globalAlpha = 1;
    }

    // Player Ship, Mirror Twin Clones, Drones, Rip-Saws & Auras
    const skin = getCosmetic('skins'), playerImg = SPR.getActiveShipSprite(skin, build ? build.veh : null);
    const st = cachedStats;
    if (state !== 'GAME_OVER' && state !== 'PLAYER_DEAD' && st) {
      const blink = player.invuln > 0 && player.fortressTimer <= 0 && Math.floor(globalTime * 16) % 2 === 0;
      if (!blink) {
        if (st.fx.frostAura) { ctx.strokeStyle = 'rgba(102,240,255,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(player.x, player.y, st.fx.frostAura, 0, 6.283185); ctx.stroke(); }
        if (st.fx.burnAura) { ctx.strokeStyle = 'rgba(255,85,0,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(player.x, player.y, st.fx.burnAura, 0, 6.283185); ctx.stroke(); }

        const sz = Math.round((player.dual ? 35 : 40) * st.shipScale);
        const origins = player.dual ? [player.x - 16, player.x + 16] : [player.x];
        for (const ox of origins) {
          queueGlow(player.fortressTimer > 0 ? TEX.glowAmber : (player.overdriveTimer > 0 ? TEX.glowCyan : TEX.glowAmber), ox, player.y + 18, 18, 0.55);
          drawSpriteFitted(playerImg, ox, player.y, sz, sz, 0);
        }
        // Mirror Twin Hologram Clones!
        if (build.cls.id === 'mirrortwin') {
          ctx.globalAlpha = 0.55;
          drawSpriteFitted(playerImg, W - player.x, player.y, sz, sz, 0);
          if (player.triMirrorTimer > 0) {
            drawSpriteFitted(playerImg, Math.max(24, player.x - 75), player.y, sz * 0.85, sz * 0.85, 0);
            drawSpriteFitted(playerImg, Math.min(W - 24, player.x + 75), player.y, sz * 0.85, sz * 0.85, 0);
          }
          ctx.globalAlpha = 1;
        }
        if (st.hitbox <= 9) { ctx.fillStyle = '#00ffdd'; ctx.fillRect((player.x - 2) | 0, (player.y - 2) | 0, 4, 4); }

        const ripLv = build.weapons.orbital_saws || 0;
        if (ripLv > 0) {
          const isReaper = build.synergies.has('phantom_reaper'), sawCount = Math.min(6, 2 + Math.floor(ripLv / 2) + (isReaper ? 1 : 0));
          const orbitR = (54 + ripLv * 4) * Math.min(1.3, st.areaMult), sawTex = isReaper ? TEX.wpSawBig : TEX.wpRipSaw;
          for (let k = 0; k < sawCount; k++) { const a = globalTime * (isReaper ? 5.6 : 4.4) + (k / sawCount) * 6.283185; drawTexRot(sawTex, player.x + Math.cos(a) * orbitR, player.y + Math.sin(a) * orbitR * 0.72, globalTime * 14); }
        }
        const totalDrones = Math.min(6, st.permDrones + (player.droneTimer > 0 ? 2 : 0));
        if (totalDrones > 0) {
          const droneImg = SPR.getSprite('enemies/drone');
          for (let k = 0; k < totalDrones; k++) { const a = globalTime * 3.8 + (k / totalDrones) * 6.283185; drawSpriteFitted(droneImg, player.x + Math.cos(a) * 44, player.y + Math.sin(a) * 24, 17, 17, 0); }
        }
        if (player.shieldHp > 0 || player.fortressTimer > 0) {
          const sr = Math.round((player.dual ? 40 : 28) * st.shipScale);
          ctx.strokeStyle = player.fortressTimer > 0 ? '#ffe44d' : (player.shieldHp >= 2 ? '#38e8ff' : '#ffe44d');
          ctx.lineWidth = player.fortressTimer > 0 ? 3.5 : 2.2;
          ctx.beginPath(); ctx.arc(player.x, player.y, sr, 0, 6.283185); ctx.stroke();
        }
      }
    }

    // Player Bullets
    const laserCos = getCosmetic('lasers');
    const prismCol = `hsl(${(globalTime * 260) % 360},95%,62%)`;
    const baseOuter = laserCos.outer === 'PRISM' ? prismCol : laserCos.outer;
    for (let i = 0; i < bCount; i++) {
      const b = bPool[i], k = b.kind;
      if (k === 'laser' || k === 'sing_beam') {
        const w = k === 'sing_beam' ? 16 : 9;
        ctx.fillStyle = k === 'sing_beam' ? '#a855ff' : '#ff44ee'; ctx.fillRect((b.x - w / 2) | 0, (b.y - 24) | 0, w, 46);
        ctx.fillStyle = '#fff'; ctx.fillRect((b.x - w / 4) | 0, (b.y - 24) | 0, w / 2, 44);
      } else if (k === 'vortex') drawTexRot(TEX.wpVortex, b.x, b.y, globalTime * 6);
      else if (k === 'saw' || k === 'bladestorm' || k === 'chakram') drawTexRot(k === 'bladestorm' ? TEX.wpSawBig : (k === 'chakram' ? TEX.wpChakram : TEX.wpSaw), b.x, b.y, globalTime * 14);
      else if (k === 'scythe' || k === 'reaper') drawTexRot(k === 'reaper' ? TEX.wpReaper : TEX.wpScythe, b.x, b.y, globalTime * 12 * b.scytheSide);
      else if (k === 'meteor') ctx.drawImage(TEX.wpMeteor, (b.x - 12) | 0, (b.y - 12) | 0);
      else if (k === 'acid') ctx.drawImage(TEX.wpAcid, (b.x - 8) | 0, (b.y - 8) | 0);
      else if (k === 'necro') ctx.drawImage(TEX.wpNecro, (b.x - 9) | 0, (b.y - 9) | 0);
      else if (k === 'chain') ctx.drawImage(TEX.wpChain, (b.x - 8) | 0, (b.y - 8) | 0);
      else if (k === 'prism_beam') { ctx.fillStyle = prismCol; ctx.fillRect((b.x - 3) | 0, (b.y - 14) | 0, 6, 26); ctx.fillStyle = '#fff'; ctx.fillRect((b.x - 1) | 0, (b.y - 13) | 0, 2, 22); }
      else if (k === 'cluster' || k === 'napalm' || k === 'fireball') { ctx.fillStyle = k === 'cluster' ? '#ff2244' : '#ff5500'; ctx.fillRect((b.x - 5) | 0, (b.y - 5) | 0, 10, 10); ctx.fillStyle = '#ffe44d'; ctx.fillRect((b.x - 2) | 0, (b.y - 2) | 0, 4, 4); }
      else if (k === 'cryo') { ctx.fillStyle = '#66f0ff'; ctx.fillRect((b.x - 2) | 0, (b.y - 10) | 0, 4, 15); }
      else if (k === 'tesla') { ctx.fillStyle = '#ffe44d'; ctx.fillRect((b.x - 2.5) | 0, (b.y - 9) | 0, 5, 14); }
      else if (k === 'missile' || k === 'starbolt') { ctx.fillStyle = k === 'starbolt' ? '#00ffdd' : '#44ff66'; ctx.fillRect((b.x - 2.5) | 0, (b.y - 7) | 0, 5, 13); }
      else if (k === 'prism' || k === 'spread') { ctx.fillStyle = k === 'prism' ? prismCol : '#ff9922'; ctx.fillRect((b.x - 2.5) | 0, (b.y - 7) | 0, 5, 11); }
      else { ctx.fillStyle = baseOuter; ctx.fillRect((b.x - 2.2) | 0, (b.y - 10) | 0, 4.4, 14); ctx.fillStyle = laserCos.inner; ctx.fillRect((b.x - 1) | 0, (b.y - 9) | 0, 2, 9); }
    }

    if (arcs.length > 0) {
      ctx.lineWidth = 2.0;
      for (let i = 0; i < arcs.length; i++) {
        const a = arcs[i]; ctx.strokeStyle = a.color;
        ctx.beginPath(); ctx.moveTo(a.x1, a.y1);
        ctx.lineTo((a.x1 + a.x2) * 0.5 + (Math.random() - 0.5) * 14, (a.y1 + a.y2) * 0.5 + (Math.random() - 0.5) * 14);
        ctx.lineTo(a.x2, a.y2); ctx.stroke();
      }
    }

    for (let i = 0; i < MAX_RINGS; i++) { const r = rings[i]; if (!r.active) continue; ctx.globalAlpha = Math.max(0, r.life / r.maxLife); const d = (r.r * 2) | 0; ctx.drawImage(TEX[r.texKey], (r.x - r.r) | 0, (r.y - r.r) | 0, d, d); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < MAX_PARTICLES; i++) { const p = particles[i]; if (!p.active) continue; ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.color; ctx.fillRect((p.x - p.size * 0.5) | 0, (p.y - p.size * 0.5) | 0, p.size | 0, p.size | 0); }
    ctx.globalAlpha = 1;

    flushGlows();

    // ENEMY FIRE ON TOP (CRYSTAL-CLEAR HIGH-CONTRAST CRIMSON/ORANGE/MAGENTA!)
    for (let i = 0; i < ebCount; i++) {
      const b = ebPool[i];
      if (b.spr <= 2 || b.spr === 7) {
        const a = Math.atan2(b.vy, b.vx) + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
        ctx.setTransform(c, s, -s, c, b.x + shakeOx, b.y + shakeOy);
        if (b.spr === 7) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283185); ctx.stroke(); ctx.drawImage(TEX.ebDartRed, -9, -12); }
        else ctx.drawImage(EB_SPRITES[b.spr], -9, -12);
        ctx.setTransform(1, 0, 0, 1, shakeOx, shakeOy);
      } else {
        const tex = EB_SPRITES[b.spr] || TEX.ebOrbRed;
        ctx.drawImage(tex, (b.x - tex.width * 0.5) | 0, (b.y - tex.height * 0.5) | 0);
      }
    }

    ctx.textAlign = 'center';
    for (let i = 0; i < MAX_POPUPS; i++) {
      const p = popups[i]; if (!p.active) continue;
      ctx.globalAlpha = Math.min(1, (p.life / p.maxLife) * 2.0);
      ctx.font = `bold ${p.size}px monospace`; ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    if (flashAlpha > 0) { ctx.fillStyle = flashColor; ctx.globalAlpha = flashAlpha; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // =========================================================
    // 13. CLEAN MINIMAL HUD
    // =========================================================
    ctx.font = 'bold 12.5px monospace';
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.fillText(String(score).padStart(7, '0'), 14, 20);
    ctx.font = 'bold 9.5px monospace'; ctx.fillStyle = curGalaxy.accent;
    ctx.fillText(`${curGalaxy.name} • THREAT ${threatLv}`, 14, 34);

    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'right'; ctx.fillStyle = '#38e8ff';
    ctx.fillText(mode === 'ENDLESS' ? `SWARM ${Math.floor(runTime)}s` : (boss ? `BOSS #${bossCounter + 1}` : `SECTOR ${stage}`), W - 14, 20);
    if (combo >= 2) {
      ctx.fillStyle = '#ffe44d'; ctx.fillText(`x${getMultiplier()} (${combo})`, W - 14, 34);
    }

    // Bottom Row: Lives (left) • Active Skill [E] (center) • Nova Bombs [B] (right)
    for (let i = 0; i < Math.min(Math.max(0, player.lives), 8); i++) {
      ctx.fillStyle = '#44ff66'; ctx.fillRect(14 + i * 14, H - 20, 10, 10);
    }
    if (player.shieldHp > 0) {
      ctx.textAlign = 'left'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#38e8ff';
      ctx.fillText(`SHD:${player.shieldHp}`, 14, H - 25);
    }

    if (build) {
      const ready = player.activeCd <= 0, bw = 152, bx = (W / 2 - bw / 2) | 0, by = H - 23;
      ctx.fillStyle = '#091228'; ctx.fillRect(bx, by, bw, 14);
      const frac = ready ? 1 : Math.max(0, 1 - player.activeCd / player.activeMaxCd);
      ctx.fillStyle = ready ? build.cls.color : '#2e4578'; ctx.fillRect(bx, by, (bw * frac) | 0, 14);
      ctx.strokeStyle = ready ? '#ffffff' : '#3d5894'; ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, 14);
      ctx.textAlign = 'center'; ctx.font = 'bold 9.5px monospace';
      ctx.fillStyle = ready ? '#040915' : '#dceaff';
      ctx.fillText(ready ? `[E] ${build.cls.activeName.toUpperCase()}` : `[E] ${player.activeCd.toFixed(1)}s`, W / 2, by + 10.5);
    }

    ctx.textAlign = 'right'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#ff5c7c'; ctx.fillText('NOVA [B]', W - 14, H - 25);
    for (let i = 0; i < 4; i++) {
      const bx = W - 22 - i * 17, by = H - 14;
      ctx.beginPath(); ctx.arc(bx, by, 5.5, 0, 6.283185);
      if (i < player.bombs) { ctx.fillStyle = '#ff1a3c'; ctx.fill(); }
      else { ctx.strokeStyle = '#36415c'; ctx.lineWidth = 1.4; ctx.stroke(); }
    }

    if (showFps) {
      ctx.textAlign = 'left'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = fpsAvg >= 55 ? '#44ff66' : '#ffe44d';
      ctx.fillText(`${fpsAvg} FPS [${TIER_NAMES[activeTier]}] E:${enemies.length} B:${bCount}/${ebCount}`, 14, H - 40);
    }

    ctx.textAlign = 'center';
    if (state === 'STAGE_INTRO') {
      ctx.fillStyle = curGalaxy.accent; ctx.font = 'bold 26px monospace'; ctx.fillText(curGalaxy.name, W / 2, H / 2 - 20);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px monospace'; ctx.fillText(isEliteSector ? '⚠ ELITE AMBUSH SECTOR ⚠' : `SECTOR ${stage} — ${diffCfg.label}`, W / 2, H / 2 + 12);
    } else if (state === 'BONUS_INTRO') {
      ctx.fillStyle = '#ff44ee'; ctx.font = 'bold 26px monospace'; ctx.fillText('PRISM BONUS STAGE', W / 2, H / 2 - 16);
      ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 13px monospace'; ctx.fillText('NO ENEMY FIRE — BLAST ALL 40 PRISMS!', W / 2, H / 2 + 14);
    } else if (state === 'BONUS_SUMMARY') {
      ctx.fillStyle = 'rgba(4,8,22,0.88)'; ctx.fillRect(60, 230, W - 120, 170);
      ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 2; ctx.strokeRect(60, 230, W - 120, 170);
      ctx.fillStyle = '#ffe44d'; ctx.font = 'bold 21px monospace'; ctx.fillText('BONUS COMPLETE', W / 2, 276);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 17px monospace'; ctx.fillText(`HITS: ${bonusHits} / ${bonusTotal}`, W / 2, 326);
    } else if (state === 'BOSS_INTRO' && boss) {
      if (Math.floor(globalTime * 8) % 2 === 0) { ctx.fillStyle = '#ff1a3c'; ctx.font = 'bold 34px monospace'; ctx.fillText('WARNING!', W / 2, H / 2 - 34); }
      ctx.fillStyle = '#ffe44d'; ctx.font = 'bold 22px monospace'; ctx.fillText(boss.spec.name, W / 2, H / 2 + 4);
      ctx.fillStyle = '#38e8ff'; ctx.font = 'bold 11px monospace'; ctx.fillText(boss.spec.subtitle, W / 2, H / 2 + 32);
    }

    if (paused) {
      ctx.fillStyle = 'rgba(0,0,12,0.76)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffe44d'; ctx.font = 'bold 32px monospace'; ctx.fillText('PAUSED', W / 2, H / 2 - 12);
      ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME  •  ESC: MAIN MENU', W / 2, H / 2 + 22);
    }
  }

  UI.init(() => startNewRun(), () => applySettings());

  let last = performance.now();
  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
