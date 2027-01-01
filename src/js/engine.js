(() => {
  'use strict';

  const CFG    = window.NV_CONFIG;
  const STORE  = window.NV_STORAGE;
  const AUDIO  = window.NV_AUDIO;
  const SPR    = window.NV_SPRITES;
  const CS     = window.NV_CUTSCENES;
  const ROGUE  = window.NV_ROGUELIKE;
  const BOSSES = window.NV_BOSSES;
  const UI     = window.NV_UI;
  const ROVER  = window.NV_ROVER;
  const LAB    = window.NV_LABYRINTH;
  const SUB    = window.NV_SUBTERRA;
  const DRI    = window.NV_DRIFT;
  const CRO    = window.NV_CROSSING;
  const PAD    = window.NV_GAMEPAD;
  const TOUCH = window.NV_TOUCH;
  const FX     = window.NV_FX;
  const DIR    = window.NV_DIRECTOR;
  const CAMP   = window.NV_CAMPAIGN;
  const TEX    = SPR.TEX;

  const canvas = document.getElementById('game');
  const screen2x = FX.crisp(canvas), ctx = screen2x.ctx;
  const crtEl = document.getElementById('crt-overlay');
  const csWrap = document.getElementById('corner-starlight');
  const csValEl = document.getElementById('cs-val');
  const csDeltaEl = document.getElementById('cs-delta');

  const W = screen2x.w, H = screen2x.h;
  const LUT_N = 256, SIN_LUT = new Float32Array(LUT_N), COS_LUT = new Float32Array(LUT_N);
  for (let i = 0; i < LUT_N; i++) { const a = (i / LUT_N) * 6.2831853; SIN_LUT[i] = Math.sin(a); COS_LUT[i] = Math.cos(a); }

  // =========================================================
  // 1. GRAPHICS / GPU / TOASTER PERFORMANCE GOVERNOR
  // =========================================================
  const TIER_NAMES = ['TOASTER', 'MED', 'HIGH', 'ULTRA GPU'];
  let activeTier = 3, shakeMult = 1.0, showFps = false, showPopups = true;
  let fpsAvg = 60, fpsFrames = 0, fpsAccum = 0, lowFpsStreak = 0;

  function applySettings() {
    const s = STORE.get().settings;
    AUDIO.syncSettings(s);
    const gm = s.gfxMode || 0;
    activeTier = gm === 0 ? 3 : Math.max(0, 4 - gm);
    shakeMult = s.shakeMult ?? 1.0;
    screen2x.setScale(activeTier >= 2 ? 2 : 1);
    showFps = !!s.showFps;
    showPopups = s.showPopups !== false;
    crtEl.classList.toggle('off', s.crtOn === false || activeTier === 0);
  }
  applySettings();

  // =========================================================
  // 2. SPATIAL HASH GRID (6x8 = 48 CELLS) FOR O(1) COLLISIONS
  // =========================================================
  const GRID_COLS = 6, GRID_ROWS = 8, CELL_W = W / GRID_COLS, CELL_H = H / GRID_ROWS;
  const gridCells = Array.from({ length: GRID_COLS * GRID_ROWS }, () => []);

  function rebuildSpatialGrid() {
    for (let c = 0; c < gridCells.length; c++) gridCells[c].length = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (e.t < 0 || e.dead) continue;
      const gx = Math.max(0, Math.min(GRID_COLS - 1, (e.x / CELL_W) | 0));
      const gy = Math.max(0, Math.min(GRID_ROWS - 1, (e.y / CELL_H) | 0));
      gridCells[gy * GRID_COLS + gx].push(e);
    }
  }

  // =========================================================
  // 3. ZERO-ALLOCATION PRE-ALLOCATED POOLS
  // =========================================================
  const MAX_GLOWS = 120;
  const glowTex = new Array(MAX_GLOWS), glowX = new Float32Array(MAX_GLOWS), glowY = new Float32Array(MAX_GLOWS), glowR = new Float32Array(MAX_GLOWS), glowA = new Float32Array(MAX_GLOWS);
  let glowCount = 0;
  function queueGlow(tex, x, y, r, a) { if (activeTier <= 1 || glowCount >= MAX_GLOWS) return; const i = glowCount++; glowTex[i] = tex; glowX[i] = x; glowY[i] = y; glowR[i] = r; glowA[i] = a; }
  function flushGlows() {
    if (glowCount === 0) return;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < glowCount; i++) { const r = glowR[i]; ctx.globalAlpha = glowA[i]; ctx.drawImage(glowTex[i], (glowX[i] - r) | 0, (glowY[i] - r) | 0, (r * 2) | 0, (r * 2) | 0); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; glowCount = 0;
  }

  const MAX_BULLETS = 280;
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
    b.pierce = (o && o.pierce) || 0; b.life = (o && o.life !== undefined) ? o.life : 3.0;
    b.homing = !!(o && o.homing); b.boomerang = !!(o && o.boomerang); b.bounces = (o && o.bounces) || 0;
    b.chill = !!(o && o.chill); b.acid = !!(o && o.acid); b.voltFork = !!(o && o.voltFork);
    b.chainJumps = (o && o.chainJumps) || 0; b.chainShot = !!(o && o.chainShot); b.necroShot = !!(o && o.necroShot);
    b.hellfire = !!(o && o.hellfire); b.thermo = !!(o && o.thermo); b.shrapnel = (o && o.shrapnel) || 0;
    b.refracts = (o && o.refracts) || 0; b.clusterN = (o && o.clusterN) || 0; b.acidMeteor = !!(o && o.acidMeteor);
    b.scytheSide = (o && o.scytheSide) || 1; b.tickCd = 0; b.lastHitId = -1; b.splitDone = !!(o && o.splitDone);
    return b;
  }
  function killBullet(idx) { if (idx >= bCount) return; const last = --bCount; if (idx < last) { const t = bPool[idx]; bPool[idx] = bPool[last]; bPool[last] = t; } }

  const MAX_EBULLETS = 240;
  const ebPool = Array.from({ length: MAX_EBULLETS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 5.5, spr: 0, bounce: false, homing: false, curve: 0, hp: 0, life: 7.5, grazed: false }));
  let ebCount = 0;
  function spawnEBullet(x, y, vx, vy, r, spr, bounce, homing, curve, hp, life) {
    if (ebCount >= MAX_EBULLETS) return;
    if (DIR.has('nebula')) { vx *= 0.74; vy *= 0.74; }
    const b = ebPool[ebCount++];
    b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.r = r; b.spr = spr;
    b.bounce = bounce; b.homing = homing; b.curve = curve; b.hp = hp; b.life = life; b.grazed = false;
  }
  // Dying or bombing clears the pool mid-loop, so stale indexes must be ignored (ebCount once hit -1 and froze the game)
  function killEBullet(idx) { if (idx >= ebCount) return; const last = --ebCount; if (idx < last) { const t = ebPool[idx]; ebPool[idx] = ebPool[last]; ebPool[last] = t; } }

  const MAX_PARTICLES = 180;
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, size: 2, color: '#fff', life: 0, maxLife: 1 }));
  let particleCur = 0;
  function spawnParticles(x, y, colors, count, speed = 175, sizeMax = 3.2) {
    if (activeTier === 0) return;
    const mult = activeTier === 3 ? 1 : (activeTier === 2 ? 0.6 : 0.3);
    const n = Math.max(1, (count * mult) | 0), clen = colors.length;
    for (let i = 0; i < n; i++) {
      const p = particles[particleCur]; particleCur = (particleCur + 1) % MAX_PARTICLES;
      const li = (Math.random() * LUT_N) | 0, sp = (0.25 + Math.random() * 0.85) * speed;
      p.active = true; p.x = x; p.y = y; p.vx = COS_LUT[li] * sp; p.vy = SIN_LUT[li] * sp;
      p.size = 1.8 + Math.random() * sizeMax; p.color = colors[(Math.random() * clen) | 0];
      p.maxLife = 0.18 + Math.random() * 0.28; p.life = p.maxLife;
    }
  }

  const MAX_RINGS = 20;
  const rings = Array.from({ length: MAX_RINGS }, () => ({ active: false, x: 0, y: 0, r: 6, maxR: 80, texKey: 'ringCyan', life: 0, maxLife: 0.3 }));
  let ringCur = 0;
  function spawnRing(x, y, maxR, texKey = 'ringCyan', dur = 0.28) {
    if (activeTier === 0) return;
    const r = rings[ringCur]; ringCur = (ringCur + 1) % MAX_RINGS;
    r.active = true; r.x = x; r.y = y; r.r = 6; r.maxR = maxR;
    r.texKey = TEX[texKey] ? texKey : 'ringCyan'; r.life = dur; r.maxLife = dur;
  }

  const MAX_POPUPS = 32;
  const popups = Array.from({ length: MAX_POPUPS }, () => ({ active: false, x: 0, y: 0, text: '', color: '#fff', life: 0, maxLife: 0.7, size: 12 }));
  let popupCur = 0;
  function spawnPopup(x, y, text, color = '#ffe44d', size = 12, dur = 0.68, force = false) {
    if (!showPopups && !force) return;
    const p = popups[popupCur]; popupCur = (popupCur + 1) % MAX_POPUPS;
    p.active = true; p.x = x; p.y = y; p.text = text; p.color = color; p.life = dur; p.maxLife = dur; p.size = size;
  }

  let arcs = [], fireZones = [], allyTurrets = [], ghostAllies = [], chains = [];
  let starSlowY = 0, starFastY = 0, nebulaY1 = 0, nebulaY2 = -360;
  const atmoDots = Array.from({ length: 22 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 2 + Math.random() * 4, sp: 24 + Math.random() * 45 }));

  // SWARM CLASS MINI-FLEET UNITS (6 to 12 agile micro-fighters!)
  const SWARM_FORMS = ['V-SPEAR', 'WIDE WALL', 'ORBIT RING'];
  let swarmUnits = [];
  let swarmFormIdx = 0;

  function initSwarmFleet(count = 7) {
    swarmUnits.length = 0;
    for (let k = 0; k < count; k++) swarmUnits.push({ x: player.x, y: player.y });
  }
  function addSwarmUnit(n = 1) {
    for (let k = 0; k < n; k++) if (swarmUnits.length < 12) swarmUnits.push({ x: player.x + (Math.random() - 0.5) * 30, y: player.y + 18 });
  }
  function updateSwarmFleet(dt) {
    if (!build || build.cls.id !== 'swarm') return;
    const n = swarmUnits.length;
    for (let i = 0; i < n; i++) {
      const u = swarmUnits[i];
      let tx = player.x, ty = player.y;
      if (swarmFormIdx === 0) {
        // V-SPEAR
        const off = i - (n - 1) * 0.5;
        tx = player.x + off * 20;
        ty = player.y + Math.abs(off) * 10 - 10;
      } else if (swarmFormIdx === 1) {
        // WIDE WALL
        const off = i - (n - 1) * 0.5;
        tx = player.x + off * 28;
        ty = player.y + (i % 2 === 0 ? -8 : 10);
      } else {
        // ORBIT RING
        const a = globalTime * 3.8 + (i / Math.max(1, n)) * 6.283185;
        tx = player.x + Math.cos(a) * 48;
        ty = player.y - 6 + Math.sin(a) * 28;
      }
      tx = Math.max(16, Math.min(W - 16, tx));
      ty = Math.max(H - 130, Math.min(H - 28, ty));
      u.x += (tx - u.x) * Math.min(1, dt * 11);
      u.y += (ty - u.y) * Math.min(1, dt * 11);
    }
  }

  function swapRemove(arr, i) { const last = arr.length - 1; if (i < last) arr[i] = arr[last]; arr.pop(); }

  // =========================================================
  // 4. GAME STATE, ADAPTIVE BOSS HP & DEBUG SANDBOX
  // =========================================================
  let state = 'MENU', paused = false, godMode = false;
  let globalTime = 0, stateTimer = 0, runTime = 0;
  let diveTimer = 1.1, formFireTimer = 1.3, reinforceTimer = 4.5, endlessBossTimer = 75;
  let shakeTime = 0, shakeMag = 0, flashAlpha = 0, flashColor = '#ffffff', timeScale = 1.0;

  let mode = 'ODYSSEY', dailyMut = null, curGalaxy = CFG.GALAXIES[0], curGalaxyIdx = 0, activeStoryMission = null;
  let curAscObj = CFG.ASCENSIONS[0];
  let isEliteSector = false, threatLv = 1, bossCounter = 0, eclipseLoop = 0;
  let bossAdaptMult = 1.0; // Grows dynamically based on how quickly you kill bosses!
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
    lives: 3, maxLives: 3, dual: false, bombs: 1, shieldHp: 0, shieldTimer: 0,
    spreadTimer: 0, laserTimer: 0, homingTimer: 0, rapidTimer: 0, timeTimer: 0, droneTimer: 0,
    overdriveTimer: 0, rageTimer: 0, fortressTimer: 0, jackpotTimer: 0, triMirrorTimer: 0,
    activeCd: 0, activeMaxCd: 13, droneFireCd: 0, invuln: 0
  };

  function getCosmetic(cat) { const d = STORE.get(); return CFG.COSMETICS[cat].find(i => i.id === d.equipped[cat]) || CFG.COSMETICS[cat][0]; }

  // =========================================================
  // 5. INPUT (INCLUDING F9 DEBUG & CUTSCENE ADVANCE!)
  // =========================================================
  const keys = {}, justPressed = new Set();
  const wasJustPressed = (k) => justPressed.has(k);
  // Self-contained arcade engines share one contract: start/stop/update/draw/isActive/setPaused
  const ARCADES = [ROVER, LAB, SUB, DRI, CRO];
  const activeArcade = () => ARCADES.find(m => m.isActive()) || null;
  const stopArcades = () => { for (const m of ARCADES) m.stop(); };
  const inOrbit = () => state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY';
  function abortToHome() {
    STORE.save(); // Starlight and kills earned so far are kept even if the app is closed next
    stopArcades(); DIR.end(); FX.reset(); FX.wipe('#38e8ff'); paused = false; CAMP.clearActiveLevel(); csWrap.classList.add('hidden'); state = 'MENU'; UI.showScreen('home');
  }

  // Key rebinding: a player's key is translated to the canonical key the engines read.
  // Arrow keys always work, and a canonical key that was rebound away is ignored.
  const BINDABLE = ['a', 'd', 'w', 's', ' ', 'k', 'e', 'shift', 'b', 'r', 'p'];
  function translateKey(k) {
    const binds = STORE.get().settings.keyBinds || {};
    for (const canon of BINDABLE) if (binds[canon] === k) return canon;
    if (BINDABLE.includes(k) && binds[k] && binds[k] !== k) return null;
    return k;
  }
  const isTyping = (el) => !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox' && el.type !== 'range'));

  // raw = physical key (menus, dialogue), k = canonical action key (gameplay)
  function pressKey(raw, k = raw) {
    const wasDown = k !== null && keys[k];
    if (k !== null) { keys[k] = true; if (!wasDown) justPressed.add(k); }
    if (wasDown) return;
    if (raw === 'f9') { UI.toggleDebug(); return; }
    if (raw === 'f8') {
      const arc = activeArcade(), inRun = !!arc || inOrbit();
      if (arc) arc.setPaused(true); else if (inRun) paused = true;
      UI.openBugReport(inRun); return;
    }
    if (FX.isBusy()) { if (raw === ' ' || raw === 'enter' || raw === 'escape') FX.skipChapter(); return; }
    if (CS.isActive()) {
      if (raw === ' ' || raw === 'enter') CS.advance();
      else if (raw === 'escape') CS.exit();
      return;
    }
    if (UI.isDraftOpen()) { if (raw >= '1' && raw <= '4') UI.pickDraftIndex(Number(raw) - 1); return; }
    const arc = activeArcade();
    if (k === 'r' && ((arc && !arc.isPaused()) || (inOrbit() && !paused))) { DIR.assist(); return; }
    if (arc) {
      if (k === 'p') arc.setPaused(!arc.isPaused());
      else if (raw === 'escape') { if (arc.isPaused()) abortToHome(); else arc.setPaused(true); }
      return;
    }
    if (k === 'p' && inOrbit()) paused = !paused;
    if ((k === 'e' || k === 'q') && inOrbit() && !paused) triggerActiveSkill();
    if ((k === 'b' || k === 'shift') && inOrbit() && !paused) triggerNovaBomb();
    if (raw === 'escape') { if (paused) abortToHome(); else if (inOrbit()) paused = true; }
  }
  function releaseKey(k) { if (k !== null) keys[k] = false; }

  window.addEventListener('keydown', e => {
    if (isTyping(e.target)) return; // bug reports and save codes need their spaces and letters
    const raw = e.key === 'Spacebar' ? ' ' : e.key.toLowerCase();
    if (UI.isCapturingKey()) { e.preventDefault(); UI.captureKey(raw); return; }
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(raw)) e.preventDefault();
    if (e.metaKey || e.ctrlKey) return;
    AUDIO.ensureWebAudio();
    pressKey(raw, translateKey(raw));
  });
  window.addEventListener('keyup', e => { const raw = e.key === 'Spacebar' ? ' ' : e.key.toLowerCase(); releaseKey(translateKey(raw)); if (raw === 'meta') for (const k in keys) keys[k] = false; });
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false; justPressed.clear(); touchDX = 0;
    const arc = activeArcade();
    if (arc) arc.setPaused(true); else if (inOrbit()) paused = true;
  });

  // =========================================================
  // 6. FX, SILENT STARLIGHT & COMBAT HELPERS
  // =========================================================
  function addShake(mag, dur = 0.14) {
    if (shakeMult <= 0 || activeTier === 0) return;
    mag *= shakeMult * (activeTier === 1 ? 0.5 : 1);
    if (mag > shakeMag || shakeTime <= 0) { shakeMag = mag; shakeTime = Math.max(shakeTime, dur); }
  }
  function screenFlash(color, alpha = 0.30) { if (activeTier <= 1) return; flashColor = color; flashAlpha = Math.max(flashAlpha, alpha); }
  function getMultiplier() { return Math.min(10, 1 + Math.floor(combo / 4)); }

  function addScore(pts, x, y, color = '#ffe44d', size = 11) {
    score += pts; const d = STORE.get(); if (score > d.highScore) d.highScore = score;
    if (score >= nextExtraLife) { player.lives = Math.min(player.maxLives, player.lives + 1); nextExtraLife += 65000; AUDIO.playSfx('powerup', 0.85); spawnPopup(player.x, player.y - 34, '1UP!', '#2de370', 16, 1.2, true); }
    if (x !== undefined) spawnPopup(x, y, '+' + pts, color, size, 0.58);
  }

  function earnStarlight(baseAmount) {
    if (DIR.has('goldrush')) baseAmount *= 2;
    const st = cachedStats || { creditMult: 1 };
    const ascBonus = 1 + (curAscObj ? curAscObj.starBonus : 0);
    const mutMult = dailyMut === 'hyper_swarm' ? 2.0 : (dailyMut ? 1.5 : 1.0);
    const amt = Math.max(1, Math.round(baseAmount * diffCfg.creditMult * st.creditMult * ascBonus * mutMult));
    runCredits += amt; STORE.addCredits(amt);
    csValEl.textContent = STORE.get().credits.toLocaleString();
    csAccumDelta += amt; csDeltaEl.textContent = `+${csAccumDelta}`;
    csPulseTimer = 0.9; csWrap.classList.add('pulse');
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
    for (let i = 0; i < chains.length; i++) if ((chains[i].a === e1 && chains[i].b === e2) || (chains[i].a === e2 && chains[i].b === e1)) { chains[i].life = 4.5; return; }
    chains.push({ a: e1, b: e2, life: 4.5 });
  }

  function triggerChainLightning(sx, sy, dmg, jumps, excludeE = null, color = '#ffe44d') {
    let cx = sx, cy = sy; const hit = new Set(); if (excludeE) hit.add(excludeE);
    const isPlague = build && build.synergies.has('plague_storm');
    AUDIO.playSfx('tesla', 0.45);
    for (let j = 0; j < Math.min(8, jumps); j++) {
      let best = null, bestD2 = 195 * 195;
      for (let i = 0; i < enemies.length; i++) { const e = enemies[i]; if (e.t < 0 || e.dead || hit.has(e)) continue; const d2 = (e.x - cx) ** 2 + (e.y - cy) ** 2; if (d2 < bestD2) { bestD2 = d2; best = e; } }
      if (best) {
        hit.add(best); if (isPlague) best.acidTimer = Math.max(best.acidTimer, 4.0);
        if (arcs.length < 24) arcs.push({ x1: cx, y1: cy, x2: best.x, y2: best.y, color: isPlague ? '#a8ff33' : color, life: 0.14 });
        cx = best.x; cy = best.y; applyEnemyDamage(best, dmg, true, 99, isPlague ? 'acid' : 'electric');
      } else if (boss && !boss.dying && state === 'BOSS_PLAY' && !hit.has(boss)) {
        hit.add(boss); if (arcs.length < 24) arcs.push({ x1: cx, y1: cy, x2: boss.x, y2: boss.y, color: isPlague ? '#a8ff33' : color, life: 0.14 });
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
  // 7. ALL 17 CLASS ACTIVE SKILLS (INCLUDING SWARM ARMADA SHIFT!)
  // =========================================================
  function triggerActiveSkill() {
    if (!build || player.activeCd > 0) return;
    const cls = build.cls, st = cachedStats;
    if (x2Active) { // X2 Fighter Prototype signature: replaces the class skill from Beat 10 on
      player.activeCd = player.activeMaxCd = Math.max(6, 11 * (1 - st.skillCdr));
      player.beamT = 1.3; player.invuln = Math.max(player.invuln, 1.3); addShake(9, 1.2); screenFlash('#00ffdd', 0.3);
      AUDIO.playSfx('hyper_beam', 1.0); spawnPopup(player.x, player.y - 44, 'HYPER-BEAM: MAX POWER!', '#ffd447', 15, 1.3, true);
      return;
    }
    player.activeCd = Math.max(3.5, cls.activeCd * (1 - st.skillCdr));
    player.activeMaxCd = player.activeCd;
    AUDIO.playSfx(cls.id === 'swarm' ? 'swarm_shift' : 'skill', 0.9);
    spawnRing(player.x, player.y, 110, 'ringCyan', 0.32);

    if (st.fx.skillMeteor) for (let k = 0; k < st.fx.skillMeteor; k++) dropStarfallMeteor(60 + Math.random() * (W - 120), 2.8 * st.dmgMult, build.synergies.has('acid_rain'));
    if (st.fx.skillClear) for (let i = ebCount - 1; i >= 0; i--) if ((ebPool[i].x - player.x) ** 2 + (ebPool[i].y - player.y) ** 2 < 210 * 210) killEBullet(i);

    const id = cls.id;
    if (id === 'swarm') {
      swarmFormIdx = (swarmFormIdx + 1) % SWARM_FORMS.length;
      addSwarmUnit(4);
      spawnPopup(player.x, player.y - 38, `FORMATION: ${SWARM_FORMS[swarmFormIdx]} (+4 SHIPS!)`, '#00ffdd', 13, 1.3, true);
      screenFlash('#00ffdd', 0.22);
      return;
    }

    spawnPopup(player.x, player.y - 34, cls.activeName.toUpperCase() + '!', cls.color, 13, 1.1, true);
    if (id === 'vanguard') { player.overdriveTimer = 4.2; player.invuln = Math.max(player.invuln, 1.2); screenFlash('#38e8ff', 0.25); }
    else if (id === 'pyromancer') { for (let k = 0; k < 8; k++) { const a = -Math.PI * 0.85 + (k / 7) * Math.PI * 0.7; spawnBullet(player.x, player.y - 12, Math.cos(a) * 280, Math.sin(a) * 280, 3.6 * st.dmgMult, 'fireball', { homing: true, life: 2.8 }); } }
    else if (id === 'technomancer') allyTurrets.push({ x: player.x, y: player.y - 34, life: 9.5, fireCd: 0.1 });
    else if (id === 'voltrunner') { for (let i = ebCount - 1; i >= 0; i--) if ((ebPool[i].x - player.x) ** 2 + (ebPool[i].y - player.y) ** 2 < 185 * 185) killEBullet(i); triggerChainLightning(player.x, player.y, 3.8 * st.dmgMult, 6 + st.chainJumps, null, '#ffe44d'); player.invuln = Math.max(player.invuln, 0.8); }
    else if (id === 'alchemist') { for (let i = ebCount - 1; i >= 0; i--) if ((ebPool[i].x - player.x) ** 2 + (ebPool[i].y - player.y) ** 2 < 220 * 220) killEBullet(i); spawnRing(player.x, player.y, 250, 'ringLime', 0.42); for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead) { enemies[i].acidTimer = 5.5; applyEnemyDamage(enemies[i], 2.4 * st.dmgMult, true, 99, 'acid'); } if (boss && !boss.dying) { boss.acidTimer = 5.5; if (!BOSSES.hasShieldedPylons(boss)) damageBossCore(6 * st.dmgMult); } }
    else if (id === 'chrono') { player.timeTimer = Math.max(player.timeTimer, 4.2); screenFlash('#a855ff', 0.30); }
    else if (id === 'bladedancer') { AUDIO.playSfx('scythe', 0.8); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283185; spawnBullet(player.x, player.y - 10, Math.cos(a) * 440, Math.sin(a) * 440, 2.8 * st.dmgMult, 'bladestorm', { pierce: 8, bounces: 3, life: 2.0 }); } }
    else if (id === 'astromancer') { for (let k = 0; k < 12; k++) dropStarfallMeteor(40 + (k / 11) * (W - 80), 3.4 * st.dmgMult, build.synergies.has('acid_rain')); }
    else if (id === 'architect') { AUDIO.playSfx('prism', 0.85); for (let k = -2; k <= 2; k++) { const a = k * 0.24; spawnBullet(player.x, player.y - 20, Math.sin(a) * 860, -Math.cos(a) * 860, 3.2 * st.dmgMult, 'prism_beam', { pierce: 4, refracts: 2, life: 1.4 }); } }
    else if (id === 'berserker') { player.rageTimer = 4.5; player.invuln = Math.max(player.invuln, 1.0); spawnRing(player.x, player.y, 190, 'ringRed', 0.36); for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead && (enemies[i].x - player.x) ** 2 + (enemies[i].y - player.y) ** 2 < 200 * 200) applyEnemyDamage(enemies[i], 4.2 * st.dmgMult, true); }
    else if (id === 'necromancer') { AUDIO.playSfx('necro', 0.9); for (let k = 0; k < 6; k++) spawnGhostAlly(player.x + (k - 2.5) * 26, player.y - 20, k === 0); }
    else if (id === 'chainwarden') { AUDIO.playSfx('chain', 0.9); const alive = enemies.filter(e => e.t >= 0 && !e.dead); for (let i = 0; i < Math.min(alive.length - 1, 14); i++) linkChain(alive[i], alive[i + 1]); spawnRing(player.x, player.y, 240, 'ringGold', 0.4); }
    else if (id === 'behemoth') { player.fortressTimer = 4.2; player.invuln = Math.max(player.invuln, 4.2); ebCount = 0; addShake(12, 0.35); spawnRing(player.x, player.y, 240, 'ringGold', 0.42); for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead && (enemies[i].x - player.x) ** 2 + (enemies[i].y - player.y) ** 2 < 220 * 220) applyEnemyDamage(enemies[i], 6.0 * st.dmgMult, true); }
    else if (id === 'gambler') { player.jackpotTimer = 5.0; screenFlash('#ff44ee', 0.28); AUDIO.playSfx('victory', 0.75); }
    else if (id === 'assassin') { if (boss && !boss.dying) { boss.markedTimer = 6.0; damageBossCore(12 * st.dmgMult); } else { let str = null; for (const e of enemies) if (e.t >= 0 && !e.dead && (!str || e.hp > str.hp)) str = e; if (str) { str.markedTimer = 6.0; applyEnemyDamage(str, 12 * st.dmgMult, false); } } spawnBullet(player.x, player.y - 24, 0, -1250, 8 * st.dmgMult, 'laser', { pierce: 10, life: 1.0 }); }
    else if (id === 'mirrortwin') { player.triMirrorTimer = 5.5; screenFlash('#00ffdd', 0.25); }
  }

  function triggerNovaBomb() {
    if (player.bombs <= 0) return;
    player.bombs--; AUDIO.playSfx('nova', 1.0); addShake(14, 0.38); screenFlash('#ff1a3c', 0.48);
    spawnRing(player.x, player.y, 440, 'ringRed', 0.48); spawnRing(player.x, player.y, 340, 'ringGold', 0.38);
    const bBonus = ebCount * 30; ebCount = 0; if (bBonus > 0) addScore(bBonus, W / 2, H / 2 - 40, '#ffe44d', 14);
    const novaMult = 1 + (cachedStats ? (cachedStats.fx.novaDmg || 0) : 0);
    for (let i = 0; i < enemies.length; i++) if (enemies[i].t >= 0 && !enemies[i].dead) applyEnemyDamage(enemies[i], 8 * novaMult, true);
    if (boss && !boss.dying && state === 'BOSS_PLAY') {
      const bd = 26 * novaMult;
      for (const p of boss.parts) if (p.hp > 0) p.hp = Math.max(0, p.hp - Math.round(bd * 0.6));
      if (!BOSSES.hasShieldedPylons(boss)) damageBossCore(bd);
    }
  }

  // =========================================================
  // 8. ALL 20 WEAPONS + SWARM FLEET VOLLEYS
  // =========================================================
  function getFireOrigins() {
    if (build.cls.id === 'swarm' && swarmUnits.length > 0) {
      // Every fighter in the Swarm Armada fires! (capped at 6 per volley for balanced density, rotating cleanly)
      const out = [];
      const step = Math.max(1, Math.floor(swarmUnits.length / 6));
      for (let i = 0; i < swarmUnits.length; i += step) out.push({ x: swarmUnits[i].x, y: swarmUnits[i].y });
      return out;
    }
    const list = (player.dual || build.veh.bonusWeapon === 'twin_barrels') ? [{ x: player.x - 15, y: player.y }, { x: player.x + 15, y: player.y }] : [{ x: player.x, y: player.y }];
    if (build.cls.id === 'mirrortwin') {
      list.push({ x: W - player.x, y: player.y });
      if (player.triMirrorTimer > 0) { list.push({ x: Math.max(24, player.x - 75), y: player.y }); list.push({ x: Math.min(W - 24, player.x + 75), y: player.y }); }
    }
    return list;
  }

  function fireWeaponVolley(wepId, lv, st, origins, isEcho = false) {
    const syns = build.synergies, fx = st.fx;
    const isSwarm = build.cls.id === 'swarm';
    // Swarm fighters fire many bolts at 0.58x per-bolt damage so fleet total scales smoothly!
    const swarmMul = isSwarm ? 0.58 : 1.0;
    const dmgScale = st.dmgMult * swarmMul * (player.rageTimer > 0 ? 1.85 : 1.0) * (1 + (lv - 1) * 0.22);
    const extraP = st.extraProj, bPierce = st.pierceBonus, wb = fx.wallBounce || 0, sh = !!fx.softHoming, spdM = 1 + (fx.projSpd || 0);

    if (!isEcho && build.cls.id === 'gambler' && Math.random() < 0.14) {
      const rndW = CFG.WEAPONS[(Math.random() * CFG.WEAPONS.length) | 0].id;
      if (rndW !== 'orbital_saws') fireWeaponVolley(rndW, 2, st, [{ x: player.x, y: player.y }], true);
    }

    if (wepId === 'pulse') {
      const cnt = isSwarm ? 1 : ((lv >= 4 ? 3 : (lv >= 2 ? 2 : 1)) + extraP), isVolt = syns.has('arc_pulse');
      if (!isEcho) AUDIO.playSfx('shoot', 0.46);
      for (const o of origins) for (let k = 0; k < cnt; k++) {
        const off = cnt === 1 ? 0 : (k - (cnt - 1) / 2) * 10;
        spawnBullet(o.x + off, o.y - 16, cnt >= 3 ? (k - (cnt - 1) / 2) * 32 : 0, -700 * spdM, 1.0 * dmgScale, 'std', { pierce: bPierce, bounces: wb, homing: sh, voltFork: isVolt || (build.cls.id === 'voltrunner' && (++pulseShotCounter % 4 === 0)) });
        shotsFired++;
      }
    } else if (wepId === 'shotgun') {
      const isPrism = syns.has('prism_wall'), pellets = Math.min(11, (isPrism ? 9 : 4 + lv) + extraP), fan = isPrism ? 0.60 : 0.44;
      if (!isEcho) AUDIO.playSfx('spread', 0.50);
      const o0 = origins[0];
      for (let k = 0; k < pellets; k++) {
        const a = -fan + (k / Math.max(1, pellets - 1)) * fan * 2;
        spawnBullet(o0.x, o0.y - 16, Math.sin(a) * 620 * spdM, -Math.cos(a) * 620 * spdM, (isPrism ? 0.92 : 0.72) * dmgScale, isPrism ? 'prism' : 'spread', { pierce: (isPrism ? 1 : 0) + bPierce, bounces: wb, life: isPrism ? 1.1 : 0.62 });
        shotsFired++;
      }
    } else if (wepId === 'railgun') {
      const isSing = syns.has('singularity'), isCat = syns.has('prism_cataclysm'), archM = build.cls.id === 'architect' ? 1.3 : 1.0;
      if (!isEcho) AUDIO.playSfx('laser', 0.54);
      for (const o of origins.slice(0, 3)) { spawnBullet(o.x, o.y - 24, 0, -1150, (isSing ? 2.6 : 2.0) * dmgScale * archM, isSing ? 'sing_beam' : 'laser', { pierce: 8, refracts: isCat ? 5 : 0, life: 1.0 }); shotsFired++; }
    } else if (wepId === 'missiles') {
      const isHell = syns.has('hellfire'), cnt = (lv >= 3 ? 2 : 1) + (lv >= 5 ? 1 : 0);
      if (!isEcho) AUDIO.playSfx('missile', 0.44);
      for (let k = 0; k < cnt; k++) { const s = (k % 2 === 0 ? -1 : 1); spawnBullet(player.x + s * 16, player.y - 8, s * (130 + k * 35), -240, (isHell ? 2.1 : 1.65) * dmgScale, isHell ? 'fireball' : 'missile', { homing: true, hellfire: isHell, life: 2.7 }); shotsFired++; }
    } else if (wepId === 'tesla') {
      if (!isEcho) AUDIO.playSfx('tesla', 0.44);
      for (const o of origins.slice(0, 3)) { spawnBullet(o.x, o.y - 18, 0, -670 * spdM, 1.1 * dmgScale, 'tesla', { chainJumps: 2 + Math.floor(lv / 2) + st.chainJumps }); shotsFired++; }
    } else if (wepId === 'sawblade') {
      const isStorm = syns.has('bladestorm'); if (!isEcho) AUDIO.playSfx('saw', 0.48);
      for (let k = 0; k < (lv >= 4 ? 2 : 1); k++) { spawnBullet(player.x, player.y - 20, isStorm ? (k === 0 ? -240 : 240) : (k === 0 ? -70 : 70), -480, (isStorm ? 1.9 : 1.4) * dmgScale * st.bladeDmgMult, isStorm ? 'bladestorm' : 'saw', { pierce: 10, boomerang: !isStorm, bounces: isStorm ? 6 : 0, life: isStorm ? 2.8 : 2.1 }); shotsFired++; }
    } else if (wepId === 'cryo') {
      const cnt = isSwarm ? 1 : ((lv >= 3 ? 2 : 1) + extraP); if (!isEcho) AUDIO.playSfx('cryo', 0.42);
      for (const o of origins.slice(0, 4)) for (let k = 0; k < cnt; k++) { const off = cnt === 1 ? 0 : (k - (cnt - 1) / 2) * 14; spawnBullet(o.x + off, o.y - 18, off * 2.5, -690 * spdM, 1.05 * dmgScale, 'cryo', { pierce: (lv >= 4 ? 1 : 0) + bPierce, chill: true, homing: sh }); shotsFired++; }
    } else if (wepId === 'napalm') {
      if (!isEcho) AUDIO.playSfx('spread', 0.46);
      spawnBullet(player.x, player.y - 18, (Math.random() - 0.5) * 40, -460, (syns.has('thermo_echo') ? 2.5 : 1.65) * dmgScale, 'napalm', { thermo: syns.has('thermo_echo'), life: 1.5 }); shotsFired++;
    } else if (wepId === 'vortex') {
      if (!isEcho) AUDIO.playSfx('vortex', 0.46);
      spawnBullet(player.x, player.y - 20, 0, -195, 0.78 * dmgScale, 'vortex', { pierce: 99, life: 3.0 }); shotsFired++;
    } else if (wepId === 'chakram') {
      const cnt = (lv >= 3 ? 2 : 1) + extraP; if (!isEcho) AUDIO.playSfx('saw', 0.40);
      for (let k = 0; k < cnt; k++) { spawnBullet(player.x, player.y - 16, (k % 2 === 0 ? 1 : -1) * (185 + k * 40), -520, 1.2 * dmgScale * st.bladeDmgMult, 'chakram', { pierce: 4, bounces: 3 + Math.floor(lv / 2), life: 2.4 }); shotsFired++; }
    } else if (wepId === 'flak') {
      const cnt = 1 + (lv >= 4 ? 1 : 0) + extraP; if (!isEcho) AUDIO.playSfx('spread', 0.40);
      for (let k = 0; k < cnt; k++) { spawnBullet(player.x + (k - (cnt - 1) / 2) * 16, player.y - 18, (Math.random() - 0.5) * 50, -560, 1.1 * dmgScale, 'flak', { life: 0.52 + Math.random() * 0.25, shrapnel: 4 + lv }); shotsFired++; }
    } else if (wepId === 'wingmen') {
      if (!isEcho) AUDIO.playSfx('shoot', 0.34);
      for (const o of origins.slice(0, 3)) { spawnBullet(o.x - 18, o.y - 10, -135, -640 * spdM, 0.88 * dmgScale, 'wing', { pierce: (lv >= 4 ? 1 : 0) + bPierce, bounces: wb }); spawnBullet(o.x + 18, o.y - 10, 135, -640 * spdM, 0.88 * dmgScale, 'wing', { pierce: (lv >= 4 ? 1 : 0) + bPierce, bounces: wb }); shotsFired += 2; }
    } else if (wepId === 'acid') {
      const cnt = isSwarm ? 1 : ((lv >= 3 ? 2 : 1) + extraP); if (!isEcho) AUDIO.playSfx('acid', 0.44);
      for (const o of origins.slice(0, 4)) for (let k = 0; k < cnt; k++) { spawnBullet(o.x, o.y - 16, (Math.random() - 0.5) * 70, -540 * spdM, 1.0 * dmgScale, 'acid', { acid: true, pierce: bPierce, life: 1.4 }); shotsFired++; }
    } else if (wepId === 'boomerang') {
      const isReaper = syns.has('phantom_reaper'); if (!isEcho) AUDIO.playSfx('scythe', 0.46);
      for (const side of [-1, 1]) { spawnBullet(player.x + side * 12, player.y - 16, side * 190, -520, (isReaper ? 1.85 : 1.32) * dmgScale * st.bladeDmgMult, isReaper ? 'reaper' : 'scythe', { pierce: 6, boomerang: true, scytheSide: side, life: 2.0 }); shotsFired++; }
    } else if (wepId === 'cluster') {
      if (!isEcho) AUDIO.playSfx('cluster', 0.48);
      spawnBullet(player.x, player.y - 18, (Math.random() - 0.5) * 35, -490, 1.55 * dmgScale, 'cluster', { clusterN: 5 + Math.floor(lv / 2), life: 1.4 }); shotsFired++;
    } else if (wepId === 'prism_beam') {
      const archM = build.cls.id === 'architect' ? 1.3 : 1.0; if (!isEcho) AUDIO.playSfx('prism', 0.46);
      for (const o of origins.slice(0, 3)) { spawnBullet(o.x, o.y - 20, 0, -820, 1.32 * dmgScale * archM, 'prism_beam', { pierce: 1 + bPierce, refracts: 3, life: 1.25 }); shotsFired++; }
    } else if (wepId === 'meteor') {
      const isAcidRain = syns.has('acid_rain');
      for (let k = 0; k < (lv >= 4 ? 2 : 1); k++) {
        let tx = 60 + Math.random() * (W - 120);
        if (enemies.length > 0) { const e = enemies[(Math.random() * enemies.length) | 0]; if (e.t >= 0 && !e.dead) tx = e.x; }
        else if (boss && !boss.dying) tx = boss.x;
        dropStarfallMeteor(tx, 2.2 * dmgScale, isAcidRain); shotsFired++;
      }
    } else if (wepId === 'chain_gun') {
      if (!isEcho) AUDIO.playSfx('chain', 0.48);
      for (const o of origins.slice(0, 3)) { spawnBullet(o.x, o.y - 18, 0, -760 * spdM, 1.22 * dmgScale, 'chain', { pierce: 2, chainShot: true, life: 1.6 }); shotsFired++; }
    } else if (wepId === 'solar_whip') {
      if (!isEcho) AUDIO.playSfx('scythe', 0.48);
      const isMael = syns.has('solar_maelstrom'), isOver = syns.has('starforge_omega');
      for (let k = -2; k <= 2; k++) {
        spawnBullet(player.x + k * 28, player.y - 24 - Math.abs(k) * 8, k * 95, -520, 1.55 * dmgScale * st.bladeDmgMult, isOver ? 'prism_beam' : 'napalm', {
          pierce: 4, refracts: isOver ? 2 : 0, hellfire: isMael, life: 0.55
        });
      }
      shotsFired += 3;
    } else if (wepId === 'quant_mines') {
      if (!isEcho) AUDIO.playSfx('vortex', 0.44);
      const isCol = syns.has('quantum_collapse');
      spawnBullet(player.x + (Math.random() - 0.5) * 32, player.y - 24, 0, -135, 2.5 * dmgScale, isCol ? 'vortex' : 'cluster', {
        clusterN: 6, life: 3.4, pierce: isCol ? 99 : 0
      });
      shotsFired++;
    } else if (wepId === 'grav_flail') {
      if (!isEcho) AUDIO.playSfx('saw', 0.46);
      const isWreck = syns.has('orbital_wreck');
      spawnBullet(player.x, player.y - 20, (Math.random() < 0.5 ? -1 : 1) * 210, -460, (isWreck ? 2.6 : 1.8) * dmgScale * st.bladeDmgMult, 'bladestorm', {
        pierce: 12, boomerang: true, bounces: isWreck ? 4 : 1, life: 2.4
      });
      shotsFired++;
    } else if (wepId === 'cryo_mortar') {
      if (!isEcho) AUDIO.playSfx('cryo', 0.48);
      const isBliz = syns.has('blizzard_barrage');
      spawnBullet(player.x, player.y - 18, (Math.random() - 0.5) * 40, -470, 1.9 * dmgScale, 'flak', {
        chill: true, shrapnel: isBliz ? 8 : 5, life: 0.72
      });
      shotsFired++;
    } else if (wepId === 'necro_orb') {
      if (!isEcho) AUDIO.playSfx('necro', 0.46);
      for (const o of origins.slice(0, 3)) { spawnBullet(o.x, o.y - 16, (Math.random() - 0.5) * 40, -560 * spdM, 1.18 * dmgScale, 'necro', { homing: true, necroShot: true, life: 2.2 }); shotsFired++; }
    }

    if (!isEcho && fx.tailgun && wepId === build.cls.startWeapon) { spawnBullet(player.x - 16, player.y, -260, -240, 0.72 * dmgScale, 'wing', { life: 0.9 }); spawnBullet(player.x + 16, player.y, 260, -240, 0.72 * dmgScale, 'wing', { life: 0.9 }); }
    if (!isEcho && fx.sidewinder && wepId === build.cls.startWeapon) { spawnBullet(player.x - 14, player.y - 8, -480, -80, 0.82 * dmgScale, 'spread', { bounces: 1, life: 1.2 }); spawnBullet(player.x + 14, player.y - 8, 480, -80, 0.82 * dmgScale, 'spread', { bounces: 1, life: 1.2 }); }
  }

  function tickPlayerWeapons(dt, st) {
    const firing = (keys[' '] || keys['z'] || keys['arrowup']);
    const rateMult = st.rofMult * (player.rapidTimer > 0 ? 1.48 : 1.0) * (player.overdriveTimer > 0 ? 1.65 : 1.0);
    const origins = getFireOrigins();
    const BASE_CD = {
      pulse: 0.17, shotgun: 0.48, railgun: 0.62, missiles: 0.72, tesla: 0.40, sawblade: 0.78,
      cryo: 0.28, napalm: 0.92, vortex: 1.75, chakram: 0.44, flak: 0.54, wingmen: 0.26,
      acid: 0.24, boomerang: 0.66, cluster: 0.88, prism_beam: 0.34, meteor: 1.05, chain_gun: 0.34, necro_orb: 0.36, solar_whip: 0.52, quant_mines: 0.95, grav_flail: 0.85, cryo_mortar: 0.88
    };
    const eff = { ...build.weapons };
    if (player.spreadTimer > 0) eff.shotgun = Math.max(eff.shotgun || 0, 2);
    if (player.laserTimer > 0)  eff.railgun = Math.max(eff.railgun || 0, 2);
    if (player.homingTimer > 0) eff.missiles = Math.max(eff.missiles || 0, 2);

    for (const [wid, lv] of Object.entries(eff)) {
      if (wid === 'orbital_saws') continue;
      wepCds[wid] = Math.max(0, (wepCds[wid] || 0) - dt);
      if (firing && wepCds[wid] <= 0 && bCount < MAX_BULLETS - 22) {
        wepCds[wid] = Math.max(0.08, (BASE_CD[wid] || 0.35) / (rateMult * (1 + (lv - 1) * 0.08)));
        fireWeaponVolley(wid, lv, st, origins, false);
        if (st.echoChance > 0 && Math.random() < st.echoChance) fireWeaponVolley(wid, lv, st, origins, true);
      }
    }

    vehSpecialCd -= dt;
    if (firing && vehSpecialCd <= 0) {
      const bw = build.veh.bonusWeapon;
      if (bw === 'shoulder_rockets') { vehSpecialCd = 1.3 / rateMult; fireWeaponVolley('missiles', 1, st, origins, true); }
      else if (bw === 'solar_lance') { vehSpecialCd = 2.2 / rateMult; fireWeaponVolley('railgun', 2, st, [{ x: player.x, y: player.y }], false); }
      else if (bw === 'prism_needles') { vehSpecialCd = 0.72 / rateMult; fireWeaponVolley('prism_beam', 1, st, [{ x: player.x - 14, y: player.y }, { x: player.x + 14, y: player.y }], true); }
      else if (bw === 'carpet_bombs') { vehSpecialCd = 1.55 / rateMult; fireWeaponVolley('cluster', 1, st, [{ x: player.x, y: player.y }], true); }
      else if (bw === 'ufo_pulse') { vehSpecialCd = 1.9 / rateMult; triggerChainLightning(player.x, player.y, 1.8 * st.dmgMult, 4, null, '#a8ff33'); }
      else if (bw === 'bio_spit') { vehSpecialCd = 0.65 / rateMult; fireWeaponVolley('acid', 1, st, [{ x: player.x, y: player.y }], true); }
      else if (bw === 'auto_vortex') { vehSpecialCd = 2.8 / rateMult; fireWeaponVolley('vortex', 1, st, [{ x: player.x, y: player.y }], true); }
    }
    if (build.cls.id === 'astromancer') {
      build.astroMeteorCd -= dt;
      if (build.astroMeteorCd <= 0 && (enemies.length > 0 || (boss && !boss.dying))) { build.astroMeteorCd = 4.5; fireWeaponVolley('meteor', 1, st, origins, true); }
    }
  }

  // =========================================================
  // 9. RUN LIFECYCLE, CUTSCENES, ADAPTIVE BOSS HP & ASCENSIONS
  // =========================================================
  function selectGalaxyByIdx(idx) { curGalaxyIdx = idx % CFG.GALAXIES.length; curGalaxy = CFG.GALAXIES[curGalaxyIdx]; }

  let x2Active = false;
  // Every run, in every mode, opens and closes through these two calls
  let pendingCond = null, dailyRun = false;
  function openRun(modeId, campaign, api, hud = true) {
    dailyRun = !!pendingCond; FX.wipe({ ORBITAL: '#ff3355', ROVER: '#00ffdd', LABYRINTH: '#ffe038', SUBTERRA: '#ff7a1a', DRIFT: '#ff44ee', CROSSING: '#44ff99' }[modeId], true);
    DIR.begin({ mode: modeId, campaign, api, condition: campaign ? (campaign.condition || 'none') : (pendingCond || undefined) }); pendingCond = null;
  }
  function closeRun() {
    const grade = DIR.result(); DIR.end();
    if (dailyRun && grade.rankI >= 2) { const d = STORE.get(), dy = DIR.daily(); if (d.dailyDone !== dy.day) { d.dailyDone = dy.day; STORE.addCredits(dy.reward); STORE.save(); grade.daily = dy.reward; } }
    dailyRun = false; return grade;
  }
  const orbitalAssist = {
    strike: (p) => { for (const e of enemies) if (!e.dead && e.t >= 0) applyEnemyDamage(e, 9 * p * cachedStats.dmgMult, true); if (boss && !boss.dying) { for (const pt of boss.parts) if (pt.hp > 0) pt.hp -= pt.maxHp * 0.25 * p; if (!BOSSES.hasShieldedPylons(boss)) damageBossCore(boss.maxHp * 0.05 * p); } for (let i = 0; i < 7; i++) spawnRing(60 + i * 70, 130 + (i % 3) * 70, 90, 'ringRed', 0.4); addShake(12, 0.5); },
    clear: () => { ebCount = 0; }, slow: (s) => { player.timeTimer = Math.max(player.timeTimer, s); },
    guard: (n) => { player.shieldHp = Math.min(6, player.shieldHp + n); player.shieldTimer = 30; player.lives = Math.min(player.maxLives, player.lives + 1); },
    rush: (s) => { player.rapidTimer = Math.max(player.rapidTimer, s); player.overdriveTimer = Math.max(player.overdriveTimer, s); player.invuln = Math.max(player.invuln, s); }
  };
  function startNewRun(campaignMode = false) {
    x2Active = false; player.beamT = 0;
    const d = STORE.get();
    mode = d.mode || 'ODYSSEY';
    diffCfg = CFG.DIFFICULTIES[d.difficulty] || CFG.DIFFICULTIES.VETERAN || Object.values(CFG.DIFFICULTIES)[0];
    curAscObj = CFG.ASCENSIONS[d.ascension || 0] || CFG.ASCENSIONS[0];
    dailyMut = d.dailyMutator ? CFG.getDailyMutator().id : null;
    const gIdx = CFG.GALAXIES.findIndex(g => g.id === d.startGalaxy);
    selectGalaxyByIdx(gIdx >= 0 ? gIdx : 0);

    const cls = UI.getActiveClass(), veh = UI.getActiveVehicle();
    const skillB = STORE.getSkillTreeBonuses();
    build = ROGUE.createRunBuild(cls, veh, skillB);
    if (veh.bonusWeapon === 'built_saws') build.weapons.orbital_saws = 1;
    if (dailyMut === 'synergy_chaos') for (let k = 0; k < 2; k++) { const rw = CFG.WEAPONS[(Math.random() * CFG.WEAPONS.length) | 0].id; build.weapons[rw] = (build.weapons[rw] || 0) + 1; }

    wepCds = {}; vehSpecialCd = 0.5; pulseShotCounter = 0;
    score = 0; stage = 1; bossCounter = 0; eclipseLoop = 0; bossAdaptMult = 1.0;
    threatLv = 1; runTime = 0; endlessBossTimer = 75;
    nextExtraLife = 45000; runKills = 0; runCredits = 0; runBosses = 0; shotsFired = 0; shotsHit = 0;
    combo = 0; comboTimer = 0; maxCombo = 0; paused = false; isEliteSector = false;

    let baseHp = veh.hp + (cls.id === 'behemoth' ? 4 : 0) + (skillB.maxHp || 0);
    if (dailyMut === 'glass_odyssey') baseHp = Math.min(2, baseHp);
    player.maxLives = Math.max(1, baseHp); player.lives = player.maxLives;
    player.x = W / 2; player.dual = false;
    player.bombs = Math.min(4, 1 + (skillB.addNova || 0));
    player.shieldHp = Math.min(6, veh.shield + (cls.id === 'behemoth' ? 2 : 0) + (skillB.addShield || 0));
    player.shieldTimer = player.shieldHp > 0 ? 22 : 0;
    player.spreadTimer = 0; player.laserTimer = 0; player.homingTimer = 0; player.rapidTimer = 0;
    player.timeTimer = 0; player.droneTimer = 0; player.overdriveTimer = 0; player.rageTimer = 0;
    player.fortressTimer = 0; player.jackpotTimer = 0; player.triMirrorTimer = 0;
    player.activeCd = 0; player.activeMaxCd = cls.activeCd; player.invuln = 1.6;

    if (cls.id === 'swarm') initSwarmFleet(7); else swarmUnits.length = 0;
    bCount = 0; ebCount = 0; enemies.length = 0; powerups.length = 0;
    arcs.length = 0; fireZones.length = 0; allyTurrets.length = 0; ghostAllies.length = 0; chains.length = 0; boss = null;
    cachedStats = ROGUE.computeStats(build, combo, player, dailyMut);
    player.hitbox = cachedStats.hitbox;

    csValEl.textContent = STORE.get().credits.toLocaleString(); csDeltaEl.textContent = '';
    csWrap.classList.remove('hidden');

    openRun('ORBITAL', campaignMode ? CAMP.getActiveLevel() : null, orbitalAssist); resetCondition();
    if (campaignMode) { player.shieldHp = Math.min(6, player.shieldHp + DIR.level().shield); return; }
    if (skillB.startDraft > 0) openDraftModal('APEX ARSENAL // BONUS STARTING DRAFT', false, () => beginCurrentModeStage());
    else beginCurrentModeStage();
  }

  function beginCurrentModeStage() {
    if (mode === 'BOSSRUSH') {
      openDraftModal(`BOSS #${bossCounter + 1} PREP // DRAFT 1`, true, () => openDraftModal(`BOSS #${bossCounter + 1} PREP // DRAFT 2`, true, () => startBossStage(bossCounter)));
      return;
    }
    startCombatStage(false);
  }

  function openDraftModal(title, isEliteOrBoss, onDone) {
    state = 'DRAFT'; bCount = 0; ebCount = 0; AUDIO.playSfx('draft', 0.85);
    const present = () => {
      const choices = ROGUE.generateDraftChoices(build, isEliteOrBoss);
      UI.showDraft(title, build, choices, (picked) => {
        ROGUE.applyChoice(build, picked, player);
        cachedStats = ROGUE.computeStats(build, combo, player, dailyMut); player.hitbox = cachedStats.hitbox;
        if (picked.kind === 'synergy') { AUDIO.playSfx('synergy', 1.0); screenFlash(picked.color, 0.40); spawnPopup(W / 2, H / 2 - 40, `⚡ ${picked.name}!`, picked.color, 18, 1.5, true); }
        else AUDIO.playSfx('buy', 0.85);
        if (onDone) onDone();
      }, () => { if (build.rerolls > 0) { build.rerolls--; AUDIO.playSfx('coin', 0.7); present(); } },
         (c) => { if (build.banishes > 0) { build.banishes--; build.banished.add(c.id); AUDIO.playSfx('hit', 0.7); present(); } });
    };
    present();
  }

  function openIntermissionMap() {
    state = 'EVENT'; bCount = 0; ebCount = 0;
    if (stage % 3 === 0) selectGalaxyByIdx(curGalaxyIdx + 1);
    // Boss every 2nd/3rd stage so players reach all 11 bosses cleanly!
    if (stage % 3 === 0) { startBossStage(bossCounter); return; }

    const nodes = ROGUE.generateRouteNodes(stage);
    const cards = nodes.map(n => ({
      icon: n.icon, color: n.color, name: n.name, badge: n.sub, desc: n.desc, btnText: 'JUMP →',
      onClick: () => {
        AUDIO.playSfx('stage_start', 0.75); UI.hideOverlay();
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
        btnText: it.bought ? '✓ SOLD' : `${it.cost} ✦`, disabled: it.bought || d.credits < it.cost,
        onClick: () => {
          if (it.bought || d.credits < it.cost) return;
          d.credits -= it.cost; it.bought = true; STORE.save(); AUDIO.playSfx('buy', 0.95);
          if (it.id === 'heal_hp') player.lives = Math.min(player.maxLives, player.lives + 1);
          else if (it.id === 'buy_shd') { player.shieldHp = Math.min(6, player.shieldHp + 2); player.shieldTimer = 22; }
          else if (it.id === 'buy_nova') player.bombs = Math.min(4, player.bombs + 1);
          else ROGUE.applyChoice(build, it, player);
          cachedStats = ROGUE.computeStats(build, combo, player, dailyMut); csValEl.textContent = d.credits.toLocaleString();
          renderShop();
        }
      }));
      UI.showEventScreen('🛒 BLACK MARKET MERCHANT', 'Trade Starlight ✦ for rare relics, weapons & repairs', player, cards, true, () => startCombatStage(false));
    };
    renderShop();
  }

  function openShrine() {
    const cards = [
      { icon: '☣', color: '#ff1a3c', name: 'ALTAR OF BLOOD', badge: 'HIGH RISK', desc: 'Sacrifice 1 HP for TWO instant Epic Drafts!', btnText: 'SACRIFICE (-1 HP)', disabled: player.lives <= 1,
        onClick: () => { player.lives = Math.max(1, player.lives - 1); AUDIO.playSfx('boss_warn', 0.8); UI.hideOverlay(); openDraftModal('ALTAR BLESSING 1', true, () => openDraftModal('ALTAR BLESSING 2', true, () => startCombatStage(false))); } },
      { icon: '✦', color: '#00ffdd', name: 'FOUNTAIN OF STARLIGHT', badge: 'SAFE', desc: 'Restore +1 HP, +2 Shields & gain +120✦.', btnText: 'DRINK',
        onClick: () => { player.lives = Math.min(player.maxLives, player.lives + 1); player.shieldHp = Math.min(6, player.shieldHp + 2); earnStarlight(120); AUDIO.playSfx('victory', 0.85); UI.hideOverlay(); startCombatStage(false); } },
      { icon: '🎲', color: '#a855ff', name: 'SHRINE OF CHAOS', badge: 'MYSTERY', desc: 'Gain +2 Rerolls, +2 Banishes & 1 Random Relic!', btnText: 'GAMBLE',
        onClick: () => { build.rerolls += 2; build.banishes += 2; const r = CFG.RELICS[(Math.random() * CFG.RELICS.length) | 0]; ROGUE.applyChoice(build, { kind: 'relic', id: r.id }, player); AUDIO.playSfx('synergy', 0.85); UI.hideOverlay(); startCombatStage(false); } }
    ];
    UI.showEventScreen('⛩ ANCIENT VOID SHRINE', 'Choose a blessing from the abyss', player, cards, false, null);
  }

  // POWER-AWARE DIRECTOR AI: Scales enemy HP & Elites with Threat + Ascension + Your Build Power Score!
  function spawnGalaxySquad(count, eliteChance, fromSides = true) {
    if (enemies.length >= 110) return;
    const roster = curGalaxy.enemies;
    const pwrScale = 1 + (cachedStats ? cachedStats.powerScore * 0.045 : 0);
    const ascHp = curAscObj ? curAscObj.hpMult : 1.0;
    const ascEl = curAscObj ? curAscObj.eliteAdd : 0;
    const hpScale = (1 + (threatLv - 1) * 0.28 + (stage - 1) * 0.20) * pwrScale * ascHp * (diffCfg.id === 'NIGHTMARE' ? 1.3 : 1.0);
    const affixes = ['ARMORED', 'SPLITTER', 'ENRAGED', 'SHIELDED', 'TELEPORTER'];

    for (let k = 0; k < count; k++) {
      if (enemies.length >= 110) break;
      const eType = roster[k % roster.length];
      const isElite = Math.random() < Math.min(0.75, eliteChance + ascEl);
      const affix = isElite ? affixes[(Math.random() * affixes.length) | 0] : null;
      const baseHp = (k % 3 === 2 ? 3.2 : (k % 3 === 1 ? 1.9 : 1.3)) * hpScale * (isElite ? (affix === 'ARMORED' ? 3.4 : 2.3) : 1.0);
      const col = k % 9, row = Math.floor(k / 9) % 5, homeX = 56 + col * 52, homeY = 88 + row * 38, fromLeft = (k % 2 === 0);
      enemies.push({
        uid: nextUid++, kind: eType, sprite: 'enemies/' + eType, isElite, affix,
        hp: Math.max(1, Math.round(baseHp)), maxHp: Math.max(1, Math.round(baseHp)),
        pts: isElite ? 350 : 90, starVal: isElite ? 14 : 4, col, row, homeX, homeY,
        x: fromSides ? (fromLeft ? -25 : W + 25) : homeX, y: fromSides ? (-20 - (k % 6) * 18) : -30,
        angle: 0, mode: 'ENTERING', t: -0.05 * (k % 12), fromLeft, diveT: 0, diveOriginX: homeX, diveOriginY: homeY, diveTargetX: W / 2,
        shotsLeft: isElite ? 3 : 1, animOffset: Math.random() * 10, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, blinkCd: 2.2, dead: false
      });
    }
  }

  function startCombatStage(eliteFlag) {
    isEliteSector = eliteFlag; bCount = 0; ebCount = 0; enemies.length = 0; fireZones.length = 0; allyTurrets.length = 0; chains.length = 0; boss = null;
    state = 'STAGE_INTRO'; stateTimer = 1.45;
    diveTimer = Math.max(0.35, 1.10 / diffCfg.diveRate);
    formFireTimer = Math.max(0.48, 1.30 / diffCfg.fireRate);
    reinforceTimer = mode === 'ENDLESS' ? 3.6 : 5.8;
    AUDIO.playSfx('stage_start', 0.80); AUDIO.playBgm(curGalaxy.bgm, 1.2); if (stage > 1) nextCondition(); FX.wipe(curGalaxy.accent); entryT = 0;

    const baseCount = Math.min(58, 30 + stage * 4 + (eliteFlag ? 12 : 0));
    const eliteChance = (dailyMut === 'elite_crisis' ? 0.45 : (eliteFlag ? 0.36 : Math.min(0.32, 0.08 + stage * 0.03)));
    spawnGalaxySquad(baseCount, eliteChance, true);
  }

  function startBonusStage() {
    bCount = 0; ebCount = 0; enemies.length = 0; boss = null; state = 'BONUS_INTRO'; stateTimer = 1.8; bonusHits = 0; bonusTotal = 40;
    AUDIO.playSfx('victory', 0.85); AUDIO.playBgm('bgm_bonus', 1.1);
    for (let wave = 0; wave < 5; wave++) for (let k = 0; k < 8; k++) {
      enemies.push({ uid: nextUid++, kind: 'bonus', sprite: 'enemies/bonus_prism', isElite: false, affix: null, wave, idxInWave: k, hp: 1, maxHp: 1, pts: 180, starVal: 4, x: -60, y: -60, angle: 0, mode: 'BONUS_PATH', t: -(0.35 + wave * 2.9 + k * 0.18), animOffset: k * 0.3, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, dead: false });
    }
  }

  // BOSS STAGE WITH CINEMATIC INTRO CUTSCENE + ADAPTIVE HP SCALING + UNIQUE FULL SCORE CROSSFADE!
  function startBossStage(targetIdx) {
    bCount = 0; ebCount = 0; enemies.length = 0; fireZones.length = 0; chains.length = 0;
    const campLv = CAMP.getActiveLevel();
    const spec = CFG.BOSSES[targetIdx % CFG.BOSSES.length];
    const galTarget = (campLv && campLv.galaxy) ? campLv.galaxy : spec.galaxy;
    const bgIdx = CFG.GALAXIES.findIndex(g => g.id === galTarget);
    if (bgIdx >= 0) selectGalaxyByIdx(bgIdx);

    const launchBattle = () => {
      state = 'BOSS_INTRO'; stateTimer = 1.9;
      boss = BOSSES.createBoss(targetIdx, diffCfg, W, eclipseLoop, bossAdaptMult, curAscObj);
      if (campLv && campLv.bossTitleOverride) boss.spec = { ...boss.spec, name: campLv.bossTitleOverride };
      if (campLv) {
        if (campLv.bossSprite) boss.spec = { ...boss.spec, sprite: campLv.bossSprite, subtitle: campLv.bossSignature === 'cherub' ? 'HALO LATTICE • TWIN WINGS • RADIANCE' : (campLv.bossSignature === 'carrier' ? 'FIGHTER WINGS • FLAK RAKES • BLINK DRIVE' : boss.spec.subtitle) };
        boss.signature = campLv.bossSignature || null;
        if (CAMP.hasEffort('regret_code')) { boss.hp = Math.round(boss.hp * 0.88); boss.maxHp = boss.hp; }
        if (boss.isWall && CAMP.hasEffort('shield_drop')) {
          for (const pt of boss.parts) if (pt.kind === 'pylon') pt.hp = Math.round(pt.hp * 0.5);
          spawnPopup(W / 2, H / 2 + 80, 'REGRET SHIELD SHATTERED BY THE HACKER!', '#00ffdd', 13, 2.6, true);
        }
      }
      if (dailyMut === 'synergy_chaos') { boss.hp = Math.round(boss.hp * 1.5); boss.maxHp = boss.hp; }
      AUDIO.playSfx('boss_warn', 1.0);
      AUDIO.playBgm(boss.spec.bgm, 1.3);
      const hpM = campLv ? DIR.level().hp : 1; if (hpM !== 1) { boss.hp = Math.round(boss.hp * hpM); boss.maxHp = boss.hp; }
      FX.bossCard({ name: boss.spec.name, sub: boss.spec.subtitle, color: curGalaxy.accent, sprite: boss.spec.sprite });
    };

    // Never double-play original boss intro cutscenes when Echoes Campaign cutscenes are active!
    if (!campLv && spec.intro && spec.intro.length > 0) {
      state = 'CUTSCENE';
      CS.play({
        cutsceneId: 'intro_' + spec.id,
        kind: 'intro',
        title: `BOSS #${spec.index} ENCOUNTER // ${spec.name}`,
        accent: spec.isSuperFinal ? '#ffd700' : '#ff3355',
        sprite: spec.sprite,
        backdrop: { acid: 'orbit_static', forge: 'foundry_orbit', cryo: 'crystal_field', cyber: 'fleet_battle', void: 'event_horizon', citadel: 'golden_citadel' }[curGalaxy.id],
        bgm: 'bgm_cutscene',
        sfx: 'boss_warn',
        lines: spec.intro
      }, launchBattle);
    } else {
      launchBattle();
    }
  }

  // ---------------- ORBITAL BATTLEFIELD CONDITIONS ----------------
  let rocks = [], condT = 0, windDir = 1, escorts = [], entryT = 1;
  function resetCondition() { rocks = []; condT = 2.5; escorts = [{ ox: -84, cd: 0.3 }, { ox: 84, cd: 0.55 }]; }
  function nextCondition() { if (CAMP.getActiveLevel() || dailyRun) return; DIR.setCondition(undefined); resetCondition(); }
  function updateCondition(dt) {
    if (DIR.has('meteors')) {
      if ((condT -= dt) <= 0) { condT = 1.1 + Math.random() * 1.1; if (rocks.length < 7) { const r = 13 + Math.random() * 15; rocks.push({ x: 30 + Math.random() * (W - 60), y: -30, vx: (Math.random() - 0.5) * 90, vy: 120 + Math.random() * 110, r, a: 0, va: (Math.random() - 0.5) * 5, hp: r * 0.3 }); } }
      for (let i = rocks.length - 1; i >= 0; i--) {
        const k = rocks[i]; k.x += k.vx * dt; k.y += k.vy * dt; k.a += k.va * dt;
        for (let j = bCount - 1; j >= 0; j--) if ((bPool[j].x - k.x) ** 2 + (bPool[j].y - k.y) ** 2 < k.r * k.r) { k.hp -= bPool[j].dmg || 1; if (!(bPool[j].pierce > 0)) killBullet(j); if (k.hp <= 0) break; }
        for (const e of enemies) if (!e.dead && e.t >= 0 && (e.x - k.x) ** 2 + (e.y - k.y) ** 2 < (k.r + 12) ** 2) { applyEnemyDamage(e, 5 * cachedStats.dmgMult, true); k.hp -= 1.2; }
        if ((player.x - k.x) ** 2 + (player.y - k.y) ** 2 < (k.r + 9) ** 2) { k.hp = 0; hitPlayer(null); }
        if (k.hp <= 0) { spawnParticles(k.x, k.y, ['#ff9a3a', '#8a7060', '#ffe44d'], 14, 200, 4); AUDIO.playSfx('bunker_break', 0.4); addScore(60, k.x, k.y); DIR.style(4); rocks.splice(i, 1); } else if (k.y > H + 40) rocks.splice(i, 1);
      }
    } else if (DIR.has('solarwind')) {
      condT -= dt; if (condT <= -3.2) { condT = 7 + Math.random() * 4; windDir *= -1; player.shieldHp = Math.min(6, player.shieldHp + 1); player.shieldTimer = 20; spawnPopup(player.x, player.y - 30, '+1 SOLAR SHIELD', '#ffe89a', 12, 1, true); AUDIO.playSfx('shield', 0.5); }
      if (condT < 0) player.x = Math.max(24, Math.min(W - 24, player.x + windDir * 105 * dt));
    } else if (DIR.has('wingmen')) for (const w of escorts) {
      w.x = (w.x === undefined ? player.x : w.x) + (Math.max(20, Math.min(W - 20, player.x + w.ox)) - (w.x === undefined ? player.x : w.x)) * Math.min(1, dt * 4.5);
      if ((w.cd -= dt) <= 0) { w.cd = 0.42; spawnBullet(w.x, player.y + 4, 0, -760, 1.1 * cachedStats.dmgMult, 'pulse', { life: 1.2 }); }
    }
  }
  function drawCondition() {
    if (DIR.has('nebula')) for (let i = 0; i < 7; i++) { const x = ((i * 137 + globalTime * (9 + i * 3)) % (W + 320)) - 160, y = (i * 151) % H, r = 120 + (i % 3) * 40; const v = ctx.createRadialGradient(x, y, 10, x, y, r); v.addColorStop(0, i % 2 ? 'rgba(168,85,255,0.17)' : 'rgba(255,68,238,0.13)'); v.addColorStop(1, 'rgba(120,40,200,0)'); ctx.fillStyle = v; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    for (const k of rocks) { ctx.save(); ctx.translate(k.x, k.y); ctx.fillStyle = 'rgba(255,122,26,0.3)'; ctx.beginPath(); ctx.moveTo(-k.r * 0.8, 0); ctx.lineTo(-k.vx * 0.16, -k.vy * 0.3); ctx.lineTo(k.r * 0.8, 0); ctx.fill(); ctx.rotate(k.a); ctx.fillStyle = '#6e5648'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, q = k.r * (i % 2 ? 0.82 : 1.05); ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); } ctx.fill(); ctx.fillStyle = '#a58570'; ctx.beginPath(); ctx.arc(-k.r * 0.25, -k.r * 0.3, k.r * 0.45, 0, 6.283); ctx.fill(); ctx.fillStyle = '#3f3028'; ctx.beginPath(); ctx.arc(k.r * 0.3, k.r * 0.2, k.r * 0.22, 0, 6.283); ctx.fill(); ctx.restore(); }
    if (DIR.has('solarwind') && condT < 0.9) { ctx.strokeStyle = `rgba(255,232,154,${condT > 0 ? 0.25 : 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); for (let i = 0; i < 22; i++) { const y = (i * 97) % H, x = (((i * 71 + globalTime * 620) % (W + 120)) - 60); const X = windDir > 0 ? x : W - x; ctx.moveTo(X, y); ctx.lineTo(X + windDir * 46, y); } ctx.stroke(); }
    if (DIR.has('wingmen') && escorts[0].x !== undefined && inOrbit()) for (const w of escorts) { queueGlow(TEX.glowCyan, w.x, player.y + 18, 14, 0.5); drawSpriteFitted(SPR.getSprite('ships/veh_interceptor'), w.x, player.y + 8 + Math.sin(globalTime * 3 + w.ox) * 3, 27, 27, 0); }
  }

  // Extra attack layers so the two late campaign bosses don't fight like their base patterns
  function updateSignature(b, dt) {
    b.sigCd = (b.sigCd === undefined ? 4 : b.sigCd) - dt;
    if (b.signature === 'cherub') {
      // Counter-rotating halo of light with one moving gap
      if (b.sigCd <= 0) { b.sigCd = b.phase >= 3 ? 3.4 : 4.8; const gap = Math.random() * 6.283, n = 22; AUDIO.playSfx('prism', 0.7); spawnRing(b.x, b.y, 130, 'ringGold', 0.4);
        for (let k = 0; k < n; k++) { const a = k / n * 6.283; let df = Math.abs(((a - gap + 9.4248) % 6.2832) - 3.1416); if (df < 0.42) continue; fireEnemyRadial(b.x, b.y, a, 135, 4, { curve: b.phase % 2 ? 0.35 : -0.35 }); } }
    } else if (b.signature === 'carrier') {
      // Hangar bays launch fighter wings, then flak rakes the flanks
      if (b.sigCd <= 0) { b.sigCd = b.phase >= 3 ? 4.2 : 5.6; AUDIO.playSfx('dive', 0.8); spawnPopup(b.x, b.y + 58, 'LAUNCHING FIGHTERS!', '#ff3355', 12, 1, true);
        for (const s of [-1, 1]) { for (let k = 0; k < 1 + (b.phase > 1 ? 1 : 0); k++) if (enemies.length < 14) enemies.push({ uid: nextUid++, kind: 'glitch_dart', sprite: 'enemies/glitch_dart', isElite: false, affix: null, hp: 5, maxHp: 5, pts: 180, starVal: 4, col: 4, row: 2, homeX: b.x + s * 90, homeY: b.y + 30, x: b.x + s * (60 + k * 30), y: b.y + 20, angle: Math.PI, mode: 'DIVING', t: 1, diveT: 0.4, diveOriginX: b.x, diveOriginY: b.y, diveTargetX: player.x, shotsLeft: 2, fireCd: 1, blinkCd: 2, flash: 0, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0 });
          for (let k = 0; k < 4; k++) fireEnemyRadial(b.x + s * 100, b.y + 10, Math.PI / 2 + s * (0.1 + k * 0.13), 185 + k * 12, 1); } }
    }
  }

  function damageBossCore(dmg) {
    if (!boss || boss.dying) return;
    const m = (boss.acidTimer > 0 ? 1.4 : 1.0) * (boss.markedTimer > 0 ? 2.5 : 1.0) * (cachedStats ? cachedStats.bossDmgMult : 1.0);
    BOSSES.applyBossDamage(boss, dmg * m, build && build.synergies.has('eclipse_breaker'));
    DIR.style(Math.min(2.2, dmg * 0.16));
    if (boss.hp <= 0) handleBossDefeated();
  }

  function handleBossDefeated() {
    if (!boss || boss.dying) return;
    boss.dying = true; boss.dyingTimer = boss.isWall ? 2.6 : 1.8; ebCount = 0; runBosses++; build.rerolls++;

    // ADAPTIVE BOSS HP SCALING BASED ON HOW QUICKLY YOU KILLED THIS BOSS!
    const killSec = boss.fightTime;
    if (killSec < 18)      { bossAdaptMult *= 1.55; spawnPopup(W / 2, H / 2, `FAST KILL (${killSec.toFixed(1)}s)! NEXT BOSS HP x${bossAdaptMult.toFixed(2)}`, '#ff44ee', 12, 2.0, true); }
    else if (killSec < 32) { bossAdaptMult *= 1.30; spawnPopup(W / 2, H / 2, `QUICK KILL (${killSec.toFixed(1)}s)! ADAPTIVE HP x${bossAdaptMult.toFixed(2)}`, '#ffe44d', 12, 1.8, true); }
    else if (killSec < 52) { bossAdaptMult *= 1.14; }

    FX.bossDown(boss.x, boss.y, curGalaxy.accent); DIR.style(160);
    AUDIO.playSfx('boss_boom', 1.0); addShake(15, 1.4); screenFlash('#ffffff', 0.60);
    spawnRing(boss.x, boss.y, 280, 'ringRed', 0.6);
    addScore(boss.spec.scoreBonus + stage * 400, boss.x, boss.y - 16, '#38e8ff', 19);
    earnStarlight(boss.spec.bounty);

    const d = STORE.get();
    STORE.discover('bosses', boss.spec.id);
    d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1;
    if (boss.spec.isSuperFinal) {
      d.stats.finalBossKills = (d.stats.finalBossKills || 0) + 1;
      if (d.ascension >= d.maxAscension && d.maxAscension < 10) d.maxAscension = d.ascension + 1;
    }
    if (d.difficulty === 'ACE' || d.difficulty === 'NIGHTMARE') d.stats.aceBossClears = (d.stats.aceBossClears || 0) + 1;
    if (stage > d.stats.maxStageCleared) d.stats.maxStageCleared = stage;
    d.stats.stagesClearedTotal = (d.stats.stagesClearedTotal || 0) + 1;

    // Unlock & Grant Boss-Exclusive Relic!
    const brDef = CFG.BOSS_RELICS.find(x => x.id === boss.spec.exclusiveRelic);
    if (brDef) {
      STORE.unlockBossRelic(brDef.id);
      ROGUE.applyChoice(build, { kind: 'boss_relic', id: brDef.id }, player);
    }
    STORE.save();
  }

  function onBossDeathAnimFinished(defeatedSpec) {
    bossCounter++;
    const campLv = CAMP.getActiveLevel();
    if (campLv && campLv.mode === 'ORBITAL') {
      // Skip original bosses.json defeat cutscene — Echoes of the Past plays its own story outro!
      csWrap.classList.add('hidden');
      state = 'MENU';
      CAMP.handleCampaignVictory(campLv, closeRun());
      return;
    }

    const brDef = CFG.BOSS_RELICS.find(x => x.id === defeatedSpec.exclusiveRelic) || null;

    const afterCutscene = () => {
      if (activeStoryMission && activeStoryMission.mode === 'SPACE') {
        const sm = activeStoryMission; activeStoryMission = null;
        const firstDone = STORE.completeStoryMission(sm.id);
        if (firstDone) { STORE.addCredits(sm.reward); STORE.save(); }
        finishRun(true, firstDone ? sm.reward : 0);
        return;
      }
      if (defeatedSpec.isSuperFinal) {
        // SUPER FINAL BOSS DEFEATED: Choice to Claim True Victory OR Enter Endless ECLIPSE LOOP+!
        eclipseLoop++;
        const cards = [
          {
            icon: '🏆', color: '#44ff66', name: 'CLAIM ECLIPSE VICTORY', badge: 'TRUE ENDING',
            desc: 'Finish this victorious run, claim all XP & Mastery, and unlock the next Ascension Tier!', btnText: 'VICTORY ★',
            onClick: () => { UI.hideOverlay(); finishRun(true); }
          },
          {
            icon: '∞', color: '#ff44ee', name: `ENTER ECLIPSE LOOP+${eclipseLoop}`, badge: 'ENDLESS PRESTIGE',
            desc: 'Keep your god-tier build & loop through Omega-scaled Galaxies for insane High Scores & Starlight!', btnText: 'LOOP+ →',
            onClick: () => { UI.hideOverlay(); stage++; openDraftModal('ECLIPSE LOOP+ // MYTHIC DRAFT', true, () => openIntermissionMap()); }
          }
        ];
        UI.showEventScreen('★ ASTRAL ECLIPSE SHATTERED! ★', 'All Six Galaxies are free — Choose your destiny!', player, cards, false, null);
        return;
      }

      if (mode === 'BOSSRUSH') { stage++; beginCurrentModeStage(); }
      else if (mode === 'ENDLESS') { AUDIO.playBgm(curGalaxy.bgm, 1.2); startCombatStage(false); }
      else { stage++; openDraftModal('WARLORD DEFEATED // EPIC DRAFT', true, () => openIntermissionMap()); }
    };

    if (defeatedSpec.defeat && defeatedSpec.defeat.length > 0) {
      state = 'CUTSCENE';
      CS.play({
        cutsceneId: 'defeat_' + defeatedSpec.id,
        kind: 'defeat',
        title: `VICTORY // ${defeatedSpec.name} DESTROYED`,
        accent: '#44ff66',
        sprite: defeatedSpec.sprite,
        backdrop: { acid: 'orbit_static', forge: 'foundry_orbit', cryo: 'crystal_field', cyber: 'fleet_battle', void: 'event_horizon', citadel: 'golden_citadel' }[curGalaxy.id],
        bgm: 'bgm_cutscene',
        sfx: 'victory',
        lootRelic: brDef,
        lines: defeatedSpec.defeat,
        force: defeatedSpec.isSuperFinal // Always celebrate Super Final Boss victory!
      }, afterCutscene);
    } else afterCutscene();
  }

  // =========================================================
  // 10. DEFERRED SAFE DAMAGE & DEATH QUEUE (0 CRASHES)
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

    const statusCnt = (e.burnTimer > 0 ? 1 : 0) + (e.chillTimer > 0 ? 1 : 0) + (e.acidTimer > 0 ? 1 : 0);
    if (fx.elemMaster && statusCnt >= 2) dmg *= (1 + fx.elemMaster);

    let isCrit = false;
    const effCrit = player.jackpotTimer > 0 ? 1.0 : st.critChance;
    if (!fromAoE && Math.random() < effCrit) {
      isCrit = true;
      const isJackpot = build.cls.id === 'gambler' && Math.random() < 0.25;
      const absZero = build.synergies.has('chrono_shatter') && e.chillTimer > 0;
      dmg *= isJackpot ? 5.0 : (absZero ? 3.5 : st.critMult);
      if (isJackpot) spawnPopup(e.x, e.y - 16, 'JACKPOT 5x!', '#ffe44d', 12, 0.5);
      if (fx.critNova || absZero) {
        spawnRing(e.x, e.y, 70, absZero ? 'ringCyan' : 'ringMagenta', 0.24);
        for (let k = 0; k < enemies.length; k++) { const ne = enemies[k]; if (ne !== e && !ne.dead && ne.t >= 0 && (ne.x - e.x) ** 2 + (ne.y - e.y) ** 2 < 4900) { ne.hp -= rawDmg * 0.9; if (ne.hp <= 0) ne.dead = true; } }
      }
    }

    if (elem === 'cryo' || (st.chillChance > 0 && Math.random() < st.chillChance)) e.chillTimer = Math.max(e.chillTimer, 3.5);
    if (elem === 'acid' || (st.acidChance > 0 && Math.random() < st.acidChance)) e.acidTimer = Math.max(e.acidTimer, 4.2);
    if (elem === 'burn' || (st.burnChance > 0 && Math.random() < st.burnChance)) e.burnTimer = Math.max(e.burnTimer, 3.2);
    if ((e.affix === 'SHIELDED' || e.kind === 'cyber_wall' || e.kind === 'aegis_paladin') && !fromAoE && !fx.armorPierce && e.acidTimer <= 0 && Math.abs(bulletVx) < 20 && dmg < 1.5) dmg *= 0.45;

    e.hp -= dmg;
    if (st.executePct > 0 && e.hp > 0 && (e.hp / e.maxHp) <= st.executePct) e.hp = 0;

    if (!fromAoE && chains.length > 0) {
      for (let i = 0; i < chains.length; i++) {
        const c = chains[i], other = c.a === e ? c.b : (c.b === e ? c.a : null);
        if (other && !other.dead) { other.hp -= dmg * 0.48; if (other.hp <= 0) other.dead = true; }
      }
    }
    if (e.hp <= 0) { e.dead = true; e.killedByCrit = isCrit; } else AUDIO.playSfx('hit', 0.42);
  }

  function processEnemyDeaths() {
    const st = cachedStats, fx = st.fx, d = STORE.get(), toSplit = [];
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i]; if (!e.dead) continue;
      const ex = e.x, ey = e.y;
      DIR.style(e.isElite ? 20 : 6.5);
      runKills++; d.stats.totalKills = (d.stats.totalKills || 0) + 1;
      if (e.isElite) d.stats.elitesKilled = (d.stats.elitesKilled || 0) + 1;
      combo++; comboTimer = fx.comboFlow ? 5.0 : 2.5;
      if (combo > maxCombo) maxCombo = combo; if (combo > d.stats.bestCombo) d.stats.bestCombo = combo;

      // Swarm Class reinforcement every 10 kills!
      if (build.cls.id === 'swarm' && ++build.killsForSwarm >= 10) { build.killsForSwarm = 0; addSwarmUnit(1); }
      if (fx.comboLaser && combo >= build.comboLaserMark + 10) { build.comboLaserMark = combo; spawnBullet(player.x, player.y - 24, 0, -1180, 3.5 * st.dmgMult, 'laser', { pierce: 8, life: 1.0 }); }
      if (fx.siphonKills && ++build.killsForSiphon >= 24) { build.killsForSiphon = 0; if (player.shieldHp < 6) player.shieldHp++; }
      if (build.cls.id === 'berserker' && ++build.killsForBerserk >= 22) { build.killsForBerserk = 0; player.shieldHp = Math.min(6, player.shieldHp + 1); }
      if (build.veh.bonusWeapon === 'bio_spit' && ++build.killsForBio >= 18) { build.killsForBio = 0; player.shieldHp = Math.min(6, player.shieldHp + 1); }

      AUDIO.playSfx(combo >= 8 ? 'kill_hi' : 'kill', e.isElite ? 0.78 : 0.52);
      spawnKillFx(ex, ey, [curGalaxy.accent, '#ffe44d', '#ffffff'], e.isElite);
      addScore(e.pts * getMultiplier(), ex, ey, e.killedByCrit ? '#ff44ee' : '#ffe44d', e.isElite ? 13 : 10);
      earnStarlight(e.starVal * (player.jackpotTimer > 0 ? 2 : 1));

      if (e.kind === 'bonus') bonusHits++;
      else if (Math.random() < (e.isElite ? 0.28 : 0.03)) {
        const ks = Object.keys(CFG.POWER_DROPS);
        powerups.push({ x: Math.max(28, Math.min(W - 28, ex)), y: ey, type: ks[(Math.random() * ks.length) | 0], phase: Math.random() * 6.28 });
      }

      if (build.synergies.has('star_overdrive')) { build.starSurgeTimer = 3.0; if (Math.random() < 0.35) spawnBullet(player.x, player.y - 16, (Math.random() - 0.5) * 140, -320, 1.4 * st.dmgMult, 'starbolt', { homing: true, life: 2.0 }); }
      if (st.killGhost > 0 && Math.random() < st.killGhost) spawnGhostAlly(ex, ey, fx.ghostCap && (++build.killsForGiantGhost % 12 === 0));
      if (fx.killVolt && arcs.length < 18) triggerChainLightning(ex, ey, 1.2 * st.dmgMult, fx.killVolt, e, '#ffe44d');
      if (fx.killAcid) spawnFireZone(ex, ey, 38, 2.0, true);
      if (e.burnTimer > 0 && build.cls.id === 'pyromancer') { spawnRing(ex, ey, 65, 'ringRed', 0.22); for (let k = 0; k < enemies.length; k++) if (!enemies[k].dead && (enemies[k].x - ex) ** 2 + (enemies[k].y - ey) ** 2 < 4225) enemies[k].hp -= 2.0; }
      if ((e.acidTimer > 0 || e.burnTimer > 0 || e.chillTimer > 0) && build.cls.id === 'alchemist') { for (let k = 0; k < enemies.length; k++) if (!enemies[k].dead && (enemies[k].x - ex) ** 2 + (enemies[k].y - ey) ** 2 < 6084) { if (e.acidTimer > 0) enemies[k].acidTimer = 3.8; if (e.burnTimer > 0) enemies[k].burnTimer = 2.8; } }

      for (let c = chains.length - 1; c >= 0; c--) {
        if (chains[c].a === e || chains[c].b === e) {
          const other = chains[c].a === e ? chains[c].b : chains[c].a;
          if (other && !other.dead) { other.hp -= 3.2 * st.dmgMult; spawnRing(other.x, other.y, 48, 'ringGold', 0.22); if (build.synergies.has('soul_chains')) spawnGhostAlly(other.x, other.y, false); }
          swapRemove(chains, c);
        }
      }
      if ((e.kind === 'acid_blob' || e.affix === 'SPLITTER') && !e.isMini && enemies.length + toSplit.length < 105) {
        for (const sx of [-18, 18]) toSplit.push({ uid: nextUid++, kind: e.kind, sprite: e.sprite, isElite: false, affix: null, isMini: true, hp: Math.max(1, Math.round(e.maxHp * 0.35)), maxHp: Math.max(1, Math.round(e.maxHp * 0.35)), pts: 45, starVal: 2, col: e.col, row: e.row, homeX: Math.max(40, Math.min(W - 40, ex + sx)), homeY: Math.min(260, ey), x: ex + sx, y: ey, angle: 0, mode: 'DIVING', t: 1, diveT: 0.45, diveOriginX: ex + sx, diveOriginY: ey, diveTargetX: player.x, shotsLeft: 0, animOffset: Math.random() * 10, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, blinkCd: 9, dead: false });
      }
      if (e.kind === 'magma_core' && Math.random() < 0.45) for (let k = 0; k < 4; k++) fireEnemyRadial(ex, ey, (k / 4) * 6.283185 + 0.4, 155 * diffCfg.bulletSpeed, 4);
      swapRemove(enemies, i);
    }
    for (let i = 0; i < toSplit.length; i++) enemies.push(toSplit[i]);
  }

  function fireEnemyAimed(ex, ey, speedMult = 1, angleOffset = 0, spriteIdx = 0) {
    let tx = player.x;
    if ((diffCfg.id === 'ACE' || diffCfg.id === 'NIGHTMARE') && Math.random() < 0.55) tx += ((keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0)) * 68;
    const ascSpd = curAscObj ? curAscObj.spdMult : 1.0;
    const spd = Math.min(440, (215 + stage * 11 + threatLv * 7) * diffCfg.bulletSpeed * ascSpd * speedMult * (dailyMut === 'bullet_blitz' ? 1.35 : 1));
    const ang = Math.atan2(player.y - ey, tx - ex) + (Math.random() - 0.5) * 0.10 + angleOffset;
    spawnEBullet(ex, ey, Math.cos(ang) * spd, Math.sin(ang) * spd, 5.5, spriteIdx, false, false, 0, 0, 7.0);
  }
  function fireEnemyRadial(ex, ey, ang, speed, spriteIdx = 3, opts = {}) {
    spawnEBullet(ex, ey, Math.cos(ang) * speed, Math.sin(ang) * speed, spriteIdx === 7 ? 7 : 5.5, spriteIdx, !!opts.bounce, !!opts.homing, opts.curve || 0, opts.hp || 0, 7.0);
  }

  function hitPlayer(ramEnemy = null, swarmUnitIdx = -1) {
    if (godMode) return;
    if (player.invuln > 0) {
      if (ramEnemy && (player.fortressTimer > 0 || build.cls.id === 'behemoth' || build.veh.bonusWeapon === 'leviathan_hull')) applyEnemyDamage(ramEnemy, 15 * cachedStats.dmgMult, true);
      return;
    }
    if (state !== 'PLAYING' && state !== 'BOSS_PLAY') return;
    const st = cachedStats, fx = st.fx;

    // SWARM CLASS: Individual mini-fighters absorb hits before you lose a life!
    if (build.cls.id === 'swarm' && swarmUnits.length > 1) {
      const idx = swarmUnitIdx >= 0 ? swarmUnitIdx : swarmUnits.length - 1;
      const lost = swarmUnits[idx];
      spawnParticles(lost.x, lost.y, ['#00ffdd', '#ff3355', '#fff'], 10, 180);
      swarmUnits.splice(idx, 1);
      player.invuln = 0.55;
      AUDIO.playSfx('kill', 0.6);
      spawnPopup(lost.x, lost.y - 12, `FLEET: ${swarmUnits.length}`, '#00ffdd', 10, 0.55);
      return;
    }

    if (ramEnemy && (build.cls.id === 'behemoth' || build.veh.bonusWeapon === 'leviathan_hull' || fx.thorns)) {
      applyEnemyDamage(ramEnemy, 18 * st.dmgMult, true);
      if (player.shieldHp > 0) { player.shieldHp--; player.invuln = 0.7 * st.invulnMult; AUDIO.playSfx('shield', 0.85); spawnRing(player.x, player.y, 130, 'ringGold', 0.28); return; }
    }
    if (player.shieldHp > 0) {
      player.shieldHp--; player.invuln = (build.veh.id === 'spectre' ? 1.8 : 0.85) * st.invulnMult;
      AUDIO.playSfx('shield', 0.9); addShake(6, 0.16);
      spawnRing(player.x, player.y, (build.veh.bonusWeapon === 'ram_nova' || fx.hitNova) ? 185 : 88, 'ringCyan', 0.28);
      if (fx.hitSlow) player.timeTimer = Math.max(player.timeTimer, fx.hitSlow);
      if (build.veh.bonusWeapon === 'ram_nova' || fx.hitNova) for (let i = 0; i < enemies.length; i++) if (!enemies[i].dead && (enemies[i].x - player.x) ** 2 + (enemies[i].y - player.y) ** 2 < 36100) applyEnemyDamage(enemies[i], 8, true);
      return;
    }

    combo = 0; DIR.hit();
    if (player.dual) { player.dual = false; player.invuln = 1.6 * st.invulnMult; AUDIO.playSfx('kill', 0.85); spawnPopup(player.x, player.y - 26, 'WINGMAN LOST!', '#ff5c7c', 12, 0.9, true); return; }

    player.lives--; ebCount = 0;
    if (fx.hitSlow) player.timeTimer = Math.max(player.timeTimer, fx.hitSlow);

    if (player.lives <= 0 && build.revivesLeft > 0) {
      build.revivesLeft--; player.lives = Math.max(1, Math.ceil(player.maxLives * 0.5));
      player.shieldHp = Math.min(6, player.shieldHp + 2); player.invuln = 3.0;
      if (build.cls.id === 'swarm') initSwarmFleet(6);
      AUDIO.playSfx('synergy', 1.0); screenFlash('#ffe44d', 0.55); spawnRing(player.x, player.y, 400, 'ringGold', 0.5);
      spawnPopup(W / 2, H / 2 - 20, '★ PHOENIX REVIVE! ★', '#ffe44d', 18, 1.6, true);
      for (let i = 0; i < enemies.length; i++) if (!enemies[i].dead) applyEnemyDamage(enemies[i], 10, true);
      return;
    }

    AUDIO.playSfx('player_die', 1.0); addShake(13, 0.36); screenFlash('#ff1a3c', 0.45);
    spawnRing(player.x, player.y, 120, 'ringRed', 0.4);
    if (player.lives <= 0) finishRun(false);
    else { if (build.cls.id === 'swarm') initSwarmFleet(5); state = 'PLAYER_DEAD'; stateTimer = 1.5; }
  }

  function finishRun(victory = false, storyReward = 0) {
    state = 'GAME_OVER'; csWrap.classList.add('hidden');
    const d = STORE.get(), prevHigh = d.highScore; if (score > d.highScore) d.highScore = score;
    const xpMult = diffCfg.xpMult * (1 + (cachedStats ? (cachedStats.fx.xpGain || 0) : 0));
    const xpEarned = Math.round((score / 30 + runKills * 5 + runBosses * 260 + (victory ? 1200 : 0)) * xpMult);
    STORE.addClassXp(build.cls.id, xpEarned);
    const rankRes = STORE.addXp(xpEarned);
    if (maxCombo > d.stats.bestCombo) d.stats.bestCombo = maxCombo;
    STORE.save();
    UI.showGameOver({
      victory, score, stage, kills: runKills, maxCombo, adaptMult: bossAdaptMult, bossesSlain: runBosses,
      ascension: curAscObj.lv, ascUnlocked: victory ? d.maxAscension : 0,
      creditsEarned: runCredits, xpEarned, newHigh: score > 0 && score >= prevHigh, rankResult: rankRes, build, storyReward, isRover: false, grade: closeRun(), campaignLevel: CAMP.getActiveLevel()
    });
  }

  // =========================================================
  // 11. MAIN UPDATE LOOP
  // =========================================================
  function update(dt) {
    globalTime += dt;
    UI.tickPreview(dt);

    if (csPulseTimer > 0) { csPulseTimer -= dt; if (csPulseTimer <= 0) { csWrap.classList.remove('pulse'); csDeltaEl.textContent = ''; csAccumDelta = 0; } }

    const warpMult = (state === 'STAGE_INTRO' || state === 'BONUS_INTRO' || state === 'BOSS_INTRO') ? 3.5 : (player.timeTimer > 0 ? 0.35 : 1.0);
    starSlowY = (starSlowY + 34 * warpMult * dt) % H;
    starFastY = (starFastY + 106 * warpMult * dt) % H;
    if (activeTier >= 2) {
      nebulaY1 += 18 * warpMult * dt; nebulaY2 += 12 * warpMult * dt;
      if (nebulaY1 > H) nebulaY1 = -540; if (nebulaY2 > H) nebulaY2 = -540;
      for (let i = 0; i < atmoDots.length; i++) { atmoDots[i].y += atmoDots[i].sp * warpMult * dt; if (atmoDots[i].y > H + 10) { atmoDots[i].y = -10; atmoDots[i].x = Math.random() * W; } }
    }

    if (!build || paused || CS.isActive() || UI.isDebugOpen() || state === 'MENU' || state === 'DRAFT' || state === 'EVENT' || state === 'CUTSCENE' || state === 'GAME_OVER') return;

    timeScale = player.timeTimer > 0 ? (build && build.cls.id === 'chrono' ? 0.22 : 0.38) : 1.0;
    const edt = dt * timeScale;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);
    if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 2.5);

    if (state === 'PLAYING' || state === 'BOSS_PLAY') {
      runTime += dt;
      const newThreat = 1 + Math.floor((runTime / 26) * (diffCfg.threatRate || 1.0));
      if (newThreat > threatLv) { threatLv = newThreat; spawnPopup(W / 2, 72, `⚠ THREAT LEVEL ${threatLv}!`, '#ff4466', 13, 1.4, true); }
    }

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

      const moving = (keys['arrowleft'] || keys['a'] || keys['arrowright'] || keys['d'] || Math.abs(touchDX) > 1);
      if (moving) { build.kineticCharge = Math.min(1, build.kineticCharge + dt * 0.6); build.siegeCharge = Math.max(0, build.siegeCharge - dt * 1.5); }
      else { build.siegeCharge = Math.min(1, build.siegeCharge + dt * 0.7); build.kineticCharge = Math.max(0, build.kineticCharge - dt * 1.2); }

      const spd = player.baseSpeed * st.speedMult * (player.rapidTimer > 0 || player.overdriveTimer > 0 ? 1.18 : 1);
      const margin = player.dual ? 38 : Math.round(22 * st.shipScale);
      if (keys['arrowleft'] || keys['a']) player.x -= spd * dt;
      if (keys['arrowright'] || keys['d']) player.x += spd * dt;
      if (touchDX) { const s = Math.max(-spd * dt * 1.5, Math.min(spd * dt * 1.5, touchDX)); player.x += s; touchDX -= s; } // the ship follows the thumb, up to 1.5x its speed
      player.x = Math.max(margin, Math.min(W - margin, player.x));
      if (st.fx.mineTrail && (mineTravel += Math.abs(player.x - (mineX ?? player.x))) > 120) { mineTravel = 0; spawnBullet(player.x, player.y - 24, 0, -135, 2, 'cluster', { clusterN: 6, life: 3.4, pierce: 0 }); }
      mineX = player.x;
      updateSwarmFleet(dt);

      const canFire = (state === 'PLAYING' || state === 'BONUS_PLAY' || state === 'BOSS_PLAY');
      if (canFire) tickPlayerWeapons(dt, st);

      if (fx.shdRegen && canFire) { build.shdRegenTimer += dt; if (build.shdRegenTimer >= (fx.shdRegen >= 2 ? 14 : 22)) { build.shdRegenTimer = 0; if (player.shieldHp < 6) player.shieldHp++; } }
      if (fx.autoTurret && canFire) { build.autoTurretTimer += dt; if (build.autoTurretTimer >= 16) { build.autoTurretTimer = 0; allyTurrets.push({ x: player.x, y: player.y - 32, life: 8.5, fireCd: 0.1 }); } }
      if (fx.voltAura && canFire) { build.voltAuraTimer += dt; if (build.voltAuraTimer >= 0.85) { build.voltAuraTimer = 0; triggerChainLightning(player.x, player.y, 1.5 * st.dmgMult, 2 + st.chainJumps, null, '#ffe44d'); } }

      if ((fx.frostAura || fx.burnAura) && canFire) {
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i]; if (e.t < 0 || e.dead) continue;
          const d2 = (e.x - player.x) ** 2 + (e.y - player.y) ** 2;
          if (fx.frostAura && d2 < fx.frostAura * fx.frostAura) e.chillTimer = Math.max(e.chillTimer, 1.0);
          if (fx.burnAura && d2 < fx.burnAura * fx.burnAura) { e.burnTimer = Math.max(e.burnTimer, 1.5); applyEnemyDamage(e, dt * 3.0 * st.dmgMult, true, 99, 'burn'); }
        }
      }

      const ripLv = build.weapons.orbital_saws || 0;
      if (ripLv > 0 && canFire) {
        const isReaper = build.synergies.has('phantom_reaper'), sawCount = Math.min(6, 2 + Math.floor(ripLv / 2) + (isReaper ? 1 : 0));
        const orbitR = (54 + ripLv * 4) * Math.min(1.3, st.areaMult);
        ripSawHitCd -= dt; const doDmg = ripSawHitCd <= 0; if (doDmg) ripSawHitCd = 0.14;
        for (let k = 0; k < sawCount; k++) {
          const a = globalTime * (isReaper ? 5.6 : 4.4) + (k / sawCount) * 6.283185;
          const sx = player.x + Math.cos(a) * orbitR, sy = player.y + Math.sin(a) * orbitR * 0.72;
          for (let j = ebCount - 1; j >= 0; j--) if ((ebPool[j].x - sx) ** 2 + (ebPool[j].y - sy) ** 2 < 256) killEBullet(j);
          if (doDmg) for (let j = 0; j < enemies.length; j++) if (!enemies[j].dead && (enemies[j].x - sx) ** 2 + (enemies[j].y - sy) ** 2 < 676) applyEnemyDamage(enemies[j], (isReaper ? 2.4 : 1.5) * st.dmgMult * st.bladeDmgMult, true);
        }
        if (isReaper) { build.reaperWaveCd -= dt; if (build.reaperWaveCd <= 0) { build.reaperWaveCd = 1.65; fireWeaponVolley('boomerang', ripLv, st, [{ x: player.x, y: player.y }], true); } }
      }

      const totalDrones = Math.min(6, st.permDrones + (player.droneTimer > 0 ? 2 : 0));
      if (totalDrones > 0 && canFire) {
        const droneDmg = st.minionDmgMult * st.dmgMult, isFlak = build.synergies.has('flak_matrix');
        const isHive = build.synergies.has('hive_overmind');
        const fireNow = player.droneFireCd <= 0 && (enemies.length > 0 || (boss && !boss.dying));
        if (fireNow) player.droneFireCd = isFlak ? 0.62 : 0.44;
        for (let k = 0; k < totalDrones; k++) {
          const ang = globalTime * 3.8 + (k / totalDrones) * 6.283185, dx = player.x + Math.cos(ang) * 44, dy = player.y + Math.sin(ang) * 24;
          if (fireNow) spawnBullet(dx, dy - 8, 0, -640, droneDmg, isFlak ? 'flak' : (isHive ? 'tesla' : 'rapid'), { life: isFlak ? 0.55 : 2.0, shrapnel: 4, chainJumps: isHive ? 2 : 0 });
          for (let j = ebCount - 1; j >= 0; j--) if ((ebPool[j].x - dx) ** 2 + (ebPool[j].y - dy) ** 2 < 225) killEBullet(j);
        }
      }

      for (let i = allyTurrets.length - 1; i >= 0; i--) {
        const tu = allyTurrets[i]; tu.life -= dt; tu.fireCd -= dt;
        if (tu.fireCd <= 0 && canFire && (enemies.length > 0 || (boss && !boss.dying))) { tu.fireCd = 0.22; spawnBullet(tu.x, tu.y - 10, (Math.random() - 0.5) * 45, -680, 1.5 * st.minionDmgMult * st.dmgMult, 'rapid'); }
        if (tu.life <= 0) swapRemove(allyTurrets, i);
      }

      for (let i = ghostAllies.length - 1; i >= 0; i--) {
        const g = ghostAllies[i]; g.life -= dt;
        let tx = W / 2, ty = 120, bestD2 = 9999999, targetE = null;
        for (let k = 0; k < enemies.length; k++) { const e = enemies[k]; if (e.t < 0 || e.dead) continue; const d2 = (e.x - g.x) ** 2 + (e.y - g.y) ** 2; if (d2 < bestD2) { bestD2 = d2; tx = e.x; ty = e.y; targetE = e; } }
        if (!targetE && boss && !boss.dying) { tx = boss.x; ty = boss.y; }
        const ang = Math.atan2(ty - g.y, tx - g.x), sp = g.giant ? 260 : 340;
        g.vx += (Math.cos(ang) * sp - g.vx) * Math.min(1, dt * 6); g.vy += (Math.sin(ang) * sp - g.vy) * Math.min(1, dt * 6);
        g.x += g.vx * dt; g.y += g.vy * dt;
        if (targetE && (targetE.x - g.x) ** 2 + (targetE.y - g.y) ** 2 < 484) {
          applyEnemyDamage(targetE, (g.giant ? 5.0 : 2.6) * st.minionDmgMult * st.dmgMult, true);
          if (build.synergies.has('plague_legion')) spawnFireZone(g.x, g.y, 44, 2.5, true);
          g.hp--; spawnParticles(g.x, g.y, ['#7dffaa', '#ffffff'], 6, 140);
        } else if (boss && !boss.dying && !BOSSES.hasShieldedPylons(boss) && Math.abs(g.x - boss.x) < (boss.isWall ? 250 : 55) && Math.abs(g.y - boss.y) < (boss.isWall ? 70 : 38)) {
          damageBossCore((g.giant ? 6.0 : 3.0) * st.minionDmgMult * st.dmgMult); g.hp--;
        }
        if (g.hp <= 0 || g.life <= 0) swapRemove(ghostAllies, i);
      }
    }

    chainPulseCd -= dt;
    const doVoltChain = build.synergies.has('volt_chains') && chainPulseCd <= 0; if (doVoltChain) chainPulseCd = 0.32;
    for (let i = chains.length - 1; i >= 0; i--) {
      const c = chains[i]; c.life -= dt; if (c.life <= 0 || c.a.dead || c.b.dead) { swapRemove(chains, i); continue; }
      const dx = c.b.x - c.a.x; c.a.x += dx * 0.45 * dt; c.b.x -= dx * 0.45 * dt;
      if (doVoltChain) { applyEnemyDamage(c.a, 0.9 * st.dmgMult, true, 99, 'electric'); applyEnemyDamage(c.b, 0.9 * st.dmgMult, true, 99, 'electric'); }
    }

    for (let i = fireZones.length - 1; i >= 0; i--) {
      const fz = fireZones[i]; fz.life -= dt; fz.dmgCd -= dt;
      if (fz.dmgCd <= 0) {
        fz.dmgCd = 0.26; const r2 = fz.r * fz.r, zd = 0.95 * st.dotMult;
        for (let j = 0; j < enemies.length; j++) { const e = enemies[j]; if (e.t >= 0 && !e.dead && (e.x - fz.x) ** 2 + (e.y - fz.y) ** 2 < r2) { if (fz.isAcid) e.acidTimer = 3.5; else e.burnTimer = 2.5; applyEnemyDamage(e, zd, true, 99, fz.isAcid ? 'acid' : 'burn'); } }
        if (boss && !boss.dying && !BOSSES.hasShieldedPylons(boss) && (boss.x - fz.x) ** 2 + (boss.y - fz.y) ** 2 < (fz.r + 60) ** 2) damageBossCore(0.9);
      }
      if (fz.life <= 0) swapRemove(fireZones, i);
    }

    rebuildSpatialGrid();

    // Update Player Bullets + O(1) Spatial-Grid Collision + Boss Wall Collision!
    for (let i = bCount - 1; i >= 0; i--) {
      const b = bPool[i]; b.life -= dt;
      if (b.life <= 0) {
        if (b.kind === 'flak') { const cnt = b.shrapnel || 5; spawnRing(b.x, b.y, 44, 'ringGold', 0.20); for (let k = 0; k < cnt; k++) { const a = (k / cnt) * 6.283185; spawnBullet(b.x, b.y, Math.cos(a) * 420, Math.sin(a) * 420, b.dmg * 0.72, 'spread', { life: 0.34 }); } }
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
        for (let k = 0; k < enemies.length; k++) { const e = enemies[k]; if (e.t < 0 || e.dead) continue; const dx = b.x - e.x, dy = b.y - e.y, d2 = dx * dx + dy * dy; if (d2 < pullR2 && d2 > 16) { const d = Math.sqrt(d2); e.x += (dx / d) * 120 * dt; e.y += (dy / d) * 120 * dt; } }
        if (b.tickCd <= 0) { b.tickCd = 0.25; for (let k = 0; k < enemies.length; k++) if (!enemies[k].dead && (b.x - enemies[k].x) ** 2 + (b.y - enemies[k].y) ** 2 < 3600) applyEnemyDamage(enemies[k], b.dmg, true, 99, 'vortex'); if (build.synergies.has('meteor_vortex') && Math.random() < 0.35) dropStarfallMeteor(b.x, b.dmg * 2.4, build.synergies.has('acid_rain')); }
      }

      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.bounces > 0) {
        if (b.x < 10 || b.x > W - 10) { b.vx *= -1; b.x = Math.max(10, Math.min(W - 10, b.x)); b.bounces--; }
        if (b.y < 14 || b.y > H - 14) { b.vy *= -1; b.y = Math.max(14, Math.min(H - 14, b.y)); b.bounces--; }
      } else if (b.y < -45 || b.y > H + 45 || b.x < -35 || b.x > W + 35) { killBullet(i); continue; }

      if (fx.bulletEat && (b.kind === 'laser' || b.kind === 'sing_beam' || b.kind === 'saw' || b.kind === 'bladestorm') && ebCount > 0) {
        for (let eb = ebCount - 1; eb >= 0; eb--) if ((ebPool[eb].x - b.x) ** 2 + (ebPool[eb].y - b.y) ** 2 < 324 && Math.random() < fx.bulletEat) killEBullet(eb);
      }

      if (b.kind !== 'vortex') {
        const gx = Math.max(0, Math.min(GRID_COLS - 1, (b.x / CELL_W) | 0)), gy = Math.max(0, Math.min(GRID_ROWS - 1, (b.y / CELL_H) | 0));
        const cell = gridCells[gy * GRID_COLS + gx];
        const bScale = 1 + Math.min(0.6, fx.bulletScale || 0);
        const hw = Math.round(((b.kind === 'sing_beam') ? 32 : (b.kind === 'laser' || b.kind === 'bladestorm' || b.kind === 'meteor') ? 26 : 19) * bScale);
        let removed = false;
        for (let c = 0; c < cell.length; c++) {
          const e = cell[c]; if (e.dead || b.lastHitId === e.uid) continue;
          if (Math.abs(b.x - e.x) < hw && Math.abs(b.y - e.y) < 19) {
            b.lastHitId = e.uid; shotsHit++;
            if (b.kind === 'tesla' || b.voltFork) triggerChainLightning(e.x, e.y, b.dmg * 0.72, b.chainJumps || (2 + st.chainJumps), e, '#ffe44d');
            if (b.chainShot || (st.chainChance > 0 && Math.random() < st.chainChance)) {
              let nb = null, nd2 = 175 * 175;
              for (let k = 0; k < enemies.length; k++) { const ne = enemies[k]; if (ne !== e && !ne.dead && ne.t >= 0) { const d2 = (ne.x - e.x) ** 2 + (ne.y - e.y) ** 2; if (d2 < nd2) { nd2 = d2; nb = ne; } } }
              if (nb) {
                linkChain(e, nb);
                const extraC = fx.chainExtra || 0;
                if (extraC > 0) {
                  let nb2 = null, d2b = 175 * 175;
                  for (let k = 0; k < enemies.length; k++) { const ne = enemies[k]; if (ne !== e && ne !== nb && !ne.dead && ne.t >= 0) { const d2 = (ne.x - nb.x) ** 2 + (ne.y - nb.y) ** 2; if (d2 < d2b) { d2b = d2; nb2 = ne; } } }
                  if (nb2) linkChain(nb, nb2);
                }
              }
            }
            if (b.kind === 'napalm' || b.hellfire || b.kind === 'fireball' || b.kind === 'meteor') { spawnFireZone(e.x, e.y, b.thermo ? 64 : (b.kind === 'meteor' ? 54 : 44), 2.8, b.acidMeteor); spawnRing(e.x, e.y, b.thermo ? 82 : 52, b.acidMeteor ? 'ringLime' : 'ringRed', 0.24); }
            if (b.kind === 'cluster' && b.clusterN > 0) {
              const isStar = build.synergies.has('cluster_prism'), isInf = build.synergies.has('cluster_nova'), n = isStar ? 10 : b.clusterN;
              spawnRing(e.x, e.y, 58, isStar ? 'ringCyan' : 'ringRed', 0.24);
              for (let k = 0; k < n; k++) { const a = (k / n) * 6.283185; spawnBullet(e.x, e.y, Math.cos(a) * 280, Math.sin(a) * 280, b.dmg * 0.68, isStar ? 'prism' : (isInf ? 'fireball' : 'napalm'), { life: 0.34, splitDone: true }); }
            }
            if (b.refracts > 0) for (let k = 0; k < b.refracts; k++) { const a = -0.7 + (k / Math.max(1, b.refracts - 1)) * 1.4; spawnBullet(e.x, e.y - 6, Math.sin(a) * 700, -Math.cos(a) * 700, b.dmg * 0.62, 'prism', { pierce: 1, life: 0.72, splitDone: true }); }
            if (fx.pullOnHit) {
              for (let k = 0; k < cell.length; k++) if (cell[k] !== e && !cell[k].dead) { cell[k].x += (e.x - cell[k].x) * 0.16; cell[k].y += (e.y - cell[k].y) * 0.16; }
            }
            if (fx.splitOnHit && !b.splitDone && b.pierce === 0) { spawnBullet(e.x, e.y, -210, -480, b.dmg * 0.55, 'std', { life: 0.7, splitDone: true }); spawnBullet(e.x, e.y, 210, -480, b.dmg * 0.55, 'std', { life: 0.7, splitDone: true }); }
            if (b.kind === 'flak') { spawnRing(b.x, b.y, 44, 'ringGold', 0.2); for (let k = 0; k < (b.shrapnel || 5); k++) { const a = (k / (b.shrapnel || 5)) * 6.283185; spawnBullet(b.x, b.y, Math.cos(a) * 400, Math.sin(a) * 400, b.dmg * 0.7, 'spread', { life: 0.30, splitDone: true }); } }

            const elem = b.acid ? 'acid' : (b.chill ? 'cryo' : (b.kind === 'tesla' ? 'electric' : (b.kind === 'napalm' ? 'burn' : 'normal')));
            applyEnemyDamage(e, b.dmg, false, b.vx, elem);
            if (b.pierce > 0) b.pierce--; else { killBullet(i); removed = true; break; }
          }
        }
        if (removed) continue;
      }

      if (boss && !boss.dying && state === 'BOSS_PLAY') {
        const coreShielded = BOSSES.hasShieldedPylons(boss);
        let hit = false;
        for (const p of boss.parts) {
          if (p.hp <= 0) continue;
          const px = boss.x + p.ox, py = boss.y + p.oy;
          if (Math.abs(b.x - px) < 24 && Math.abs(b.y - py) < 24) {
            p.hp -= b.dmg * st.bossDmgMult; shotsHit++; hit = true; AUDIO.playSfx('boss_hit', 0.55);
            if (p.hp <= 0) { AUDIO.playSfx('boss_crack', 0.9); addShake(8, 0.25); spawnRing(px, py, 74, 'ringGold', 0.32); addScore(1500, px, py, '#ffe44d', 13); earnStarlight(45); }
            break;
          }
        }
        const coreW = boss.isWall ? 70 : 58, coreH = boss.isWall ? 68 : 36;
        if (!hit && Math.abs(b.x - boss.x) < coreW && Math.abs(b.y - boss.y) < coreH) {
          shotsHit++; hit = true;
          if (coreShielded) AUDIO.playSfx('shield', 0.5);
          else {
            if (b.chill) boss.chillTimer = 2.5; if (b.acid || b.acidMeteor) boss.acidTimer = 4.0;
            if (b.kind === 'napalm' || b.hellfire || st.burnChance > 0.5) boss.burnTimer = 3.0;
            AUDIO.playSfx('boss_hit', 0.45); damageBossCore(b.dmg);
          }
        }
        if (hit && b.kind !== 'vortex') { if (b.pierce > 0) b.pierce--; else killBullet(i); }
      }
    }

    // Powerups
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i]; p.y += 118 * dt; p.x += Math.sin(globalTime * 5 + p.phase) * 28 * dt;
      if (p.y > H + 26) { swapRemove(powerups, i); continue; }
      if (canControl && Math.abs(p.x - player.x) < (player.dual ? 38 : 28) && Math.abs(p.y - player.y) < 28) {
        const def = CFG.POWER_DROPS[p.type];
        AUDIO.playSfx('powerup', 0.85); spawnRing(player.x, player.y, 68, 'ringCyan', 0.28);
        spawnPopup(player.x, player.y - 26, def.name + '!', def.color, 12, 1.0, true);
        if (p.type === 'DUAL') { if (build.cls.id === 'swarm') addSwarmUnit(3); else player.dual = true; }
        else if (p.type === 'SPREAD') player.spreadTimer = Math.min(20, player.spreadTimer + def.dur);
        else if (p.type === 'LASER')  player.laserTimer  = Math.min(16, player.laserTimer + def.dur);
        else if (p.type === 'HOMING') player.homingTimer = Math.min(20, player.homingTimer + def.dur);
        else if (p.type === 'SHIELD') { player.shieldHp = Math.min(6, player.shieldHp + 2); player.shieldTimer = Math.max(4, def.dur * (1 + (fx.shdDur || 0))); }
        else if (p.type === 'RAPID')  player.rapidTimer  = Math.min(18, player.rapidTimer + def.dur);
        else if (p.type === 'TIME')   player.timeTimer   = Math.min(12, player.timeTimer + def.dur);
        else if (p.type === 'DRONES') player.droneTimer  = Math.min(22, player.droneTimer + def.dur);
        else if (p.type === 'NOVA')   player.bombs = Math.min(4, player.bombs + 1);
        swapRemove(powerups, i);
      }
    }

    // Enemy Bullets + Swarm Unit Collisions + Graze
    const hitR = player.dual ? 24 : player.hitbox, grazeR2 = (hitR + 24) * (hitR + 24);
    for (let i = ebCount - 1; i >= 0; i--) {
      if (i >= ebCount) continue;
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
        if (build.cls.id === 'swarm' && swarmUnits.length > 0) {
          let hitSwarm = false;
          for (let s = swarmUnits.length - 1; s >= 0; s--) {
            if (Math.abs(b.x - swarmUnits[s].x) < 10 && Math.abs(b.y - swarmUnits[s].y) < 10) {
              killEBullet(i); hitPlayer(null, s); hitSwarm = true; break;
            }
          }
          if (hitSwarm) continue;
        } else {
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
    }

    // Continuous Reinforcements + Threat Escalation
    if (state === 'PLAYING') {
      const spawnBonus = 1 + (fx.spawnRate || 0) + (dailyMut === 'hyper_swarm' ? 0.85 : 0);
      reinforceTimer -= edt * spawnBonus;
      if (reinforceTimer <= 0 && (mode === 'ENDLESS' || (enemies.length > 0 && enemies.length < 40 && runTime > 10))) {
        spawnGalaxySquad(Math.min(20, 7 + threatLv * 2), Math.min(0.5, 0.12 + threatLv * 0.04 + (isEliteSector ? 0.2 : 0)), true);
        reinforceTimer = Math.max(2.5, (mode === 'ENDLESS' ? 5.0 : 8.0) - threatLv * 0.25);
      }
      if (mode === 'ENDLESS' && (endlessBossTimer -= dt) <= 0) {
        endlessBossTimer = 78; selectGalaxyByIdx(curGalaxyIdx + 1);
        openDraftModal('ENDLESS SURGE // DRAFT UPGRADE', true, () => startBossStage(bossCounter));
        return;
      }

      const inForm = enemies.filter(e => e.mode === 'FORMATION' && !e.dead);
      const rage = enemies.length <= 7 ? 1.6 : 1.0;
      diveTimer -= edt * rage;
      if (diveTimer <= 0 && inForm.length > 0) {
        const e = inForm[(Math.random() * inForm.length) | 0];
        e.mode = 'DIVING'; e.diveT = 0; e.diveOriginX = e.x; e.diveOriginY = e.y; e.diveTargetX = player.x + (Math.random() - 0.5) * 55;
        e.shotsLeft = e.isElite ? 3 : 2; AUDIO.playSfx('dive', 0.4);
        diveTimer = Math.max(0.32, (1.20 - threatLv * 0.06) / diffCfg.diveRate);
      }
      formFireTimer -= edt * diffCfg.fireRate * (dailyMut === 'glass_odyssey' ? 1.4 : 1.0) * rage;
      if (formFireTimer <= 0 && inForm.length > 0) {
        const sh = inForm[(Math.random() * inForm.length) | 0];
        fireEnemyAimed(sh.x, sh.y + 12, 0.98, 0, sh.isElite ? 2 : 0);
        if (sh.isElite) { fireEnemyAimed(sh.x, sh.y + 12, 0.95, -0.18, 1); fireEnemyAimed(sh.x, sh.y + 12, 0.95, 0.18, 1); }
        formFireTimer = Math.max(0.38, 1.30 - threatLv * 0.06) + Math.random() * 0.35;
      }
    }

    const dotS = st.dotMult, enemySpdM = diffCfg.enemySpeed * (curAscObj ? curAscObj.spdMult : 1.0) * (1 + (fx.enemySpd || 0) + (dailyMut === 'hyper_swarm' ? 0.3 : 0) + (DIR.has('goldrush') ? 0.18 : 0));
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (e.dead) continue;
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.markedTimer > 0) e.markedTimer = Math.max(0, e.markedTimer - dt);
      if (e.acidTimer > 0) { e.acidTimer = Math.max(0, e.acidTimer - dt); e.hp -= dt * 1.4 * dotS; if (e.hp <= 0) { e.dead = true; continue; } }
      if (e.burnTimer > 0) { e.burnTimer = Math.max(0, e.burnTimer - dt); e.hp -= dt * 1.7 * dotS; if (e.hp <= 0) { e.dead = true; continue; } }
      const prevX = e.x, prevY = e.y, myDt = edt * (e.chillTimer > 0 ? 0.55 : 1.0) * (e.affix === 'ENRAGED' ? 1.32 : 1.0);

      if (e.mode === 'BONUS_PATH') {
        e.t += myDt; if (e.t < 0) continue; const p = e.t / 3.4;
        if (e.wave === 0) { e.x = -30 + p * (W + 60); e.y = 195 + Math.sin(p * 6.8) * 145; }
        else if (e.wave === 1) { const s = e.idxInWave % 2 === 0 ? 1 : -1; e.x = W / 2 + s * Math.cos(p * 7.2) * 200; e.y = -20 + p * 540; }
        else { e.x = W / 2 + Math.sin(p * 8.0 + e.wave) * 210; e.y = 120 + p * 360 + Math.cos(p * 12) * 55; }
        e.angle = Math.atan2(e.y - prevY, e.x - prevX) + Math.PI / 2;
        if (p >= 1.05) { e.dead = true; e.starVal = 0; e.pts = 0; }
      } else if (e.mode === 'ENTERING') {
        e.t += myDt * 1.35 * enemySpdM; if (e.t < 0) continue;
        const p = Math.min(1, e.t), ease = 1 - Math.pow(1 - p, 3), sx = e.fromLeft ? -25 : W + 25;
        e.x = sx + (e.homeX - sx) * ease + Math.sin(p * Math.PI) * (e.fromLeft ? 150 : -150) * (1 - p);
        e.y = -20 + (e.homeY + 20) * ease + Math.sin(p * Math.PI * 1.5) * 85 * (1 - p);
        e.angle = Math.atan2(e.y - prevY, e.x - prevX) + Math.PI / 2;
        if (p >= 1) { e.mode = 'FORMATION'; e.angle = 0; }
      } else if (e.mode === 'FORMATION') {
        e.x = W / 2 + (e.homeX - W / 2) * (1 + Math.sin(globalTime * 2.2) * 0.04) + Math.sin(globalTime * 1.5 * enemySpdM) * 28;
        e.y = e.homeY + Math.cos(globalTime * 2.2 + e.col * 0.35) * 4; e.angle = 0;
      } else if (e.mode === 'DIVING') {
        e.diveT += myDt * enemySpdM;
        if ((e.kind === 'frost_wraith' || e.affix === 'TELEPORTER') && (e.blinkCd -= myDt) <= 0) { e.blinkCd = 2.4; e.x = Math.max(40, Math.min(W - 40, e.x + (Math.random() < 0.5 ? -85 : 85))); }
        e.x += Math.sin(e.diveT * 4.5) * 145 * myDt + Math.sign(player.x - e.x) * 48 * myDt;
        e.y += (240 + threatLv * 12) * enemySpdM * myDt;
        if (e.shotsLeft > 0 && e.y > 140 && e.y < H - 150 && Math.random() < myDt * 2.5 * diffCfg.fireRate) { e.shotsLeft--; fireEnemyAimed(e.x, e.y + 10, 1.05, 0, e.isElite ? 2 : 0); }
        e.angle = Math.atan2(e.y - prevY, e.x - prevX) + Math.PI / 2;
        if (e.y > H + 28) { e.y = -24; e.mode = 'ENTERING'; e.t = 0.2; }
      }
      if ((state === 'PLAYING' || state === 'BOSS_PLAY') && e.t >= 0 && Math.abs(e.x - player.x) < (hitR + 14) && Math.abs(e.y - player.y) < 19) hitPlayer(e);
    }

    updateCondition(dt);
    if (player.beamT > 0) {
      player.beamT -= dt; const bd = 26 * st.dmgMult * dt;
      for (let i = 0; i < enemies.length; i++) { const e = enemies[i]; if (!e.dead && e.t >= 0 && e.y < player.y && Math.abs(e.x - player.x) < 40) { e.hp -= bd * 1.6; if (e.hp <= 0) e.dead = true; } }
      for (let i = ebCount - 1; i >= 0; i--) if (Math.abs(ebPool[i].x - player.x) < 40 && ebPool[i].y < player.y) killEBullet(i);
      if (boss && !boss.dying && state === 'BOSS_PLAY') {
        for (const pt of boss.parts) if (pt.hp > 0 && Math.abs(boss.x + pt.ox - player.x) < 46) pt.hp -= bd * 1.4;
        if (Math.abs(boss.x - player.x) < (boss.isWall ? 230 : 70) && !BOSSES.hasShieldedPylons(boss)) damageBossCore(bd);
      }
    }
    processEnemyDeaths();

    if (boss && state === 'BOSS_PLAY') {
      if (boss.signature && !boss.dying) updateSignature(boss, edt);
      const bStat = BOSSES.updateBoss(boss, dt, edt, {
        W, H, player, diffCfg, fireBullet: fireEnemyAimed, fireRadial: fireEnemyRadial,
        hitPlayer: () => hitPlayer(null), onBossKilled: () => handleBossDefeated(),
        spawnMinion: (kind, mx, my) => {
          if (enemies.length >= 100) return;
          enemies.push({ uid: nextUid++, kind, sprite: 'enemies/' + kind, isElite: false, affix: null, hp: 3, maxHp: 3, pts: 100, starVal: 3, col: 4, row: 2, homeX: mx, homeY: my + 30, x: mx, y: my, angle: Math.PI, mode: 'DIVING', t: 1, diveT: 0.4, diveOriginX: mx, diveOriginY: my, diveTargetX: player.x, shotsLeft: 1, animOffset: 0, burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0, blinkCd: 9, dead: false });
        },
        spawnPowerup: (x, y) => { const ks = Object.keys(CFG.POWER_DROPS); powerups.push({ x, y, type: ks[(Math.random() * ks.length) | 0], phase: 0 }); },
        spawnParticles, spawnRing, addShake, screenFlash, spawnPopup, playSfx: (n, v) => AUDIO.playSfx(n, v)
      });
      if (bStat === 'DEAD') {
        const spec = boss.spec; boss = null;
        onBossDeathAnimFinished(spec);
        return;
      }
    }

    if (state === 'PLAYING' && mode !== 'ENDLESS' && enemies.length === 0) {
      const campLv = CAMP.getActiveLevel();
      if (campLv && campLv.mode === 'ORBITAL') {
        earnStarlight(40); STORE.save();
        openDraftModal(`VANGUARD CLEARED // PREP FOR ${campLv.bossName.toUpperCase()}`, true, () => {
          bossCounter = campLv.orbitalBossIdx || 0;
          startBossStage(bossCounter);
        });
        return;
      }
      const d = STORE.get();
      if (stage > d.stats.maxStageCleared) d.stats.maxStageCleared = stage;
      d.stats.stagesClearedTotal = (d.stats.stagesClearedTotal || 0) + 1;
      earnStarlight(isEliteSector ? 65 : 28); STORE.save(); stage++;
      if (isEliteSector) openDraftModal('ELITE AMBUSH // RELIC DRAFT 1', true, () => openDraftModal('ELITE AMBUSH // BONUS DRAFT 2', true, () => openIntermissionMap()));
      else openDraftModal(`SECTOR ${stage - 1} CLEARED // DRAFT UPGRADE`, false, () => openIntermissionMap());
    } else if (state === 'BONUS_PLAY' && enemies.length === 0) {
      state = 'BONUS_SUMMARY'; stateTimer = 2.5;
      const isPerf = bonusHits >= bonusTotal;
      addScore(isPerf ? 12000 : bonusHits * 180); earnStarlight(isPerf ? 180 : Math.round(bonusHits * 3));
      if (isPerf) { AUDIO.playSfx('victory', 1.0); player.shieldHp = Math.min(6, player.shieldHp + 2); player.bombs = Math.min(4, player.bombs + 1); }
    }
  }

  // =========================================================
  // 12. RENDER ENGINE (INCLUDES MENU GALAGA PATROL + SWARM!)
  // =========================================================
  let lastSmooth = false, shakeOx = 0, shakeOy = 0;
  function drawSpriteFitted(img, x, y, maxW, maxH, angle = 0) {
    const nw = img.naturalWidth || img.width || maxW, nh = img.naturalHeight || img.height || maxH;
    const sc = Math.min(maxW / nw, maxH / nh), w = nw * sc, h = nh * sc;
    const sm = nw > 96; if (sm !== lastSmooth) { ctx.imageSmoothingEnabled = sm; lastSmooth = sm; }
    if (angle === 0) ctx.drawImage(img, (x - w * 0.5) | 0, (y - h * 0.5) | 0, w | 0, h | 0);
    else { const c = Math.cos(angle), s = Math.sin(angle); ctx.setTransform(c, s, -s, c, x + shakeOx, y + shakeOy); ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h); ctx.setTransform(1, 0, 0, 1, shakeOx, shakeOy); }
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

    ctx.fillStyle = player.timeTimer > 0 ? '#09031c' : (curGalaxy ? curGalaxy.bg : '#02030a');
    ctx.fillRect(-16, -16, W + 32, H + 32);

    if (activeTier >= 2 && curGalaxy) {
      const neb = SPR.galaxyNebulae[curGalaxy.id]; if (neb) { ctx.drawImage(neb, 0, nebulaY1 | 0); ctx.drawImage(neb, 0, nebulaY2 | 0); }
      if (activeTier >= 3) {
        ctx.fillStyle = curGalaxy.accent;
        if (curGalaxy.particle === 'grid') {
          ctx.strokeStyle = 'rgba(255,0,204,0.14)'; ctx.lineWidth = 1; const off = (globalTime * 40) % 45; ctx.beginPath();
          for (let x = 0; x <= W; x += 45) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
          for (let y = off; y <= H; y += 45) { ctx.moveTo(0, y); ctx.lineTo(W, y); } ctx.stroke();
        } else { ctx.globalAlpha = 0.22; for (let i = 0; i < atmoDots.length; i++) ctx.fillRect(atmoDots[i].x | 0, atmoDots[i].y | 0, atmoDots[i].r | 0, atmoDots[i].r | 0); ctx.globalAlpha = 1; }
      }
    }

    const sy1 = starSlowY | 0, sy2 = starFastY | 0;
    ctx.drawImage(TEX.starSlow, 0, sy1 - H); ctx.drawImage(TEX.starSlow, 0, sy1);
    if (activeTier >= 1) { ctx.drawImage(TEX.starFast, 0, sy2 - H); ctx.drawImage(TEX.starFast, 0, sy2); }
    if (activeTier >= 2 && (state === 'STAGE_INTRO' || state === 'BOSS_INTRO' || state === 'BONUS_INTRO' || player.overdriveTimer > 0)) {
      ctx.strokeStyle = player.overdriveTimer > 0 ? 'rgba(56,232,255,0.45)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let ws = 0; ws < 14; ws++) {
        const wx = (ws * 41 + 17) % W;
        const wy = ((globalTime * 720 + ws * 97) % (H + 80)) - 40;
        ctx.moveTo(wx, wy); ctx.lineTo(wx, wy + 34);
      }
      ctx.stroke();
    }

    // Animated Retro-Galaga Patrol behind the Dungeon Main Menu!
    if (state === 'MENU' || state === 'DRAFT' || state === 'EVENT' || state === 'CUTSCENE') {
      const mSpr = SPR.getSprite('enemies/void_eye');
      ctx.globalAlpha = 0.32;
      for (let k = 0; k < 7; k++) {
        const mx = 70 + k * 66 + Math.sin(globalTime * 1.4) * 32;
        const my = 75 + Math.cos(globalTime * 2 + k * 0.6) * 14 + (k % 2) * 30;
        drawSpriteFitted(mSpr, mx, my, 26, 22, 0);
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }

    for (let i = 0; i < fireZones.length; i++) { const fz = fireZones[i]; ctx.globalAlpha = Math.min(0.28, (fz.life / fz.maxLife) * 0.40); ctx.fillStyle = fz.isAcid ? '#66ee22' : '#ff4400'; ctx.beginPath(); ctx.arc(fz.x, fz.y, fz.r, 0, 6.283185); ctx.fill(); }
    ctx.globalAlpha = 1;

    ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < powerups.length; i++) { const p = powerups[i], def = CFG.POWER_DROPS[p.type]; queueGlow(TEX[def.glow] || TEX.glowCyan, p.x, p.y, 24, 0.55); ctx.fillStyle = '#071126'; ctx.strokeStyle = def.color; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(p.x, p.y, 13.5, 0, 6.283185); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillText(def.code, p.x, p.y + 1); }
    ctx.textBaseline = 'alphabetic';

    if (chains.length > 0) { ctx.strokeStyle = build && build.synergies.has('volt_chains') ? '#ffe44d' : '#ff9944'; ctx.lineWidth = 2.5; ctx.beginPath(); for (let i = 0; i < chains.length; i++) { ctx.moveTo(chains[i].a.x, chains[i].a.y); ctx.lineTo(chains[i].b.x, chains[i].b.y); } ctx.stroke(); }
    if (boss) BOSSES.drawBoss(ctx, boss, globalTime, SPR, drawSpriteFitted, queueGlow, W, H);

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (e.t < 0 || e.dead) continue;
      const sz = e.isMini ? 20 : (e.isElite ? 38 : 30);
      drawSpriteFitted(SPR.getSprite(e.sprite), e.x, e.y, sz, sz * 0.85, e.angle);
      if (e.isElite) { ctx.strokeStyle = e.affix === 'SHIELDED' ? '#38e8ff' : (e.affix === 'ENRAGED' ? '#ff1a3c' : '#ffe44d'); ctx.lineWidth = 1.8; ctx.strokeRect((e.x - 19) | 0, (e.y - 16) | 0, 38, 32); }
      if (e.markedTimer > 0) { ctx.strokeStyle = '#ff1a3c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, 20, 0, 6.283185); ctx.stroke(); }
      else if (e.acidTimer > 0) { ctx.strokeStyle = '#7dff2b'; ctx.lineWidth = 1.5; ctx.strokeRect((e.x - 13) | 0, (e.y - 11) | 0, 26, 22); }
      else if (e.chillTimer > 0) { ctx.strokeStyle = '#66f0ff'; ctx.lineWidth = 1.5; ctx.strokeRect((e.x - 13) | 0, (e.y - 11) | 0, 26, 22); }
      if (e.burnTimer > 0) { ctx.fillStyle = '#ff6622'; ctx.fillRect((e.x - 3) | 0, (e.y - 16) | 0, 6, 4); }
    }

    const allyImg = SPR.getSprite('enemies/turret_ally'), ghostImg = SPR.getSprite('enemies/ghost_ally');
    for (let i = 0; i < allyTurrets.length; i++) drawSpriteFitted(allyImg, allyTurrets[i].x, allyTurrets[i].y, 24, 24, 0);
    for (let i = 0; i < ghostAllies.length; i++) { const g = ghostAllies[i], s = g.giant ? 28 : 19; ctx.globalAlpha = 0.85; drawSpriteFitted(ghostImg, g.x, g.y, s, s, 0); ctx.globalAlpha = 1; }

    if (DIR.isRunning() && state !== 'MENU') drawCondition();
    // PLAYER SHIP OR SWARM MINI-FLEET RENDER!
    const skin = getCosmetic('skins'), playerImg = x2Active ? SPR.getSprite('ships/x2_fighter') : SPR.getActiveShipSprite(skin, build ? build.veh : null);
    const st = cachedStats;
    if (state !== 'GAME_OVER' && state !== 'PLAYER_DEAD' && st) {
      const blink = !(player.beamT > 0) && player.invuln > 0 && player.fortressTimer <= 0 && Math.floor(globalTime * 16) % 2 === 0;
      if (!blink) {
        if (st.fx.frostAura) { ctx.strokeStyle = 'rgba(102,240,255,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(player.x, player.y, st.fx.frostAura, 0, 6.283185); ctx.stroke(); }
        if (st.fx.burnAura) { ctx.strokeStyle = 'rgba(255,85,0,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(player.x, player.y, st.fx.burnAura, 0, 6.283185); ctx.stroke(); }

        if (build.cls.id === 'swarm') {
          const su = SPR.getSprite('enemies/swarm_unit');
          for (let k = 0; k < swarmUnits.length; k++) {
            const u = swarmUnits[k];
            queueGlow(TEX.glowCyan, u.x, u.y + 8, 12, 0.45);
            drawSpriteFitted(su, u.x, u.y, 20, 17, 0);
          }
        } else {
          const sz = Math.round((x2Active ? 50 : (player.dual ? 35 : 40)) * st.shipScale);
          const origins = (player.dual && !x2Active) ? [player.x - 16, player.x + 16] : [player.x];
          if (player.beamT > 0) {
            const bw = 34 + Math.sin(globalTime * 60) * 6;
            ctx.fillStyle = '#00ffdd'; ctx.globalAlpha = 0.35; ctx.fillRect(player.x - bw, 0, bw * 2, player.y - 14); ctx.globalAlpha = 0.75; ctx.fillRect(player.x - bw * 0.55, 0, bw * 1.1, player.y - 14);
            ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.95; ctx.fillRect(player.x - bw * 0.25, 0, bw * 0.5, player.y - 14); ctx.globalAlpha = 1;
          }
          const trailCos = getCosmetic('trails');
          const tCols = (trailCos && trailCos.colors) ? trailCos.colors : ['#ff7700', '#ffe44d'];
          const tLen = 14 + Math.sin(globalTime * 42) * 5 + (player.overdriveTimer > 0 ? 10 : 0);
          for (const ox of origins) {
            ctx.fillStyle = tCols[0]; ctx.globalAlpha = 0.72;
            ctx.beginPath(); ctx.moveTo(ox - 5, player.y + 13); ctx.lineTo(ox + 5, player.y + 13); ctx.lineTo(ox, player.y + 15 + tLen); ctx.closePath(); ctx.fill();
            ctx.fillStyle = tCols[1] || '#ffffff'; ctx.globalAlpha = 0.92;
            ctx.beginPath(); ctx.moveTo(ox - 2.5, player.y + 13); ctx.lineTo(ox + 2.5, player.y + 13); ctx.lineTo(ox, player.y + 13 + tLen * 0.62); ctx.closePath(); ctx.fill();
            ctx.globalAlpha = 1;
            queueGlow(player.fortressTimer > 0 ? TEX.glowAmber : TEX.glowCyan, ox, player.y + 18, 18, 0.52);
            drawSpriteFitted(playerImg, ox, player.y, sz, sz, 0);
          }
          if (build.cls.id === 'mirrortwin') {
            ctx.globalAlpha = 0.55; drawSpriteFitted(playerImg, W - player.x, player.y, sz, sz, 0);
            if (player.triMirrorTimer > 0) { drawSpriteFitted(playerImg, Math.max(24, player.x - 75), player.y, sz * 0.85, sz * 0.85, 0); drawSpriteFitted(playerImg, Math.min(W - 24, player.x + 75), player.y, sz * 0.85, sz * 0.85, 0); }
            ctx.globalAlpha = 1;
          }
        }

        const ripLv = build.weapons.orbital_saws || 0;
        if (ripLv > 0) {
          const isReaper = build.synergies.has('phantom_reaper'), sawCount = Math.min(6, 2 + Math.floor(ripLv / 2) + (isReaper ? 1 : 0));
          const orbitR = (54 + ripLv * 4) * Math.min(1.3, st.areaMult), sawTex = isReaper ? TEX.wpSawBig : TEX.wpRipSaw;
          for (let k = 0; k < sawCount; k++) { const a = globalTime * (isReaper ? 5.6 : 4.4) + (k / sawCount) * 6.283185; drawTexRot(sawTex, player.x + Math.cos(a) * orbitR, player.y + Math.sin(a) * orbitR * 0.72, globalTime * 14); }
        }
        const totalDrones = Math.min(6, st.permDrones + (player.droneTimer > 0 ? 2 : 0));
        if (totalDrones > 0) { const droneImg = SPR.getSprite('enemies/drone'); for (let k = 0; k < totalDrones; k++) { const a = globalTime * 3.8 + (k / totalDrones) * 6.283185; drawSpriteFitted(droneImg, player.x + Math.cos(a) * 44, player.y + Math.sin(a) * 24, 17, 17, 0); } }
        if (player.shieldHp > 0 || player.fortressTimer > 0 || godMode) {
          const sr = Math.round((player.dual ? 40 : 28) * st.shipScale);
          ctx.strokeStyle = godMode ? '#44ff66' : (player.fortressTimer > 0 ? '#ffe44d' : '#38e8ff');
          ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(player.x, player.y, sr, 0, 6.283185); ctx.stroke();
        }
      }
    }

    const laserCos = getCosmetic('lasers'), prismCol = `hsl(${(globalTime * 260) % 360},95%,62%)`, baseOuter = laserCos.outer === 'PRISM' ? prismCol : laserCos.outer;
    for (let i = 0; i < bCount; i++) {
      const b = bPool[i], k = b.kind;
      if (k === 'laser' || k === 'sing_beam') { const w = k === 'sing_beam' ? 16 : 9; ctx.fillStyle = k === 'sing_beam' ? '#a855ff' : '#ff44ee'; ctx.fillRect((b.x - w / 2) | 0, (b.y - 24) | 0, w, 46); ctx.fillStyle = '#fff'; ctx.fillRect((b.x - w / 4) | 0, (b.y - 24) | 0, w / 2, 44); }
      else if (k === 'vortex') drawTexRot(TEX.wpVortex, b.x, b.y, globalTime * 6);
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

    if (arcs.length > 0) { ctx.lineWidth = 2.0; for (let i = 0; i < arcs.length; i++) { const a = arcs[i]; ctx.strokeStyle = a.color; ctx.beginPath(); ctx.moveTo(a.x1, a.y1); ctx.lineTo((a.x1 + a.x2) * 0.5 + (Math.random() - 0.5) * 14, (a.y1 + a.y2) * 0.5 + (Math.random() - 0.5) * 14); ctx.lineTo(a.x2, a.y2); ctx.stroke(); } }
    for (let i = 0; i < MAX_RINGS; i++) { const r = rings[i]; if (!r.active) continue; ctx.globalAlpha = Math.max(0, r.life / r.maxLife); const d = (r.r * 2) | 0; ctx.drawImage(TEX[r.texKey], (r.x - r.r) | 0, (r.y - r.r) | 0, d, d); }
    ctx.globalAlpha = 1;
    for (let i = 0; i < MAX_PARTICLES; i++) { const p = particles[i]; if (!p.active) continue; ctx.globalAlpha = Math.max(0, p.life / p.maxLife); ctx.fillStyle = p.color; ctx.fillRect((p.x - p.size * 0.5) | 0, (p.y - p.size * 0.5) | 0, p.size | 0, p.size | 0); }
    ctx.globalAlpha = 1;
    flushGlows();

    for (let i = 0; i < ebCount; i++) {
      const b = ebPool[i];
      if (b.spr <= 2 || b.spr === 7) {
        const a = Math.atan2(b.vy, b.vx) + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
        ctx.setTransform(c, s, -s, c, b.x + shakeOx, b.y + shakeOy);
        if (b.spr === 7) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283185); ctx.stroke(); ctx.drawImage(TEX.ebDartRed, -9, -12); }
        else ctx.drawImage(EB_SPRITES[b.spr], -9, -12);
        ctx.setTransform(1, 0, 0, 1, shakeOx, shakeOy);
      } else { const tex = EB_SPRITES[b.spr] || TEX.ebOrbRed; ctx.drawImage(tex, (b.x - tex.width * 0.5) | 0, (b.y - tex.height * 0.5) | 0); }
    }

    ctx.textAlign = 'center';
    for (let i = 0; i < MAX_POPUPS; i++) { const p = popups[i]; if (!p.active) continue; ctx.globalAlpha = Math.min(1, (p.life / p.maxLife) * 2.0); ctx.font = `bold ${p.size}px monospace`; ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y); }
    ctx.globalAlpha = 1;
    if (flashAlpha > 0) { ctx.fillStyle = flashColor; ctx.globalAlpha = flashAlpha; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // MINIMAL HUD
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(String(score).padStart(7, '0'), 14, 19);
    ctx.font = 'bold 9.5px monospace'; ctx.fillStyle = curGalaxy.accent;
    ctx.fillText(`${curGalaxy.name} • THREAT ${threatLv}${curAscObj.lv > 0 ? ' • ASC ' + curAscObj.lv : ''}`, 14, 33);

    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'right'; ctx.fillStyle = '#38e8ff';
    ctx.fillText(mode === 'ENDLESS' ? `SWARM ${Math.floor(runTime)}s` : (boss ? `BOSS #${boss.spec.index}` : `SECTOR ${stage}`), W - 14, 19);
    if (combo >= 2) { ctx.fillStyle = '#ffe44d'; ctx.fillText(`x${getMultiplier()} (${combo})`, W - 14, 33); }

    for (let i = 0; i < Math.min(Math.max(0, player.lives), 8); i++) { ctx.fillStyle = '#44ff66'; ctx.fillRect(14 + i * 14, H - 20, 10, 10); }
    ctx.textAlign = 'left'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#00ffdd';
    if (build && build.cls.id === 'swarm') ctx.fillText(`FLEET:${swarmUnits.length}/12 [${SWARM_FORMS[swarmFormIdx]}]`, 14, H - 25);
    else if (player.shieldHp > 0) ctx.fillText(`SHD:${player.shieldHp}`, 14, H - 25);

    if (build) {
      const ready = player.activeCd <= 0, bw = 152, bx = (W / 2 - bw / 2) | 0, by = H - 23;
      ctx.fillStyle = '#091228'; ctx.fillRect(bx, by, bw, 14);
      const frac = ready ? 1 : Math.max(0, 1 - player.activeCd / player.activeMaxCd);
      ctx.fillStyle = ready ? build.cls.color : '#2e4578'; ctx.fillRect(bx, by, (bw * frac) | 0, 14);
      ctx.strokeStyle = ready ? '#fff' : '#3d5894'; ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, 14);
      ctx.textAlign = 'center'; ctx.font = 'bold 9.5px monospace'; ctx.fillStyle = ready ? '#040915' : '#dceaff';
      ctx.fillText(ready ? `[E] ${x2Active ? 'HYPER-BEAM MAX POWER' : build.cls.activeName.toUpperCase()}` : `[E] ${player.activeCd.toFixed(1)}s`, W / 2, by + 10.5);
    }

    ctx.textAlign = 'right'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#ff5c7c'; ctx.fillText('NOVA [B]', W - 14, H - 25);
    for (let i = 0; i < 4; i++) { const bx = W - 22 - i * 17, by = H - 14; ctx.beginPath(); ctx.arc(bx, by, 5.5, 0, 6.283185); if (i < player.bombs) { ctx.fillStyle = '#ff1a3c'; ctx.fill(); } else { ctx.strokeStyle = '#36415c'; ctx.lineWidth = 1.4; ctx.stroke(); } }

    if (showFps) { ctx.textAlign = 'left'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = fpsAvg >= 55 ? '#44ff66' : '#ffe44d'; ctx.fillText(`${fpsAvg} FPS [${TIER_NAMES[activeTier]}] E:${enemies.length} B:${bCount}/${ebCount}`, 14, H - 40); }

    ctx.textAlign = 'center';
    if (state === 'STAGE_INTRO') { ctx.fillStyle = curGalaxy.accent; ctx.font = 'bold 26px monospace'; ctx.fillText(curGalaxy.name, W / 2, H / 2 - 20); ctx.fillStyle = '#fff'; ctx.font = 'bold 15px monospace'; ctx.fillText(isEliteSector ? '⚠ ELITE AMBUSH ⚠' : `SECTOR ${stage} — ${diffCfg.label}`, W / 2, H / 2 + 12); }
    else if (state === 'BONUS_INTRO') { ctx.fillStyle = '#ff44ee'; ctx.font = 'bold 26px monospace'; ctx.fillText('PRISM BONUS STAGE', W / 2, H / 2 - 16); ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 13px monospace'; ctx.fillText('NO ENEMY FIRE — BLAST ALL 40 PRISMS!', W / 2, H / 2 + 14); }
    else if (state === 'BONUS_SUMMARY') { ctx.fillStyle = 'rgba(4,8,22,0.88)'; ctx.fillRect(60, 230, W - 120, 170); ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 2; ctx.strokeRect(60, 230, W - 120, 170); ctx.fillStyle = '#ffe44d'; ctx.font = 'bold 21px monospace'; ctx.fillText('BONUS COMPLETE', W / 2, 276); ctx.fillStyle = '#fff'; ctx.font = 'bold 17px monospace'; ctx.fillText(`HITS: ${bonusHits} / ${bonusTotal}`, W / 2, 326); }
    else if (state === 'BOSS_INTRO' && boss) {
      if (Math.floor(globalTime * 8) % 2 === 0) { ctx.fillStyle = '#ff1a3c'; ctx.font = 'bold 34px monospace'; ctx.fillText(boss.isWall ? 'FINAL ECLIPSE!' : 'WARNING!', W / 2, H / 2 - 34); }
      ctx.fillStyle = '#ffd447'; ctx.font = 'bold 20px monospace'; ctx.fillText(boss.spec.name, W / 2, H / 2 + 4);
      ctx.fillStyle = '#38e8ff'; ctx.font = 'bold 10.5px monospace'; ctx.fillText(boss.spec.subtitle, W / 2, H / 2 + 30);
      if (boss.adaptMult > 1.05) { ctx.fillStyle = '#ff44ee'; ctx.font = 'bold 12px monospace'; ctx.fillText(`ADAPTIVE HP SCALING: x${boss.adaptMult.toFixed(2)}`, W / 2, H / 2 + 54); }
    }
    if (paused) { ctx.fillStyle = 'rgba(0,0,12,0.76)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#ffe44d'; ctx.font = 'bold 32px monospace'; ctx.fillText('PAUSED', W / 2, H / 2 - 12); ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME • F9: DEBUG • ESC: MENU', W / 2, H / 2 + 22); }
  }

  // DEVELOPER DEBUG API CONNECTED TO UI
  
  const engineAssist = (m) => m.assist;
  function launchRoverExpedition(galId = null, storyM = null) {
    openRun('ROVER', null, engineAssist(ROVER));
    state = 'ROVER'; paused = false;
    activeStoryMission = storyM || null;
    csValEl.textContent = STORE.get().credits.toLocaleString();
    csDeltaEl.textContent = '';
    csWrap.classList.remove('hidden');
    ROVER.start({
      galaxyId: galId || STORE.get().roverGalaxy || 'acid',
      zone: storyM ? storyM.num : 1,
      storyMission: storyM,
      onFinish: (res) => {
        csWrap.classList.add('hidden');
        state = 'GAME_OVER';
        let storyReward = 0;
        if (res.victory && res.storyMission) {
          const first = STORE.completeStoryMission(res.storyMission.id);
          if (first) { storyReward = res.storyMission.reward; STORE.addCredits(storyReward); STORE.save(); }
        }
        UI.showGameOver({ ...res, isRover: true, storyReward, grade: closeRun() });
      }
    });
  }

  function launchLabyrinthRun() {
    ROVER.stop();
    openRun('LABYRINTH', null, engineAssist(LAB)); state = 'LABYRINTH'; paused = false; activeStoryMission = null;
    csValEl.textContent = STORE.get().credits.toLocaleString();
    csDeltaEl.textContent = ''; csWrap.classList.remove('hidden');
    LAB.start({
      floor: 1,
      onDraft: (title, picks, cb) => UI.showLabyrinthDraft(title, picks, cb),
      onFinish: (res) => { csWrap.classList.add('hidden'); state = 'GAME_OVER'; UI.showGameOver({ ...res, grade: closeRun() }); }
    });
  }

  // Shared launcher for the Miner, Driver and Crossing engines, used by free play and the campaign
  function launchArcade(name, engine, o, campaignLevel = null) {
    stopArcades(); openRun(name, campaignLevel, engine.assist); state = name; paused = false; activeStoryMission = null;
    csValEl.textContent = STORE.get().credits.toLocaleString(); csDeltaEl.textContent = ''; csWrap.classList.remove('hidden');
    engine.start({
      ...o, hpMult: DIR.level().hp, bonusShield: (o.bonusShield || 0) + DIR.level().shield,
      onDraft: (title, picks, cb) => UI.showModeDraft(name, title, picks, cb),
      onFinish: (res) => {
        csWrap.classList.add('hidden');
        const grade = closeRun();
        if (campaignLevel && res.victory) { state = 'MENU'; CAMP.handleCampaignVictory(campaignLevel, grade); }
        else { state = 'GAME_OVER'; UI.showGameOver({ ...res, campaignLevel, grade }); }
      }
    });
  }
  const launchSubterra = () => launchArcade('SUBTERRA', SUB, { depth: 1 });
  const launchDrift = () => launchArcade('DRIFT', DRI, { sector: 1 });
  const launchCrossing = () => launchArcade('CROSSING', CRO, { district: 1 });

  function launchStoryChapter(m) {
    if (m.mode === 'ROVER') {
      launchRoverExpedition(m.galaxy, m);
    } else {
      activeStoryMission = m;
      startNewRun();
      selectGalaxyByIdx(Math.max(0, CFG.GALAXIES.findIndex(g => g.id === m.galaxy)));
      if (m.bossIdx !== undefined) {
        bossCounter = m.bossIdx;
        startBossStage(m.bossIdx);
      }
    }
  }

  const debugApi = {
    getTelemetry: () => ({ fps: fpsAvg, mode: activeArcade() ? activeArcade().getHudContext().mode : mode, stage }),
    getState: () => ({ godMode }),
    toggleGodMode: () => { godMode = !godMode; for (const m of ARCADES) m.setGodMode(godMode); },
    killAll: () => { const arc = activeArcade(); if (arc) { arc.killAll(); return; } for (let i = 0; i < enemies.length; i++) enemies[i].dead = true; if (boss && !boss.dying) handleBossDefeated(); },
    triggerDraft: () => { if (!build) startNewRun(); UI.hideOverlay(); openDraftModal('DEBUG // FREE DRAFT', true, () => { state = boss ? 'BOSS_PLAY' : 'PLAYING'; }); },
    openMerchant: () => { if (!build) startNewRun(); UI.hideOverlay(); openMerchant(); },
    grantRandomPowers: (n) => {
      if (!build) startNewRun();
      for (let k = 0; k < n; k++) {
        const p = CFG.POWERUPS[(Math.random() * CFG.POWERUPS.length) | 0];
        ROGUE.applyChoice(build, { kind: p.category === 'WEAPON' ? 'weapon' : 'perk', id: p.id }, player);
      }
      cachedStats = ROGUE.computeStats(build, combo, player, dailyMut);
    },
    jumpGalaxy: (idx) => { if (!build) startNewRun(); UI.hideOverlay(); selectGalaxyByIdx(idx); startCombatStage(false); },
    spawnBoss: (idx) => { stopArcades(); if (!build) startNewRun(); UI.hideOverlay(); bossCounter = idx; startBossStage(idx); },
    spawnLabBoss: (fl) => { if (!LAB.isActive()) launchLabyrinthRun(); LAB.jumpToBossFloor(fl); },
    launchSubterra, launchDrift, launchCrossing,
    spawnCrossBoss: (id, n) => { launchArcade('CROSSING', CRO, { district: n, bossId: id, single: true }); CRO.jumpToBoss(); },
    spawnSubBoss: (id, n) => { launchArcade('SUBTERRA', SUB, { depth: n, bossId: id, single: true }); SUB.jumpToBoss(); },
    spawnDriftBoss: (id, n) => { launchArcade('DRIFT', DRI, { sector: n, bossId: id, single: true, event: id === 'spectre' ? 'convoy' : (id === 'ravager' ? 'bridge' : null) }); DRI.jumpToBoss(); }
  };

  ROVER.bindMouse(canvas);

  CAMP.init({
    showScreen: (s) => UI.showScreen(s),
    hideOverlay: () => UI.hideOverlay(),
    syncCredits: () => UI.syncCredits(),
    orbital: (lv) => {
      stopArcades(); activeStoryMission = null;
      startNewRun(true);
      const gIdx = CFG.GALAXIES.findIndex(g => g.id === lv.galaxy);
      selectGalaxyByIdx(gIdx >= 0 ? gIdx : 0);
      stage = Math.max(1, Math.ceil((lv.beat || 1) / 2));

      // Story-accurate X2 Fighter Prototype from Beat 10 onward!
      if (lv.x2Fighter) {
        x2Active = true; player.dual = true;
        player.shieldHp = Math.min(6, Math.max(player.shieldHp, 2) + 1);
        player.shieldTimer = 30;
        spawnPopup(W / 2, H / 2 - 48, '★ X2 FIGHTER PROTOTYPE ACTIVE! ★', '#ffd447', 15, 2.0, true);
      }

      const beginBattle = () => {
        if (lv.hasVanguardWave) {
          startCombatStage(false);
        } else {
          bossCounter = lv.orbitalBossIdx || 0;
          startBossStage(bossCounter);
        }
      };

      // Chain starting campaign drafts cleanly so later beats feel appropriately powered!
      const nDrafts = lv.startingDrafts || 0;
      const runDraftChain = (left, total) => {
        if (left <= 0) { beginBattle(); return; }
        const idx = total - left + 1;
        openDraftModal(`${lv.x2Fighter ? 'X2 FIGHTER' : 'VANGUARD'} LOADOUT (${idx}/${total})`, lv.beat >= 10, () => runDraftChain(left - 1, total));
      };
      runDraftChain(nDrafts, nDrafts);
    },
    rover: (lv) => {
      stopArcades(); openRun('ROVER', lv, engineAssist(ROVER)); activeStoryMission = null;
      state = 'ROVER'; paused = false;
      csValEl.textContent = STORE.get().credits.toLocaleString(); csDeltaEl.textContent = ''; csWrap.classList.remove('hidden');
      ROVER.start({
        galaxyId: lv.galaxy || 'acid',
        zone: lv.roverZone || 1,
        bossNameOverride: lv.bossTitleOverride || lv.bossName,
        startWepOverride: lv.roverWepStart || null,
        startWepLv: Math.min(4, 1 + Math.floor((lv.roverZone || 1) / 2)),
        bossKind: lv.roverBoss || null,
        hpMult: DIR.level().hp,
        bonusShield: (CAMP.hasEffort('telemetry') ? 1 : 0) + DIR.level().shield,
        radarIntel: CAMP.hasEffort('telemetry'),
        onFinish: (res) => {
          csWrap.classList.add('hidden');
          const grade = closeRun();
          if (res.victory) { state = 'MENU'; CAMP.handleCampaignVictory(lv, grade); }
          else { state = 'GAME_OVER'; UI.showGameOver({ ...res, isRover: true, campaignLevel: lv, grade }); }
        }
      });
    },
    subterra: (lv) => launchArcade('SUBTERRA', SUB, {
      single: true, depth: Math.max(1, Math.ceil(lv.beat / 3)), bossId: lv.subterraBoss, biome: lv.subterraBiome, gemQuota: lv.gemQuota,
      startDraft: lv.startDraft, bonusShield: CAMP.hasEffort('barricade') ? 1 : 0
    }, lv),
    drift: (lv) => launchArcade('DRIFT', DRI, {
      single: true, sector: Math.max(1, Math.ceil(lv.beat / 3)), bossId: lv.driftBoss, theme: lv.driftTheme, distance: lv.driftDistance, event: lv.driftEvent,
      startDraft: lv.startDraft, bonusShield: CAMP.hasEffort('barricade') ? 1 : 0, bonusNitro: CAMP.hasEffort('bedrock') ? 35 : 0
    }, lv),
    labyrinth: (lv) => {
      stopArcades(); openRun('LABYRINTH', lv, engineAssist(LAB)); activeStoryMission = null;
      state = 'LABYRINTH'; paused = false;
      csValEl.textContent = STORE.get().credits.toLocaleString(); csDeltaEl.textContent = ''; csWrap.classList.remove('hidden');
      LAB.start({
        floor: lv.labFloor || 1, hpMult: DIR.level().hp, bonusShield: DIR.level().shield,
        singleFloorClear: true,
        bossNameOverride: lv.bossTitleOverride || lv.bossName,
        forceStartDraft: !!lv.labStartDraft,
        onDraft: (title, picks, cb) => UI.showLabyrinthDraft(title, picks, cb),
        onFinish: (res) => {
          csWrap.classList.add('hidden');
          const grade = closeRun();
          if (res.victory) { state = 'MENU'; CAMP.handleCampaignVictory(lv, grade); }
          else { state = 'GAME_OVER'; UI.showGameOver({ ...res, campaignLevel: lv, grade }); }
        }
      });
    }
  });

  UI.init({
    orbital: () => { CAMP.clearActiveLevel(); stopArcades(); activeStoryMission = null; startNewRun(); },
    rover: () => { CAMP.clearActiveLevel(); stopArcades(); launchRoverExpedition(); },
    labyrinth: () => { CAMP.clearActiveLevel(); stopArcades(); launchLabyrinthRun(); },
    subterra: () => { CAMP.clearActiveLevel(); launchSubterra(); },
    drift: () => { CAMP.clearActiveLevel(); launchDrift(); },
    crossing: () => { CAMP.clearActiveLevel(); launchCrossing(); },
    story: (m) => { CAMP.clearActiveLevel(); stopArcades(); launchStoryChapter(m); },
    daily: () => { const dy = DIR.daily(); CAMP.clearActiveLevel(); pendingCond = dy.cond.id; UI.launchMode(dy.mode); },
    settings: () => applySettings()
  }, debugApi);

  const inputHooks = {
    press: (k) => pressKey(k), release: (k) => releaseKey(k),
    context: () => {
      if (CS.isActive()) return 'CUTSCENE';
      if (UI.isMenuOpen() || UI.isDebugOpen()) return 'MENU';
      const arc = activeArcade(); return arc ? arc.getHudContext().mode : (['MENU', 'BOOT', 'GAME_OVER'].includes(state) ? 'MENU' : 'ORBITAL');
    },
    isPaused: () => { const arc = activeArcade(); return arc ? arc.isPaused() : paused; },
    stickAim: (a) => { if (ROVER.isActive()) ROVER.setStickAim(a); },
    aimPoint: (x, y) => ROVER.aimPoint(x, y), autoAim: () => ROVER.autoAim(), shipX: () => Math.round(player.x), drag: (dx) => { touchDX = Math.max(-260, Math.min(260, touchDX + dx)); },
    cooldowns: () => { const arc = activeArcade(); return arc ? arc.cooldowns() : { e: player.activeCd, b: String(player.bombs) }; }
  };
  PAD.init(inputHooks); TOUCH.init(inputHooks, ctx);

  // Echoes of the Past: the enemy's nostalgic static tints campaign missions until the Miner breaks the Memory Core.
  // Slow, low-contrast drift only (no flicker), and off entirely when Screen Shake is OFF.
  function drawNostalgicStatic() {
    if (!CAMP.getActiveLevel() || CAMP.hasEffort('clear_static') || shakeMult <= 0 || CS.isActive() || UI.isMenuOpen()) return;
    const s = performance.now() / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,68,238,0.045)' : 'rgba(0,255,221,0.04)'; ctx.fillRect(0, ((s * (14 + i * 5) + i * 160) % (H + 60)) - 60, W, 26 + i * 6); }
  }

  // Watches real frame rate in every mode and steps quality (and render scale) down before play suffers
  let touchDX = 0, mineTravel = 0, mineX = null;
  function governor(dt) {
    fpsFrames++; fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      fpsAvg = Math.round(fpsFrames / fpsAccum); fpsFrames = 0; fpsAccum = 0;
      if ((STORE.get().settings.gfxMode || 0) === 0 && !paused && (activeArcade() || inOrbit())) {
        if (fpsAvg < 54) { if (++lowFpsStreak >= 2 && activeTier > 0) { activeTier--; lowFpsStreak = 0; screen2x.setScale(activeTier >= 2 ? 2 : 1); crtEl.classList.toggle('off', STORE.get().settings.crtOn === false || activeTier === 0); } }
        else lowFpsStreak = Math.max(0, lowFpsStreak - 1);
      }
    }
  }

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop); // queued first: one bad frame must never freeze the whole game
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    governor(dt); PAD.poll(dt); TOUCH.poll(dt);
    const ts = FX.update(dt), gdt = dt * ts, arc = activeArcade();
    if (arc) {
      if (ts > 0) { arc.update(gdt, keys, wasJustPressed); if (!arc.isPaused() && arc.isActive()) DIR.update(gdt, arc.isLow()); }
      arc.draw(ctx);
      UI.tickPreview(dt);
    } else {
      if (ts > 0 || !inOrbit()) update(ts > 0 ? gdt : 0);
      if (inOrbit() && !paused) DIR.update(gdt, player.lives <= 1 && player.maxLives > 1);
      draw();
    }
    if (DIR.isRunning() && !UI.isMenuOpen() && !CS.isActive() && (arc ? arc.isActive() && !arc.isPaused() : inOrbit() && !paused)) DIR.drawHud(ctx);
    drawNostalgicStatic();
    FX.draw();
    if (ts > 0) justPressed.clear(); // presses made during hit-stop still count
  }
  requestAnimationFrame(loop);
})();
