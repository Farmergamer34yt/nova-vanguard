// =====================================================================
// ARCADE DRIFT — THE DRIVER'S SYNTHWAVE HIGHWAY MODE (Arcade 05)
// Pseudo-3D road, chain-drift nitro, EMP, roof rockets, mirage barriers,
// convoy defence, tunnel-collapse escape, 7 pursuit bosses.
// =====================================================================
window.NV_DRIFT = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const DIR   = window.NV_DIRECTOR;
  const FX    = window.NV_FX;

  const W = 540, H = 720, TAU = Math.PI * 2;
  const SEG = 200, ROAD = 1250, CAM_H = 1000, HORIZON = 0.46, DRAW = 110;
  const PZ = 1260;              // distance from camera to the player's car
  const MAX = 11500;            // base top speed (units / s)
  const LANES = [-0.64, 0, 0.64];
  const CAR_Y = 612;

  const THEMES = {
    cyber: { name: 'NEON EXPRESSWAY',  sky: ['#0a0322', '#3a0d5c', '#ff2d8a'], sun: ['#ffd447', '#ff2d8a'], road: ['#1a1636', '#16122e'], grass: ['#12082e', '#0e0626'], rumble: ['#ff2dbe', '#00ffdd'], line: '#00ffdd', prop: '#ff44ee' },
    void:  { name: 'VOID CAUSEWAY',    sky: ['#04020e', '#1b0d42', '#6a33c4'], sun: ['#c8a0ff', '#5a22b8'], road: ['#171330', '#120f28'], grass: ['#0b0620', '#080418'], rumble: ['#a855ff', '#ffffff'], line: '#c8a0ff', prop: '#a855ff' },
    forge: { name: 'FOUNDRY TUNNELS',  sky: ['#120405', '#4a1408', '#ff6a1a'], sun: ['#ffe08a', '#ff4a10'], road: ['#241a1c', '#1e1517'], grass: ['#24090a', '#1b0607'], rumble: ['#ff7a1a', '#ffd447'], line: '#ffb347', prop: '#ff7a1a' },
    cryo:  { name: 'GLACIER SKYWAY',   sky: ['#03101f', '#0f3c60', '#8fe8ff'], sun: ['#ffffff', '#66d0ff'], road: ['#16263c', '#122033'], grass: ['#0c2338', '#0a1d2f'], rumble: ['#66f0ff', '#ffffff'], line: '#c8f6ff', prop: '#66f0ff' },
    acid:  { name: 'BOGLINE HIGHWAY',  sky: ['#030d06', '#12401c', '#a8ff4a'], sun: ['#f0ff9a', '#5ac41f'], road: ['#18231a', '#141d16'], grass: ['#0a2210', '#081b0c'], rumble: ['#7dff2b', '#ffd447'], line: '#c8ff8a', prop: '#7dff2b' }
  };
  const FREE_ORDER = ['cyber', 'forge', 'void', 'cryo', 'acid', 'void', 'forge'];

  let active = false, paused = false, godMode = false;
  let opts = {}, theme = THEMES.cyber, spec = null, base = {}, run = {}, car = null;
  let segs = [], trackLen = 0, t = 0, shake = 0, glitch = 0, sector = 1, phase = 'race', phaseT = 0;
  let score = 0, credits = 0, wrecks = 0, bossesSlain = 0, regenCnt = 0, bestChain = 0;
  let slowT = 0, rushT = 0;
  let objs = [], shots = [], zones = [], parts = [], pops = [], boss = null;
  let raceLen = 1, spawnT = 0, event = null, timer = 0, convoy = 0, collapse = 0, cacheGiven = false, countdown = 0;

  const p = { pos: 0, x: 0, vx: 0, spd: 0, hp: 5, maxHp: 5, shields: 0, inv: 0, nitro: 30, boosting: false, drift: 0, driftDir: 0, tilt: 0, chain: 0, chainT: 0, perfect: 0, emp: 0, rockets: 3, maxR: 3, rT: 0, steerT: 0, air: 0, airMax: 1 };

  const fx = (k) => (base[k] || 0) + (run[k] || 0) + ((car && car.fx && car.fx[k]) || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const pick = (a) => a[(Math.random() * a.length) | 0];

  function pop(text, col = '#ffd447', y = 420, x = W / 2) { if (pops.length > 7) pops.shift(); pops.push({ x, y, text, col, life: 1.2 }); }
  function burst(x, y, cols, n = 12, sp = 220) {
    for (let i = 0; i < n; i++) { if (parts.length > 170) parts.shift(); const a = Math.random() * TAU, s = sp * (0.3 + Math.random() * 0.7); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, col: pick(cols), life: rnd(0.2, 0.55), sz: rnd(2, 6) }); }
  }
  function earn(v) {
    const amt = Math.max(1, Math.round(v * (1 + fx('drLoot') + (base.credit || 0) + (DIR.has('night') ? 1 : 0))));
    credits += amt; STORE.addCredits(amt);
    const el = document.getElementById('cs-val'); if (el) el.textContent = STORE.get().credits.toLocaleString();
    return amt;
  }
  function gainNitro(v) { p.nitro = Math.min(100, p.nitro + v * car.nitro * (1 + fx('drNitro'))); }

  // ---------------- TRACK ----------------
  function buildTrack() {
    segs = []; let y = 0;
    const ease = (a, b, k) => a + (b - a) * (0.5 - Math.cos(k * Math.PI) / 2);
    const add = (n, curve, hill) => {
      const y0 = y, y1 = y + hill;
      for (let i = 0; i < n * 3; i++) {
        const k = i / (n * 3), c = k < 0.33 ? ease(0, curve, k / 0.33) : (k > 0.67 ? ease(curve, 0, (k - 0.67) / 0.33) : curve);
        y = ease(y0, y1, k); segs.push({ y, curve: c });
      }
      y = y1;
    };
    add(22, 0, 0);
    for (let i = 0; i < 24; i++) {
      const s = Math.random() < 0.5 ? -1 : 1, hard = 2 + Math.min(3, sector * 0.4);
      add(14 + (Math.random() * 16 | 0), Math.random() < 0.22 ? 0 : s * rnd(1.4, hard + 1.4), Math.random() < 0.5 ? 0 : clamp(rnd(-1500, 1500), -y - 1800, 1800 - y));
    }
    add(26, 0, -y);
    trackLen = segs.length * SEG;
  }
  const segAt = (z) => segs[((Math.floor(z / SEG) % segs.length) + segs.length) % segs.length];
  function yAt(z) { const a = segAt(z), b = segAt(z + SEG), k = ((z % SEG) + SEG) % SEG / SEG; return a.y + (b.y - a.y) * k; }

  // ---------------- START / FINISH ----------------
  function start(o) {
    opts = o || {}; active = true; paused = false; t = 0; shake = 0; glitch = 0;
    sector = opts.sector || 1;
    base = STORE.getSkillTreeBonuses('drift'); run = {};
    const list = (CFG.DRIFT && CFG.DRIFT.cars) || [];
    car = list.find(c => c.id === STORE.get().equippedCar) || list[0] || { hp: 5, speed: 1, grip: 1, nitro: 1, sprite: 'drift/car_comet', fx: {} };
    p.maxHp = car.hp + fx('drHp') + (base.maxHp || 0); p.hp = p.maxHp;
    p.shields = fx('drShield') + (base.addShield || 0) + (opts.bonusShield || 0);
    p.maxR = 3 + fx('drRocket'); p.rockets = p.maxR;
    p.nitro = Math.min(100, 30 + fx('drNitroStart') + (opts.bonusNitro || 0));
    score = 0; credits = 0; wrecks = 0; bossesSlain = 0; regenCnt = 0; bestChain = 0;
    setupSector();
    AUDIO.playSfx('nitro', 0.8);
    if ((opts.startDraft || (!opts.single && fx('drStartDraft') > 0)) && opts.onDraft) draft('GARAGE PREP // CHOOSE A DRIFT POWER');
  }
  function setupSector() {
    const bosses = (CFG.DRIFT && CFG.DRIFT.bosses) || [];
    event = opts.event || null;
    spec = event === 'collapse' ? null : (opts.bossId ? bosses.find(b => b.id === opts.bossId) : bosses[(sector - 1) % Math.max(1, bosses.length)]);
    if (!opts.single && spec) event = spec.id === 'spectre' ? 'convoy' : (spec.id === 'ravager' ? 'bridge' : null);
    theme = THEMES[opts.theme] || THEMES[FREE_ORDER[(sector - 1) % FREE_ORDER.length]];
    buildTrack();
    objs = []; shots = []; zones = []; parts = []; pops = []; boss = null; phase = 'race'; phaseT = 0; countdown = 1.4;
    raceLen = 300000 * (opts.distance || (0.8 + Math.min(0.5, sector * 0.06)));
    spawnT = 1; timer = event === 'rescue' ? 52 : 0; convoy = event === 'convoy' ? 6 : 0; collapse = 100; cacheGiven = false;
    Object.assign(p, { pos: 0, x: 0, vx: 0, spd: MAX * 0.45, inv: 1.5, drift: 0, driftDir: 0, tilt: 0, chain: 0, chainT: 0, perfect: 0, emp: 0, rT: 0, boosting: false, air: 0 }); slowT = 0; rushT = 0;
    AUDIO.playBgm('bgm_drift_highway', 1.1);
  }
  function stop() { active = false; }
  function finish(victory) {
    if (!active) return; active = false;
    const d = STORE.get(); if (score > d.highScore) d.highScore = score;
    if (victory && opts.single) d.stats.driftClears = (d.stats.driftClears || 0) + 1;
    const xp = Math.round(score / 24 + wrecks * 12 + bossesSlain * 280 + (victory ? 200 : 0)), rankResult = STORE.addXp(xp); STORE.save();
    if (opts.onFinish) opts.onFinish({ victory, isDrift: true, score, creditsEarned: credits, xpEarned: xp, sector, wrecks, bossesSlain, bestChain, rankResult });
  }
  function draft(title) {
    if (!opts.onDraft) return;
    paused = true; AUDIO.playSfx('draft', 0.85);
    const pool = [...((CFG.DRIFT && CFG.DRIFT.powerups) || [])], picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
    opts.onDraft(title, picks, (ch) => {
      if (ch && ch.fx) for (const [k, v] of Object.entries(ch.fx)) {
        if (k === 'addShieldNow') p.shields = Math.min(8, p.shields + v);
        else if (k === 'addHeal') p.hp = Math.min(p.maxHp, p.hp + v);
        else { run[k] = (run[k] || 0) + v; if (k === 'drHp') { p.maxHp += v; p.hp += v; } if (k === 'drRocket') { p.maxR += v; p.rockets += v; } }
      }
      if (ch) { AUDIO.playSfx('buy', 0.9); pop(`${ch.icon} ${ch.name}!`, ch.color); }
      p.inv = Math.max(p.inv, 1.2); paused = false;
    });
  }

  // ---------------- DAMAGE ----------------
  function crash(n = 1, why) {
    if (godMode || p.inv > 0 || phase === 'win') return;
    p.spd *= Math.min(0.92, 0.5 + fx('drTough')); p.drift = 0; p.chain = 0; p.perfect = 0;
    if (event === 'collapse') collapse -= 7;
    if (p.shields > 0) { p.shields--; p.inv = 1.2; AUDIO.playSfx('shield', 0.9); pop('SHIELD!', '#38e8ff', 540); return; }
    DIR.hit(); p.hp -= n; p.inv = 1.6; shake = 0.45; AUDIO.playSfx('car_crash', 0.9); burst(sx(), CAR_Y, ['#ff3355', '#ffd447', '#fff'], 24, 320);
    if (why) pop(why, '#ff3355', 540);
    if (p.hp <= 0) finish(false);
  }
  const sx = () => W / 2 + p.x * 225;
  function wreck(o, how) {
    o.dead = true; DIR.style(34); FX.hitStop(0.035); wrecks++; if (o.patrol) gainNitro(22); if (DIR.has('rushhour')) earn(9); regenCnt++; const d = STORE.get(); d.stats.carsWrecked = (d.stats.carsWrecked || 0) + 1;
    score += 500 * Math.max(1, p.chain); earn(9); AUDIO.playSfx('car_crash', 0.7); shake = Math.max(shake, 0.18);
    const q = project(o.z, o.x); burst(q ? q.x : sx(), q ? q.y - 20 : CAR_Y - 40, ['#ffd447', '#ff7a1a', '#fff'], 18, 300);
    pop(how || 'WRECKED! +500', '#ffd447', 470);
    const heal = fx('drRegen'); if (heal > 0 && regenCnt >= heal) { regenCnt = 0; if (p.hp < p.maxHp) { p.hp++; pop('+1 HP', '#44ff66', 520); } }
  }
  function shielded(b) { return (b.id === 'juggernaut' && b.open <= 0); }
  function hurtBoss(dmg, src) {
    const b = boss; if (!b || b.dead || b.intro > 0) return false;
    if (shielded(b)) { pop('TEMPORAL SHIELD — CHAIN PERFECT DRIFTS!', '#66a0ff', 330); AUDIO.playSfx('shield', 0.6); return false; }
    let m = 1 + fx('drBossDmg') + (base.bossDmg || 0) + (base.dmg || 0);
    if (b.id === 'ravager' && b.wheels > 0) {
      if (src === 'rocket') { b.wheels--; pop(b.wheels > 0 ? `WHEEL DESTROYED! ${b.wheels} LEFT` : 'CHASSIS EXPOSED — RAM IT!', '#44ff66', 330); AUDIO.playSfx('boss_crack', 0.8); }
      else { m *= 0.35; pop('ARMORED — ROCKET THE WHEELS [B]', '#8fa4ce', 330); }
    }
    DIR.style(Math.min(38, dmg * m * 2.6)); b.hp -= dmg * m; b.flash = 0.12; AUDIO.playSfx('boss_hit', 0.7);
    if (b.hp <= 0) bossDown();
    return true;
  }
  function bossDown() {
    const b = boss; if (b.dead) return; b.dead = true; DIR.style(160); { const q = project(p.pos + PZ + b.dz, b.x); FX.bossDown(q ? q.x : W / 2, q ? q.y - 30 : 360, spec.color); } bossesSlain++; phase = 'win'; phaseT = 2.4; shots = []; zones = []; objs = objs.filter(o => o.kind !== 'solid' && o.kind !== 'gap');
    score += 9000 + sector * 2500; earn(spec.bounty); shake = 0.9;
    const d = STORE.get(); d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1; if (!opts.single) d.stats.driftClears = (d.stats.driftClears || 0) + 1; STORE.save();
    AUDIO.playSfx('boss_boom', 1); const q = project(p.pos + PZ + b.dz, b.x); burst(q ? q.x : W / 2, q ? q.y - 40 : 380, [spec.color, '#ffd447', '#fff'], 60, 420);
    pop(`★ ${spec.name} WRECKED! ★`, '#44ff66', 300);
  }

  // ---------------- SPAWNING ----------------
  function add(kind, z, x, o) { const ob = Object.assign({ kind, z, x, w: 0.2, spd: 0 }, o); objs.push(ob); return ob; }
  function barrierRow(z) {
    // Never a true wall: at least one lane is always open or a mirage
    const real = Math.random() < 0.55 ? 1 : 2, order = [0, 1, 2].sort(() => Math.random() - 0.5);
    order.forEach((l, i) => { if (i < real) add('solid', z, LANES[l], { w: 0.28, spr: 'barrier' }); else if (Math.random() < 0.75) add('mirage', z, LANES[l], { w: 0.28 }); });
  }
  function spawnRace() {
    const z = p.pos + DRAW * SEG * 0.96, r = Math.random();
    if (event === 'collapse') {
      if (r < 0.62) { const l = (Math.random() * 3) | 0; add('solid', z, LANES[l], { w: 0.26, spr: 'pillar', drop: 1 }); if (Math.random() < 0.3) add('solid', z + 500, LANES[(l + 1) % 3], { w: 0.26, spr: 'pillar', drop: 1 }); }
      else if (r < 0.8) add('nitro', z, pick(LANES), { w: 0.16 }); else add('star', z, pick(LANES), { w: 0.16 });
      return;
    }
    if (Math.random() < (DIR.has('skyway') ? 0.24 : 0.05)) { add('ramp', z, pick(LANES), { w: 0.27 }); return; }
    if (DIR.has('patrol') && Math.random() < 0.2) { add('traffic', z, pick(LANES), { w: 0.18, spd: MAX * 0.58, spr: 'drift/patrol', patrol: 1 }); return; }
    if (r < 0.50) add('traffic', z, pick(LANES) + rnd(-0.08, 0.08), { w: 0.18, spd: MAX * rnd(0.34, 0.5), spr: Math.random() < 0.7 ? 'drift/traffic_a' : 'drift/traffic_b' });
    else if (r < 0.66) barrierRow(z);
    else if (r < 0.74 && event === 'bridge') gapRow(z);
    else if (r < 0.90) { const l = pick(LANES); for (let i = 0; i < 4; i++) add('star', z + i * 450, l, { w: 0.16 }); }
    else if (r < 0.96) add('nitro', z, pick(LANES), { w: 0.16 });
    else add(p.hp < p.maxHp && Math.random() < 0.6 ? 'repair' : 'ammo', z, pick(LANES), { w: 0.16 });
  }
  function gapRow(z) { const safe = (Math.random() * 3) | 0; for (let l = 0; l < 3; l++) if (l !== safe) add('gap', z, LANES[l], { w: 0.30, len: 700 }); }

  function startBoss() {
    phase = 'boss'; objs = objs.filter(o => o.z < p.pos + 9000);
    const hp = Math.round(spec.hp * (1 + (sector - 1) * 0.12) * (opts.hpMult || 1) * (1 + (STORE.get().ascension || 0) * 0.12));
    boss = { id: spec.id, dz: 9000, home: 3300, x: 0, tx: 0, hp, maxHp: hp, intro: 2.1, cd: 2.4, mv: 1.4, stun: 0, flash: 0, open: 0, wheels: spec.id === 'ravager' ? 4 : 0, ph: 1, bump: 0, slots: [0, 1, 2], sh: 5, t: 0, dead: false };
    if (event === 'rescue') { event = null; pop('PILOT EXTRACTED — SHAKE THE HYDRA!', '#44ff66', 300); }
    FX.bossCard({ name: spec.name, sub: spec.challenge, color: spec.color, sprite: spec.sprite }); p.inv = Math.max(p.inv, 2);
    AUDIO.playSfx('boss_warn', 1.0); AUDIO.playBgm('bgm_drift_boss', 1.0);
  }

  // ---------------- ACTIONS ----------------
  function emp() {
    if (p.emp > 0) return;
    p.emp = Math.max(3, 9 * (1 - Math.min(0.65, fx('drEmpCdr') + (base.skillCdr || 0))));
    AUDIO.playSfx('emp', 0.9); shake = Math.max(shake, 0.2); zones.push({ kind: 'empfx', t: 0.5 });
    shots = []; zones = zones.filter(z => z.kind === 'empfx' || z.kind === 'fire');
    for (const o of objs) if ((o.kind === 'traffic' || o.kind === 'phantom') && o.z - p.pos - PZ < 5200) wreck(o, 'EMP WRECK! +500');
    for (const o of objs) if (o.kind === 'solid' && o.z - p.pos - PZ < 3600) { o.dead = true; score += 100; }
    if (boss && !boss.dead && boss.dz < 6500 && boss.intro <= 0) { boss.stun = 2.2 + fx('drEmpStun'); if (!shielded(boss)) hurtBoss(4, 'emp'); pop('BOSS STUNNED!', '#00ffdd', 330); }
  }
  function rocket() {
    if (p.rockets <= 0) { AUDIO.playSfx('coin', 0.3); return; }
    p.rockets--; AUDIO.playSfx('missile', 0.7); shots.push({ kind: 'rocket', dz: 200, x: p.x, life: 1.6 });
  }
  function endDrift() {
    const c = p.drift; p.drift = 0; p.driftDir = 0; if (c < 0.6) return;
    const tier = c >= 1.9 ? 3 : (c >= 1.2 ? 2 : 1);
    DIR.style([0, 14, 30, 62][tier]); if (tier === 3) FX.shock(sx(), CAR_Y, '#ff44ee', 150, 0.4);
    p.chain++; p.chainT = 4; bestChain = Math.max(bestChain, p.chain);
    gainNitro([0, 12, 24, 40][tier]); score += [0, 200, 500, 1200][tier] * p.chain;
    AUDIO.playSfx(tier === 3 ? 'synergy' : 'coin', 0.7);
    pop(tier === 3 ? `PERFECT DRIFT! x${p.chain}` : (tier === 2 ? `GREAT DRIFT x${p.chain}` : `DRIFT x${p.chain}`), ['', '#9deaff', '#ffd447', '#ff44ee'][tier], 500);
    if (tier === 3) {
      if (fx('drPerfectRocket')) p.rockets = Math.min(p.maxR, p.rockets + 1);
      if (boss && boss.id === 'juggernaut' && !boss.dead && boss.open <= 0) {
        p.perfect++; if (p.perfect >= 3) { p.perfect = 0; boss.open = 9; pop('TEMPORAL SHIELD SHATTERED!', '#44ff66', 330); AUDIO.playSfx('boss_crack', 1); } else pop(`SHIELD CRACKING ${p.perfect}/3`, '#66a0ff', 330);
      }
    }
  }

  // ---------------- UPDATE ----------------
  function update(dt, keys, just) {
    if (!active || paused) return;
    t += dt; if (shake > 0) shake = Math.max(0, shake - dt); if (glitch > 0) glitch = Math.max(0, glitch - dt);
    if (countdown > 0) countdown -= dt;
    if (p.inv > 0) p.inv -= dt; if (p.emp > 0) p.emp = Math.max(0, p.emp - dt);
    if (p.chainT > 0 && p.drift <= 0 && (p.chainT -= dt) <= 0) p.chain = 0;
    if (p.rockets < p.maxR && (p.rT += dt) >= 5.5 - Math.min(3, fx('drRocket') * 0.5)) { p.rT = 0; p.rockets++; }

    const L = keys['a'] || keys['arrowleft'], R = keys['d'] || keys['arrowright'], brake = keys['s'] || keys['arrowdown'];
    const steer = phase === 'win' ? clamp(-p.x * 3, -1, 1) : (R ? 1 : 0) - (L ? 1 : 0);
    const hold = keys[' '] || keys['j'], top = MAX * car.speed * (1 + fx('drSpd'));

    // Nitro
    const was = p.boosting;
    p.boosting = !!(keys['shift'] || keys['w'] || keys['arrowup']) && p.nitro > 0 && phase !== 'win' && !(!was && p.nitro < 8);
    if (p.boosting) { if (!was) { AUDIO.playSfx('nitro', 0.8); } p.nitro = Math.max(0, p.nitro - dt * 30 * (1 - Math.min(0.6, fx('drNitroEff')))); }
    else gainNitro(dt * 2.2);
    const off = Math.abs(p.x) > 1.02;
    let tgt = top * (p.boosting ? 1.38 + fx('drNitroPow') : 1); if (off) tgt *= fx('drOffroad') ? 0.8 : 0.5; if (brake) tgt *= 0.45;
    p.spd += (tgt - p.spd) * Math.min(1, dt * (tgt > p.spd ? 0.95 * (1 + fx('drAcc')) * (p.boosting ? 2.2 : 1) : (off || brake ? 2.6 : 1.1)));
    p.pos += p.spd * dt; score += Math.round(p.spd * dt / 90);

    // Steering + drift
    const sr = p.spd / MAX, seg = segAt(p.pos + PZ), grip = car.grip * (1 + fx('drGrip')) * (DIR.has('rain') ? 0.86 : 1);
    if (slowT > 0) slowT -= dt; if (rushT > 0) { rushT -= dt; p.inv = Math.max(p.inv, 0.1); p.nitro = Math.max(p.nitro, 40); }
    if (p.air > 0) { p.air -= dt; if (p.air <= 0) { shake = Math.max(shake, 0.2); AUDIO.playSfx('bunker_break', 0.5); burst(sx(), CAR_Y + 20, ['#ffd447', '#fff', '#9deaff'], 16, 240); FX.shock(sx(), CAR_Y + 14, '#9deaff', 110, 0.35); } }
    if (steer) p.steerT = 0.28; else p.steerT -= dt;
    if (hold && p.steerT > 0 && sr > 0.45 && !off && p.air <= 0) {
      if (p.drift <= 0) { AUDIO.playSfx('tire_screech', 0.5); p.driftDir = steer || 1; }
      const before = p.drift; p.drift += dt * (1 + fx('drDrift') + (DIR.has('rain') ? 0.4 : 0));
      if (before < 1.9 && p.drift >= 1.9) { AUDIO.playSfx('powerup', 0.6); pop('RELEASE!', '#ff44ee', 540); }
      if (steer) p.driftDir = steer;
      if (Math.random() < dt * 34) burst(sx() - p.driftDir * 28, CAR_Y + 18, p.drift >= 1.9 ? ['#ff44ee', '#fff'] : (p.drift >= 1.2 ? ['#ffd447'] : ['#9deaff', '#8896b8']), 2, 110);
    } else if (p.drift > 0) endDrift();
    const want = steer * 1.95 * grip * (0.55 + 0.45 * Math.min(1, sr)) * (p.drift > 0 ? 1.18 : 1);
    p.vx += (want - p.vx) * Math.min(1, dt * (p.drift > 0 ? 5 : 9)); p.x += p.vx * dt;
    p.x -= seg.curve * 0.062 * sr * sr * dt * (p.drift > 0 ? 1.0 : 3.2) / grip;
    p.x = clamp(p.x, -1.35, 1.35);
    p.tilt += ((p.drift > 0 ? p.driftDir * 0.36 : steer * 0.09) - p.tilt) * Math.min(1, dt * 9);

    if (just('e') || just('q')) emp();
    if (just('b') || just('k')) rocket();

    if (phase === 'race') {
      const pr = p.pos / raceLen;
      if (countdown <= 0 && (spawnT -= dt) <= 0) { spawnT = Math.max(0.34, (event === 'collapse' ? 0.84 : 0.72) - sector * 0.03) * (DIR.has('rushhour') ? 0.56 : 1) * rnd(0.8, 1.25); spawnRace(); }
      if (event === 'rescue' && (timer -= dt) <= 0) { pop('OUT OF TIME!', '#ff3355', 300); finish(false); return; }
      if (event === 'collapse') { collapse = clamp(collapse + (p.spd / MAX - 0.88) * 11 * dt, -1, 100); if (collapse <= 0) { if (godMode) collapse = 30; else { p.hp = 0; AUDIO.playSfx('rock_fall', 1); finish(false); return; } } if (Math.random() < dt * 1.2) shake = Math.max(shake, 0.15); }
      if (!cacheGiven && pr > 0.5 && event !== 'collapse') { cacheGiven = true; add('cache', p.pos + DRAW * SEG * 0.9, pick(LANES), { w: 0.18 }); }
      if (pr >= 1) { if (spec) startBoss(); else { phase = 'win'; phaseT = 2; objs = []; pop('★ DAYLIGHT! YOU MADE IT OUT! ★', '#44ff66', 300); AUDIO.playSfx('victory', 1); score += 9000; earn(420); } }
    } else if (phase === 'boss') updateBoss(dt * (slowT > 0 ? 0.35 : 1));
    else if ((phaseT -= dt) <= 0) {
      if (opts.single) { AUDIO.playSfx('extract', 1); finish(true); return; }
      sector++; p.hp = Math.min(p.maxHp, p.hp + 1); DIR.nextFloor(); FX.wipe('#ff44ee', true); setupSector(); draft(`SECTOR ${sector} // CHOOSE A DRIFT POWER`); return;
    }
    if (!active) return;
    updateObjs(dt); if (!active || paused) return;
    updateShots(dt, slowT > 0 ? 0.3 : 1); if (!active) return;
    updateZones(dt * (slowT > 0 ? 0.35 : 1)); if (!active) return;
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 520 * dt; if ((q.life -= dt) <= 0) parts.splice(i, 1); }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].y -= 24 * dt; if ((pops[i].life -= dt) <= 0) pops.splice(i, 1); }
  }

  function updateObjs(dt) {
    let slip = false;
    const zNow = p.pos + PZ, reach = 0.17;
    for (const o of objs) {
      if (o.dead) continue;
      const before = o.pz === undefined ? o.z - zNow + p.spd * dt : o.pz;
      if (o.spd) { o.z += o.spd * dt; if (o.kind === 'phantom') o.x += clamp((o.tx || 0) - o.x, -0.5 * dt, 0.5 * dt); }
      const d = o.z - zNow; o.pz = d;
      if (o.patrol && d > 200 && d < 5200) o.x += clamp(p.x - o.x, -0.34 * dt, 0.34 * dt);
      if (o.kind === 'traffic' && d > 300 && d < 3300 && Math.abs(o.x - p.x) < 0.24) slip = true;
      const crossed = d < 170 && before > -170 && d > -900;
      const mag = (o.kind === 'star' || o.kind === 'nitro' || o.kind === 'repair' || o.kind === 'ammo' || o.kind === 'cache') ? 0.1 + fx('drMagnet') : 0;
      if (crossed && !o.done && Math.abs(o.x - p.x) < o.w + reach + mag - (o.kind === 'solid' || o.kind === 'gap' ? 0.05 : 0)) {
        if (p.air > 0 && (o.kind === 'traffic' || o.kind === 'solid' || o.kind === 'gap' || o.kind === 'mirage' || o.kind === 'ramp')) { if (!o.hop) { o.hop = 1; if (o.kind !== 'ramp') { score += 300; DIR.style(16); pop('CLEARED IT! +300', '#00ffdd', 500); } } continue; }
        if (o.kind === 'ramp') { o.done = true; p.air = p.airMax = p.boosting ? 1.25 : 0.95; p.drift = 0; score += 500; DIR.style(26); gainNitro(8); AUDIO.playSfx('rover_jump', 0.9); pop(p.boosting ? 'NITRO JUMP! +500' : 'BIG AIR! +500', '#00ffdd', 470); }
        else if (o.kind === 'traffic') { if (p.boosting) wreck(o, 'NITRO RAM! +500'); else if (p.inv <= 0) { o.done = true; crash(1, 'CRASH!'); o.spd = MAX * 0.8; } }
        else if (o.kind === 'phantom') { o.done = true; wreck(o, 'INTERCEPTED! +500'); gainNitro(14); shake = 0.2; }
        else if (o.kind === 'solid') { o.done = true; if (p.boosting && o.spr === 'barrier' && fx('drRam') >= 0.7) { o.dead = true; score += 200; shake = 0.15; } else crash(1, o.spr === 'pillar' ? 'COLLAPSE HIT!' : 'BARRIER!'); }
        else if (o.kind === 'gap') { if (d < 170 && d > -(o.len || 0) - 170) { o.done = true; crash(1, 'BRIDGE GAP!'); } }
        else if (o.kind === 'mirage') { o.done = true; glitch = 0.35; score += 400; DIR.style(24); gainNitro(fx('drMirageNitro')); AUDIO.playSfx('lab_warp', 0.5); pop('SAW THROUGH IT! +400', '#9deaff', 520); }
        else if (o.kind === 'star') { o.dead = true; earn(6); score += 60; AUDIO.playSfx('coin', 0.5); }
        else if (o.kind === 'nitro') { o.dead = true; gainNitro(28); AUDIO.playSfx('powerup', 0.8); pop('+NITRO', '#ff7a1a', 520); }
        else if (o.kind === 'repair') { o.dead = true; p.hp = Math.min(p.maxHp, p.hp + 1); AUDIO.playSfx('powerup', 0.8); pop('+1 HP', '#44ff66', 520); }
        else if (o.kind === 'ammo') { o.dead = true; p.rockets = Math.min(p.maxR, p.rockets + 2); AUDIO.playSfx('powerup', 0.8); pop('+2 ROCKETS', '#ff9922', 520); }
        else if (o.kind === 'cache') { o.dead = true; draft('ROADSIDE CACHE // CHOOSE A DRIFT POWER'); return; }
        if (!active) return;
      }
      if (o.kind === 'phantom' && !o.dead && d < -250) { o.dead = true; if (phase === 'boss' && !godMode) { convoy--; shake = 0.3; AUDIO.playSfx('car_crash', 0.7); pop(`CONVOY HIT! ${Math.max(0, convoy)} LEFT`, '#ff3355', 300); if (convoy <= 0) { pop('CONVOY LOST', '#ff3355', 260); finish(false); return; } } }
      if (d < -900 || d > DRAW * SEG * 1.4) o.dead = true;
    }
    if (boss && !boss.dead && boss.dz < 3800 && boss.dz > 300 && Math.abs(boss.x - p.x) < 0.26 && !p.boosting) slip = true;
    if (slip) { gainNitro(dt * 13 * (1 + fx('drSlip'))); if (Math.random() < dt * 14) parts.push({ x: rnd(40, W - 40), y: rnd(330, 560), vx: 0, vy: 700, col: '#9deaff', life: 0.18, sz: 3 }); }
    p.slip = slip;
    if (objs.some(o => o.dead)) objs = objs.filter(o => !o.dead);
  }

  function updateBoss(dt) {
    const b = boss; if (b.dead) return;
    b.t += dt; if (b.flash > 0) b.flash -= dt; if (b.open > 0) b.open -= dt; if (b.bump > 0) b.bump -= dt;
    if (b.ph === 1 && b.hp < b.maxHp * 0.5) { b.ph = 2; AUDIO.playSfx('boss_warn', 0.9); pop('PHASE 2!', '#ff1a3c', 300); shake = 0.4; }
    const fast = b.ph === 2 ? 1.3 : 1;
    // Boss holds distance; nitro is how you close in
    const target = p.boosting && b.intro <= 0 && b.bump <= 0 ? 0 : b.home;
    b.dz += clamp((target - b.dz) * (target ? 1.6 : 2.4), -4600, 5200) * dt; if (target === 0) b.dz -= 700 * dt;
    if (b.intro > 0) { b.intro -= dt; return; }
    if (b.stun > 0) b.stun -= dt;
    else {
      if ((b.mv -= dt) <= 0) { b.mv = rnd(1.1, 2.1) / fast; b.tx = pick(LANES); }
      b.x += clamp(b.tx - b.x, -0.85 * fast * dt, 0.85 * fast * dt);
      if ((b.cd -= dt) <= 0) attack(b, fast);
    }
    if (b.id === 'hydra' && (b.sh -= dt) <= 0) { b.sh = 5; b.slots.sort(() => Math.random() - 0.5); AUDIO.playSfx('lab_warp', 0.5); }
    // Contact
    if (b.dz < 480) {
      if (b.id === 'hydra') {
        for (let i = 0; i < 3; i++) {
          const hx = LANES[b.slots[i]]; if (Math.abs(hx - p.x) > 0.36) continue;
          if (i === 0) ram(b, 1.25); else { b.bump = 1.3; b.dz = 700; p.nitro = Math.max(0, p.nitro - 12); glitch = 0.4; AUDIO.playSfx('lab_warp', 0.7); pop('MIRAGE! THE REAL ONE NEVER FLICKERS', '#a855ff', 330); b.sh = 0.2; }
          break;
        }
      } else if (Math.abs(b.x - p.x) < 0.42) ram(b, 1);
      if (b.dz < 120) b.dz = 120;
    }
    if (spec.id === 'spectre' && event === 'convoy') { if ((b.phT = (b.phT === undefined ? 2 : b.phT) - dt) <= 0) { b.phT = 2.6 / fast; const l = pick(LANES); add('phantom', p.pos + DRAW * SEG * 0.8, l, { w: 0.24, spd: -MAX * 0.22, spr: 'drift/phantom_racer', tx: l }); AUDIO.playSfx('rover_ping', 0.4); } }
    if (event === 'bridge') { if ((b.gpT = (b.gpT === undefined ? 3 : b.gpT) - dt) <= 0) { b.gpT = 4.2 / fast; gapRow(p.pos + DRAW * SEG * 0.9); } }
    if (Math.random() < dt * 0.42) { const z = p.pos + DRAW * SEG * 0.9; add(pick(['nitro', 'nitro', 'star', 'ammo', p.hp < p.maxHp ? 'repair' : 'star']), z, pick(LANES), { w: 0.16 }); }
  }
  function ram(b, m) {
    if (!p.boosting) { return; }
    if (hurtBoss(11 * m * (1 + fx('drRam')) * (b.stun > 0 ? 1.35 : 1), 'ram')) pop('NITRO RAM!', '#ffd447', 380);
    b.bump = 1.0; b.dz = 900; p.spd *= 0.94; shake = 0.35; p.inv = Math.max(p.inv, 0.5); AUDIO.playSfx('car_crash', 0.8); burst(sx(), CAR_Y - 60, ['#ffd447', '#fff', spec.color], 24, 340);
    if (!b.dead && b.id === 'blitz') gainNitro(6);
  }
  function attack(b, fast) {
    const lane = LANES.reduce((a, l) => Math.abs(l - p.x) < Math.abs(a - p.x) ? l : a, 0), laser = (x, w = 0.9) => zones.push({ kind: 'lane', x, w: 0.3, warn: w, t: 0.5 });
    const bz = p.pos + PZ + b.dz;
    if (b.id === 'warden') { b.cd = 2.3 / fast; laser(lane); if (b.ph === 2) laser(pick(LANES.filter(l => l !== lane)), 1.0); AUDIO.playSfx('laser', 0.4); }
    else if (b.id === 'blitz') { b.cd = 1.7 / fast; add('solid', bz, b.x, { w: 0.26, spr: 'crate' }); if (b.ph === 2) add('solid', bz + 1500, pick(LANES), { w: 0.26, spr: 'crate' }); AUDIO.playSfx('cluster', 0.5); }
    else if (b.id === 'hydra') { b.cd = 2.1 / fast; shots.push({ kind: 'orb', dz: b.dz, x: LANES[b.slots[0]], vx: (p.x - LANES[b.slots[0]]) * 0.55, life: 5 }); if (b.ph === 2) shots.push({ kind: 'orb', dz: b.dz + 700, x: LANES[b.slots[1]], vx: (p.x - LANES[b.slots[1]]) * 0.55, life: 5 }); AUDIO.playSfx('acid', 0.5); }
    else if (b.id === 'spectre') { b.cd = 3 / fast; b.x = pick(LANES); b.tx = b.x; AUDIO.playSfx('lab_warp', 0.6); laser(lane, 1.0); }
    else if (b.id === 'juggernaut') { b.cd = 2.6 / fast; add('solid', bz, b.x, { w: 0.24, spr: 'mine' }); add('solid', bz + 900, pick(LANES), { w: 0.24, spr: 'mine' }); AUDIO.playSfx('cluster', 0.5); }
    else if (b.id === 'ravager') { b.cd = 2.2 / fast; for (let k = 0; k < 1 + b.ph; k++) zones.push({ kind: 'strafe', x: k === 0 ? clamp(p.x, -0.85, 0.85) : rnd(-0.85, 0.85), w: 0.26, warn: 1.0 + k * 0.28, t: 0.35 }); AUDIO.playSfx('meteor', 0.5); }
    else if (b.id === 'infernal') { b.cd = 4.2 / fast; const g = rnd(-0.55, 0.55); zones.push({ kind: 'fire', gap: g, half: b.ph === 2 ? 0.32 : 0.40, warn: 1.35, t: 1.7, drift: (Math.random() < 0.5 ? -1 : 1) * (b.ph === 2 ? 0.2 : 0.1) }); add('solid', bz + 5200, pick(LANES), { w: 0.24, spr: 'mine' }); AUDIO.playSfx('meteor', 0.6); }
  }
  function updateShots(dt, wk) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.life -= dt; let dead = s.life <= 0;
      if (s.kind === 'rocket') {
        s.dz += 6400 * dt; let tx = null;
        if (boss && !boss.dead) tx = boss.id === 'hydra' ? LANES[boss.slots[0]] : boss.x; if (tx !== null) s.x += clamp(tx - s.x, -1.7 * dt, 1.7 * dt);
        const z = p.pos + PZ + s.dz, o = objs.find(q => !q.dead && (q.kind === 'traffic' || q.kind === 'solid' || q.kind === 'phantom') && Math.abs(q.z - z) < 300 && Math.abs(q.x - s.x) < q.w + 0.08);
        if (o) { dead = true; if (o.kind === 'solid') { o.dead = true; score += 150; AUDIO.playSfx('bunker_break', 0.6); } else wreck(o, 'ROCKETED! +500'); }
        else if (boss && !boss.dead && s.dz >= boss.dz && boss.intro <= 0) { dead = true; hurtBoss(6.5 * (1 + fx('drRocketDmg')), 'rocket'); const q = project(p.pos + PZ + boss.dz, s.x); if (q) burst(q.x, q.y - 26, ['#ff9922', '#fff'], 14, 260); if (boss.dead) return; } // bossDown() cleared the list
      } else {
        s.dz -= 1700 * dt * wk; s.x += s.vx * dt * wk;
        if (s.dz < 160 && s.dz > -200 && Math.abs(s.x - p.x) < 0.27) { dead = true; crash(1, 'HIT!'); if (!active) return; } else if (s.dz < -200) dead = true;
      }
      if (dead) shots.splice(i, 1);
    }
  }
  function updateZones(dt) {
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      if (z.kind === 'empfx') { if ((z.t -= dt) <= 0) zones.splice(i, 1); continue; }
      if (z.warn > 0) { z.warn -= dt; if (z.warn <= 0) AUDIO.playSfx(z.kind === 'lane' ? 'laser' : 'boss_crack', 0.6); continue; }
      z.t -= dt; if (z.kind === 'fire') z.gap = clamp(z.gap + z.drift * dt, -0.6, 0.6);
      const hit = p.air > 0 && z.kind !== 'fire' ? false : z.kind === 'fire' ? Math.abs(p.x - z.gap) > z.half : Math.abs(p.x - z.x) < z.w;
      if (hit) { crash(1, z.kind === 'fire' ? 'BURNED!' : 'HIT!'); if (!active) return; }
      if (z.t <= 0) zones.splice(i, 1);
    }
  }

  // ---------------- PROJECTION ----------------
  // The road is walked front-to-back once per frame; objects reuse those per-segment values.
  const rows = []; for (let i = 0; i <= DRAW; i++) rows.push({ x: 0, y: 0, s: 0, z: 0, clip: 0 });
  let hz = H * HORIZON, baseY = 0;
  function layout() {
    baseY = yAt(p.pos + PZ); const i0 = Math.floor(p.pos / SEG), frac = (p.pos % SEG) / SEG;
    let dx = -(segAt(p.pos).curve * frac), x = 0, clip = H;
    for (let n = 0; n <= DRAW; n++) {
      const r = rows[n], sg = segs[(i0 + n) % segs.length], z = Math.max(90, n * SEG - frac * SEG);
      r.s = 1 / z; r.x = W / 2 + r.s * (x - p.x * ROAD * 0.55) * W / 2; r.y = hz + r.s * (CAM_H + baseY - sg.y) * H / 2; r.z = z; r.clip = clip; r.sg = i0 + n;
      if (r.y < clip) clip = r.y; x += dx; dx += sg.curve;
    }
  }
  function project(z, x) {
    const d = z - p.pos, f = d / SEG + (p.pos % SEG) / SEG, n = Math.floor(f); if (n < 0 || n >= DRAW) return null;
    const a = rows[n], b = rows[n + 1], k = f - n, s = 1 / Math.max(90, d);
    const cxm = (a.x - W / 2) / a.s + ((b.x - W / 2) / b.s - (a.x - W / 2) / a.s) * k;
    const y = hz + ((a.y - hz) / a.s + ((b.y - hz) / b.s - (a.y - hz) / a.s) * k) * s;
    return { x: W / 2 + cxm * s + x * ROAD * s * W / 2, y, s: s * ROAD * W / 2, clip: a.clip };
  }

  // ---------------- RENDER ----------------
  let skyCv = null, skyKey = '', nightCv = null;
  function sky(ctx) {
    if (skyKey !== theme.name) {
      skyKey = theme.name; skyCv = document.createElement('canvas'); skyCv.width = 1080; skyCv.height = 420; const g = skyCv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 350); gr.addColorStop(0, theme.sky[0]); gr.addColorStop(0.62, theme.sky[1]); gr.addColorStop(1, theme.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, 1080, 420);
      g.fillStyle = '#fff'; for (let i = 0; i < 120; i++) { g.globalAlpha = 0.2 + Math.random() * 0.6; g.fillRect(Math.random() * 1080, Math.random() * 200, 2, 2); } g.globalAlpha = 1;
      for (const ox of [540]) {
        const sg = g.createLinearGradient(0, 170, 0, 330); sg.addColorStop(0, theme.sun[0]); sg.addColorStop(1, theme.sun[1]); g.save(); g.beginPath(); g.arc(ox, 250, 82, 0, TAU); g.clip(); g.fillStyle = sg; g.fillRect(ox - 90, 160, 180, 180);
        g.fillStyle = theme.sky[1]; for (let k = 0; k < 6; k++) g.fillRect(ox - 90, 246 + k * 15, 180, 2 + k * 1.4); g.restore();
      }
      let seed = 7; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let layer = 0; layer < 2; layer++) for (let x = 0; x < 1080;) {
        const w = 22 + rr() * 36, h = 26 + rr() * (layer ? 54 : 96); g.fillStyle = layer ? '#07040f' : theme.sky[0]; g.fillRect(x, 334 - h, w, h + 90);
        g.fillStyle = theme.prop; g.globalAlpha = layer ? 0.75 : 0.35; for (let y = 340 - h; y < 326; y += 9) for (let wx = x + 5; wx < x + w - 5; wx += 8) if (rr() < 0.35) g.fillRect(wx, y, 3, 3); g.globalAlpha = 1; x += w + rr() * 7;
      }
    }
    const ox = (((270 + p.pos * 0.0014 + p.x * 40) % 1080) + 1080) % 1080; ctx.drawImage(skyCv, -ox, hz - 338); if (ox > 540) ctx.drawImage(skyCv, 1080 - ox, hz - 338);
  }
  function quad(ctx, col, x1, y1, w1, x2, y2, w2) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x1 - w1, y1); ctx.lineTo(x2 - w2, y2); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x1 + w1, y1); ctx.closePath(); ctx.fill(); }

  function draw(ctx) {
    if (!active) return;
    const sm = STORE.get().settings.shakeMult ?? 1;
    ctx.setTransform(1, 0, 0, 1, shake > 0 ? ((Math.random() - 0.5) * 12 * sm) | 0 : 0, shake > 0 ? ((Math.random() - 0.5) * 9 * sm) | 0 : 0);
    ctx.imageSmoothingEnabled = false; hz = H * HORIZON; layout(); sky(ctx);
    ctx.fillStyle = theme.grass[1]; ctx.fillRect(-20, hz, W + 40, H - hz + 20);

    for (let n = DRAW - 1; n >= 1; n--) {
      const a = rows[n - 1], b = rows[n]; if (b.y >= a.y) continue;
      const alt = (Math.floor(a.sg / 3) % 2) === 0, wa = a.s * ROAD * W / 2, wb = b.s * ROAD * W / 2;
      ctx.fillStyle = theme.grass[alt ? 0 : 1]; ctx.fillRect(-20, b.y, W + 40, a.y - b.y + 1);
      quad(ctx, theme.rumble[alt ? 0 : 1], a.x, a.y + 1, wa * 1.1, b.x, b.y, wb * 1.1);
      quad(ctx, theme.road[alt ? 0 : 1], a.x, a.y + 1, wa, b.x, b.y, wb);
      if (alt && n < 70) for (const l of [-0.33, 0.33]) quad(ctx, theme.line, a.x + wa * l, a.y + 1, wa * 0.014, b.x + wb * l, b.y, wb * 0.014);
    }
    // Lane telegraphs sit on the road, under the cars
    for (const z of zones) {
      if (z.kind === 'lane' || z.kind === 'strafe') {
        const near = project(p.pos + PZ - 260, z.x), far = project(p.pos + PZ + (z.kind === 'lane' ? 6500 : 500), z.x); if (!near || !far) continue;
        const hot = z.warn <= 0, blink = Math.floor(t * 12) % 2 === 0;
        if (z.kind === 'lane') quad(ctx, hot ? 'rgba(255,60,90,0.85)' : (blink ? 'rgba(255,26,60,0.42)' : 'rgba(255,26,60,0.2)'), near.x, near.y, near.s * z.w * 0.8, far.x, far.y, far.s * z.w * 0.8);
        else { const c = project(p.pos + PZ, z.x), r = c.s * z.w; ctx.fillStyle = hot ? '#ffd447' : (blink ? 'rgba(255,26,60,0.6)' : 'rgba(255,26,60,0.28)'); ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.34, 0, 0, TAU); ctx.fill(); if (hot) ctx.fillRect(c.x - r * 0.4, 0, r * 0.8, c.y); }
      } else if (z.kind === 'fire') {
        const c = project(p.pos + PZ, 0), hot = z.warn <= 0, gl = c.x + c.s * (z.gap - z.half - 0.1), gr = c.x + c.s * (z.gap + z.half + 0.1);
        ctx.fillStyle = hot ? 'rgba(255,90,16,0.78)' : 'rgba(255,90,16,0.22)'; const h = hot ? 190 : 60;
        for (let k = 0; k < 14; k++) { const fh = h * (0.7 + 0.3 * Math.sin(t * 14 + k * 1.7)); const xl = gl - (k + 1) * 26, xr = gr + k * 26; ctx.fillRect(xl, c.y - fh, 25, fh + 20); ctx.fillRect(xr, c.y - fh, 25, fh + 20); }
        ctx.fillStyle = '#44ff66'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; if (!hot) ctx.fillText('▼ GAP ▼', (gl + gr) / 2, c.y - 90);
      }
    }
    // Far-to-near objects, props, boss
    const list = [];
    for (const o of objs) list.push([o.kind === 'ramp' ? o.z + 1400 : o.z, o]); if (boss && !boss.dead) list.push([p.pos + PZ + boss.dz, 'boss']); for (const s of shots) list.push([p.pos + PZ + s.dz, s]);
    const i0 = Math.floor(p.pos / SEG); for (let n = DRAW - 1; n > 1; n--) { const i = i0 + n; if (i % 9 === 0) list.push([i * SEG, i]); }
    list.sort((a, b) => b[0] - a[0]);
    let carDrawn = false;
    for (const [z, o] of list) { if (!carDrawn && z < p.pos + PZ) { carDrawn = true; drawCar(ctx); } if (typeof o === 'number') drawProp(ctx, z, o); else if (o === 'boss') drawBoss(ctx); else drawObj(ctx, z, o); }
    if (!carDrawn) drawCar(ctx);

    if (DIR.has('night') && event !== 'collapse') { // headlight cone cut out of the dark
      if (!nightCv) { nightCv = document.createElement('canvas'); nightCv.width = W / 2; nightCv.height = H / 2; } const n = nightCv.getContext('2d'); n.globalCompositeOperation = 'source-over'; n.clearRect(0, 0, W / 2, H / 2); n.fillStyle = 'rgba(1,1,8,0.86)'; n.fillRect(0, 0, W / 2, H / 2); n.globalCompositeOperation = 'destination-out';
      const cx0 = sx() / 2, cy0 = CAR_Y / 2, far = project(p.pos + PZ + 7000, p.x * 0.6), fx0 = (far ? far.x : W / 2) / 2; const gr = n.createLinearGradient(0, cy0 + 20, 0, hz / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)'); n.fillStyle = gr; n.beginPath(); n.moveTo(cx0 - 26, cy0 + 22); n.lineTo(fx0 - 62, hz / 2); n.lineTo(fx0 + 62, hz / 2); n.lineTo(cx0 + 26, cy0 + 22); n.fill(); const r2 = n.createRadialGradient(cx0, cy0, 8, cx0, cy0, 58); r2.addColorStop(0, 'rgba(0,0,0,1)'); r2.addColorStop(1, 'rgba(0,0,0,0)'); n.fillStyle = r2; n.fillRect(0, 0, W / 2, H / 2);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(nightCv, 0, 0, W, H); ctx.imageSmoothingEnabled = false;
    }
    if (DIR.has('rain')) { ctx.strokeStyle = 'rgba(140,200,255,0.42)'; ctx.lineWidth = 1.4; ctx.beginPath(); for (let i = 0; i < 70; i++) { const a = (i * 2.399) % TAU, k = ((t * (1.5 + i % 4 * 0.3) + i * 0.137) % 1), r0 = 40 + k * k * 470; const x0 = W / 2 + Math.cos(a) * r0, y0 = hz + 30 + Math.sin(a) * r0; ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * (8 + k * 26), y0 + Math.sin(a) * (8 + k * 26) + 6); } ctx.stroke(); }
    for (const z of zones) if (z.kind === 'empfx') { const k = 1 - z.t / 0.5; ctx.strokeStyle = `rgba(0,255,221,${1 - k})`; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(sx(), CAR_Y, 460 * k, 190 * k, 0, 0, TAU); ctx.stroke(); }
    if (p.boosting) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU + t * 0.6, r0 = 210 + (k * 53 + t * 900) % 170; ctx.moveTo(W / 2 + Math.cos(a) * r0, hz + 60 + Math.sin(a) * r0); ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 46), hz + 60 + Math.sin(a) * (r0 + 46)); } ctx.stroke(); }
    for (const q of parts) { ctx.fillStyle = q.col; ctx.fillRect(q.x | 0, q.y | 0, q.sz, q.sz); }
    if (glitch > 0) for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 2 ? 'rgba(255,68,238,0.18)' : 'rgba(0,255,221,0.18)'; ctx.fillRect(0, (k * 107 + t * 900) % H, W, 14); }
    if (event === 'collapse' && phase === 'race') { const a = clamp((60 - collapse) / 60, 0, 1); if (a > 0) { const g = ctx.createLinearGradient(0, H, 0, H - 200); g.addColorStop(0, `rgba(255,80,10,${a * 0.8})`); g.addColorStop(1, 'rgba(255,80,10,0)'); ctx.fillStyle = g; ctx.fillRect(0, H - 200, W, 200); } }
    ctx.font = 'bold 15px monospace'; ctx.textAlign = 'center';
    for (const q of pops) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillText(q.text, q.x + 1.5, q.y + 1.5); ctx.fillStyle = q.col; ctx.fillText(q.text, q.x, q.y); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    hud(ctx);
  }
  function clipped(ctx, q, fn) { if (q.clip < q.y - 1 && q.clip < H) { ctx.save(); ctx.beginPath(); ctx.rect(-20, 0, W + 40, q.clip); ctx.clip(); fn(); ctx.restore(); } else fn(); }
  function drawProp(ctx, z, i) {
    for (const s of [-1, 1]) {
      const q = project(z, s * 1.45); if (!q || q.s < 4) continue; const h = q.s * (event === 'collapse' ? 1.9 : 1.05), w = Math.max(1.5, q.s * 0.05);
      clipped(ctx, q, () => {
        ctx.fillStyle = theme.prop; ctx.fillRect(q.x - w / 2, q.y - h, w, h);
        if (event === 'collapse') { ctx.fillStyle = '#1a0a0a'; ctx.fillRect(s < 0 ? -20 : q.x, q.y - h, s < 0 ? q.x + 20 : W + 20 - q.x, h); ctx.fillStyle = theme.prop; ctx.fillRect(s < 0 ? 0 : q.x, q.y - h, s < 0 ? q.x : W - q.x, w); }
        else if ((i / 9) % 4 === 0) { ctx.fillStyle = '#0c0820'; ctx.fillRect(q.x - q.s * 0.3, q.y - h * 1.35, q.s * 0.6, h * 0.42); ctx.strokeStyle = theme.rumble[1]; ctx.lineWidth = Math.max(1, w * 0.5); ctx.strokeRect(q.x - q.s * 0.3, q.y - h * 1.35, q.s * 0.6, h * 0.42); ctx.fillStyle = theme.rumble[1]; ctx.fillRect(q.x - q.s * 0.2, q.y - h * 1.2, q.s * 0.4, h * 0.05); ctx.fillRect(q.x - q.s * 0.2, q.y - h * 1.1, q.s * 0.25, h * 0.05); }
        else { ctx.fillStyle = theme.rumble[1]; ctx.fillRect(q.x - q.s * (s < 0 ? 0 : 0.22), q.y - h, q.s * 0.22, w * 1.3); }
      });
    }
  }
  function spriteAt(ctx, key, q, wNorm, o = {}) {
    const img = o.flash ? SPR.getFlashSprite(key) : SPR.getSprite(key), iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, w = q.s * wNorm * 2, h = w * ih / iw;
    clipped(ctx, q, () => {
      if (!o.noShadow) { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.ellipse(q.x, q.y, w * 0.52, Math.max(1, w * 0.09), 0, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = o.alpha ?? 1; ctx.drawImage(img, q.x - w / 2, q.y - h, w, h); ctx.globalAlpha = 1;
    });
    return { w, h };
  }
  function drawObj(ctx, z, o) {
    if (o.kind === 'ramp') { z = o.z; if (o.done && z < p.pos + PZ - 260) return; }
    const q = project(z, o.x); if (!q || q.s < 3) return; const u = q.s;
    if (o.spr && o.spr.startsWith('drift/')) { spriteAt(ctx, o.spr, q, 0.19, { alpha: o.kind === 'phantom' ? 0.85 : 1 }); if (o.kind === 'phantom') { ctx.strokeStyle = '#ff44ee'; ctx.lineWidth = 2; ctx.strokeRect(q.x - u * 0.22, q.y - u * 0.3, u * 0.44, u * 0.32); } return; }
    if (o.kind === 'rocket') { const y = q.y - u * 0.18; ctx.fillStyle = '#ff9922'; ctx.fillRect(q.x - u * 0.03, y, u * 0.06, u * 0.14); ctx.fillStyle = '#fff'; ctx.fillRect(q.x - u * 0.03, y, u * 0.06, u * 0.05); return; }
    if (o.kind === 'orb') { const y = q.y - u * 0.16, r = u * 0.13; ctx.fillStyle = '#1a0630'; ctx.beginPath(); ctx.arc(q.x, y, r + 3, 0, TAU); ctx.fill(); ctx.fillStyle = '#c070ff'; ctx.beginPath(); ctx.arc(q.x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q.x, y, r * 0.4, 0, TAU); ctx.fill(); return; }
    clipped(ctx, q, () => {
      const w = u * o.w * 2, hh = u * 0.3;
      if (o.kind === 'solid' && o.spr === 'barrier') {
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(q.x - w / 2, q.y - 2, w, Math.max(2, u * 0.05));
        ctx.fillStyle = '#ff1a3c'; ctx.fillRect(q.x - w / 2, q.y - hh, w, hh); ctx.fillStyle = '#fff'; for (let k = 0; k < 4; k++) ctx.fillRect(q.x - w / 2 + w * (k * 0.25 + 0.04), q.y - hh * 0.75, w * 0.11, hh * 0.4);
      } else if (o.kind === 'mirage') {
        // No shadow and it flickers: that is the tell
        const a = 0.28 + 0.26 * Math.abs(Math.sin(t * 9 + o.x * 5)); ctx.globalAlpha = a; ctx.fillStyle = '#ff5a9a'; ctx.fillRect(q.x - w / 2, q.y - hh - u * 0.03, w, hh); ctx.fillStyle = '#d0f8ff'; for (let k = 0; k < 4; k++) ctx.fillRect(q.x - w / 2 + w * (k * 0.25 + 0.04), q.y - hh * 0.78 - u * 0.03, w * 0.11, hh * 0.4); ctx.globalAlpha = 1;
        if (fx('drMirage')) { ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.strokeRect(q.x - w / 2, q.y - hh - u * 0.03, w, hh); ctx.setLineDash([]); }
      } else if (o.kind === 'solid' && o.spr === 'pillar') { const drop = Math.max(0, (o.z - p.pos - PZ - 5200) / 5200); const y = q.y - drop * u * 3; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(q.x - w / 2, q.y - 2, w, Math.max(2, u * 0.06)); ctx.fillStyle = '#6e4a40'; ctx.fillRect(q.x - w / 2, y - u * 0.62, w, u * 0.62); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(q.x - w / 2, y - u * 0.62, w, u * 0.07); ctx.fillStyle = '#3f2620'; ctx.fillRect(q.x + w * 0.12, y - u * 0.5, w * 0.2, u * 0.46); }
      else if (o.kind === 'solid') { const y = q.y - u * 0.28; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(q.x - w * 0.5, q.y - 2, w, Math.max(2, u * 0.05)); if (o.spr === 'crate') { ctx.fillStyle = '#a33c08'; ctx.fillRect(q.x - w * 0.42, y, w * 0.84, u * 0.28); ctx.strokeStyle = '#ffd447'; ctx.lineWidth = Math.max(1, u * 0.02); ctx.strokeRect(q.x - w * 0.42, y, w * 0.84, u * 0.28); } else { const r = u * 0.15; ctx.fillStyle = '#1c1026'; ctx.beginPath(); ctx.arc(q.x, q.y - r, r, 0, TAU); ctx.fill(); ctx.strokeStyle = Math.floor(t * 8) % 2 ? '#ff1a3c' : '#ffd447'; ctx.lineWidth = Math.max(1.5, u * 0.03); ctx.stroke(); } }
      else if (o.kind === 'ramp') { const e = project(z + 620, o.x); if (e) { const h = u * 0.2; quad(ctx, '#0a6f78', q.x, q.y, u * 0.28, e.x, e.y - h, e.s * 0.28); ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = Math.max(1.5, u * 0.025); ctx.beginPath(); ctx.moveTo(q.x - u * 0.28, q.y); ctx.lineTo(e.x - e.s * 0.28, e.y - h); ctx.lineTo(e.x + e.s * 0.28, e.y - h); ctx.lineTo(q.x + u * 0.28, q.y); ctx.stroke(); ctx.fillStyle = Math.floor(t * 8) % 2 ? '#ffd447' : '#fff'; for (let i = 0; i < 2; i++) { const yy = q.y - (q.y - e.y + h) * (0.3 + i * 0.32); ctx.beginPath(); ctx.moveTo(q.x - u * 0.12, yy); ctx.lineTo(q.x, yy - u * 0.06); ctx.lineTo(q.x + u * 0.12, yy); ctx.lineTo(q.x + u * 0.12, yy + u * 0.03); ctx.lineTo(q.x, yy - u * 0.03); ctx.lineTo(q.x - u * 0.12, yy + u * 0.03); ctx.fill(); } } }
      else if (o.kind === 'gap') { const e = project(z + (o.len || 700), o.x); if (e) { quad(ctx, '#020108', q.x, q.y, u * 0.31, e.x, e.y, e.s * 0.31); ctx.strokeStyle = '#ff1a3c'; ctx.lineWidth = Math.max(1, u * 0.02); ctx.beginPath(); ctx.moveTo(q.x - u * 0.31, q.y); ctx.lineTo(q.x + u * 0.31, q.y); ctx.stroke(); } }
      else {
        const col = { star: '#ffe44d', nitro: '#ff7a1a', repair: '#44ff66', ammo: '#ff9922', cache: '#00ffdd' }[o.kind], ch = { star: '✦', nitro: 'N', repair: '+', ammo: '➹', cache: '⚡' }[o.kind], r = u * (o.kind === 'star' ? 0.09 : 0.14), y = q.y - u * 0.2 + Math.sin(t * 6 + z) * u * 0.02;
        ctx.fillStyle = '#071024'; ctx.beginPath(); ctx.arc(q.x, y, r, 0, TAU); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, u * 0.02); ctx.stroke(); ctx.fillStyle = col; ctx.font = `bold ${Math.max(6, r * 1.4) | 0}px monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch, q.x, y + 1); ctx.textBaseline = 'alphabetic';
      }
    });
  }
  function drawBoss(ctx) {
    const b = boss, z = p.pos + PZ + b.dz;
    if (b.id === 'hydra') { for (let i = 2; i >= 0; i--) { const q = project(z, LANES[b.slots[i]]); if (!q) continue; if (i === 0) { ctx.fillStyle = 'rgba(192,112,255,0.4)'; ctx.beginPath(); ctx.ellipse(q.x, q.y, q.s * 0.36, q.s * 0.07, 0, 0, TAU); ctx.fill(); } spriteAt(ctx, spec.sprite, q, 0.28, { noShadow: i !== 0, alpha: i === 0 ? 1 : 0.45 + 0.35 * Math.abs(Math.sin(t * 9 + i * 2)), flash: i === 0 && b.flash > 0 }); } return; }
    const q = project(z, b.x); if (!q) return;
    const s = spriteAt(ctx, spec.sprite, q, 0.34, { flash: b.flash > 0, alpha: b.id === 'spectre' ? 0.88 : 1 });
    if (shielded(b)) { ctx.strokeStyle = `rgba(102,160,255,${0.6 + 0.3 * Math.sin(t * 8)})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(q.x, q.y - s.h / 2, s.w * 0.62, s.h * 0.75, 0, 0, TAU); ctx.stroke(); }
    if (b.stun > 0) { ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.fillText('⚡ ⚡', q.x, q.y - s.h - 8); }
  }
  function drawCar(ctx) {
    const x = sx(), blink = p.inv > 0 && Math.floor(t * 16) % 2 === 0;
    const lift = p.air > 0 ? Math.sin((1 - p.air / p.airMax) * Math.PI) * 120 : 0;
    ctx.fillStyle = `rgba(0,0,0,${0.5 - lift / 400})`; ctx.beginPath(); ctx.ellipse(x, CAR_Y + 24, 50 - lift * 0.15, 8, 0, 0, TAU); ctx.fill();
    if (blink && rushT <= 0) return;
    if (rushT > 0) for (let i = 1; i <= 3; i++) { ctx.globalAlpha = 0.24 - i * 0.05; ctx.drawImage(SPR.getSprite(car.sprite), x - 46 - p.vx * i * 9, CAR_Y - 30 - lift + i * 7, 92, 54); } ctx.globalAlpha = 1;
    ctx.save(); ctx.translate(x, CAR_Y - lift + Math.sin(t * 40) * (p.spd / MAX)); ctx.transform(1, 0, -p.tilt * 0.45, 1, 0, 0); ctx.rotate(p.tilt * 0.35);
    if (p.boosting) { for (const s of [-22, 22]) { ctx.fillStyle = '#ff7a1a'; ctx.fillRect(s - 6, 16, 12, 18 + Math.random() * 20); ctx.fillStyle = '#fff'; ctx.fillRect(s - 3, 16, 6, 10 + Math.random() * 8); } }
    ctx.drawImage(SPR.getSprite(car.sprite), -46, -30, 92, 54); ctx.restore();
    if (p.shields > 0 || godMode) { ctx.strokeStyle = godMode ? '#44ff66' : '#38e8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, CAR_Y - 2, 60, 40, 0, 0, TAU); ctx.stroke(); }
  }
  function bar(ctx, x, y, w, h, k, col) { ctx.fillStyle = '#131a34'; ctx.fillRect(x, y, w, h); ctx.fillStyle = col; ctx.fillRect(x, y, w * clamp(k, 0, 1), h); }
  function hud(ctx) {
    ctx.fillStyle = 'rgba(4,8,20,0.82)'; ctx.fillRect(0, 0, W, 42);
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = theme.line; ctx.fillText(opts.single ? theme.name : `SECTOR ${sector} • ${theme.name}`, 12, 17);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd447'; ctx.fillText(`SCORE ${score.toLocaleString()}`, W - 12, 17);
    if (phase === 'race') { bar(ctx, 12, 26, 300, 8, p.pos / raceLen, '#ff44ee'); ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillText(spec ? 'TO PURSUIT TARGET' : 'TO SURFACE', 320, 34); }
    if (event === 'rescue' && phase === 'race') { ctx.textAlign = 'center'; ctx.font = 'bold 22px monospace'; ctx.fillStyle = timer < 12 ? '#ff3355' : '#fff'; ctx.fillText(`⏱ ${timer.toFixed(1)}`, W / 2, 72); }
    if (event === 'collapse' && phase === 'race') { ctx.textAlign = 'center'; ctx.font = 'bold 11px monospace'; ctx.fillStyle = collapse < 35 ? '#ff3355' : '#ffb347'; ctx.fillText('COLLAPSE DISTANCE — KEEP YOUR SPEED UP!', W / 2, 60); bar(ctx, 100, 66, W - 200, 9, collapse / 100, collapse < 35 ? '#ff1a3c' : '#ff7a1a'); }
    if (event === 'convoy') { const im = SPR.getSprite('drift/apc'); ctx.fillStyle = 'rgba(4,8,20,0.8)'; ctx.fillRect(10, 90, 118, 44); ctx.strokeStyle = '#7dff2b'; ctx.lineWidth = 1; ctx.strokeRect(10, 90, 118, 44); ctx.drawImage(im, 16, 97, 44, 26); ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#7dff2b'; ctx.fillText('CONVOY', 68, 106); for (let i = 0; i < 6; i++) { ctx.fillStyle = i < convoy ? '#7dff2b' : '#26324f'; ctx.fillRect(68 + i * 9, 113, 7, 9); } }
    if (boss && !boss.dead) {
      ctx.fillStyle = 'rgba(8,4,16,0.88)'; ctx.fillRect(10, 48, W - 20, 36); ctx.strokeStyle = spec.color; ctx.lineWidth = 1.5; ctx.strokeRect(10, 48, W - 20, 36); bar(ctx, 18, 69, W - 36, 9, boss.hp / boss.maxHp, boss.stun > 0 ? '#00ffdd' : (shielded(boss) ? '#66a0ff' : spec.color));
      ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(`${spec.name} — ${spec.challenge}`.slice(0, 84), 18, 62);
      if (boss.intro > 0 && Math.floor(t * 6) % 2 === 0) { ctx.textAlign = 'center'; ctx.font = 'bold 26px monospace'; ctx.fillStyle = '#ff1a3c'; ctx.fillText('⚠ WARNING ⚠', W / 2, 250); }
    }
    ctx.fillStyle = 'rgba(4,8,20,0.88)'; ctx.fillRect(0, H - 56, W, 56);
    for (let i = 0; i < p.maxHp; i++) { ctx.fillStyle = i < p.hp ? '#44ff66' : '#1f2b48'; ctx.fillRect(12 + i * 13, H - 48, 10, 11); }
    for (let i = 0; i < p.shields; i++) { ctx.fillStyle = '#38e8ff'; ctx.fillRect(12 + i * 9, H - 33, 6, 5); }
    bar(ctx, 160, H - 48, 150, 12, p.nitro / 100, p.boosting ? '#fff' : (p.slip ? '#9deaff' : '#ff7a1a')); ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = p.nitro > 45 ? '#140800' : '#fff'; ctx.fillText(p.slip ? 'SLIPSTREAM!' : '[SHIFT] NITRO', 235, H - 38.5);
    if (p.drift > 0) bar(ctx, 160, H - 33, 150, 5, p.drift / 1.9, p.drift >= 1.9 ? '#ff44ee' : (p.drift >= 1.2 ? '#ffd447' : '#9deaff'));
    ctx.textAlign = 'right'; ctx.font = 'bold 20px monospace'; ctx.fillStyle = '#fff'; ctx.fillText(`${Math.round(p.spd / 52)}`, W - 40, H - 32); ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#8fa4ce'; ctx.fillText('MPH', W - 12, H - 32);
    ctx.fillStyle = p.emp <= 0 ? '#00ffdd' : '#7c8fb8'; ctx.textAlign = 'left'; ctx.fillText(p.emp <= 0 ? '[E] EMP' : `[E] ${p.emp.toFixed(1)}`, 324, H - 39); ctx.fillStyle = '#ff9922'; ctx.fillText(`[B] ${'▮'.repeat(p.rockets)}${'▯'.repeat(Math.max(0, p.maxR - p.rockets))}`, 384, H - 39);
    ctx.textAlign = 'center'; ctx.font = '9.5px monospace'; ctx.fillStyle = '#8fa4ce'; ctx.fillText('A/D STEER • HOLD SPACE+STEER DRIFT • SHIFT NITRO • E EMP • B ROCKET • P PAUSE', W / 2, H - 9);
    if (countdown > 0) { ctx.font = 'bold 34px monospace'; ctx.fillStyle = '#ffd447'; ctx.fillText(countdown > 0.6 ? 'READY' : 'GO!', W / 2, 230); }
    if (paused && !(window.NV_UI && window.NV_UI.isDraftOpen())) {
      ctx.fillStyle = 'rgba(0,0,12,0.75)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#ff44ee'; ctx.font = 'bold 30px monospace'; ctx.fillText('DRIFT PAUSED', W / 2, H / 2 - 12);
      ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME • ESC: RETURN TO CITADEL', W / 2, H / 2 + 20);
    }
  }

  const assist = {
    strike: (k) => { for (const o of objs) if (!o.dead && (o.kind === 'traffic' || o.kind === 'phantom')) wreck(o, 'STRAFED! +500'); if (boss && !boss.dead && boss.intro <= 0) { if (boss.wheels > 0) boss.wheels--; if (shielded(boss)) boss.open = 5; hurtBoss(boss.maxHp * 0.1 * k, 'assist'); } shake = 0.5; },
    clear: () => { shots = shots.filter(s => s.kind === 'rocket'); zones = []; for (const o of objs) if (o.kind === 'solid') o.dead = true; }, guard: (n) => { p.shields = Math.min(8, p.shields + n); p.hp = Math.min(p.maxHp, p.hp + 1); }, rush: (s) => { rushT = s; p.nitro = 100; }, slow: (s) => { slowT = s; }
  };
  return {
    start, stop, update, draw, assist, isLow: () => p.hp <= 1 && p.maxHp > 1,
    isActive: () => active, isPaused: () => paused, setPaused: (v) => { paused = v; },
    setGodMode: (g) => { godMode = !!g; },
    endRun: () => finish(false),
    killAll: () => { objs = objs.filter(o => o.kind !== 'traffic' && o.kind !== 'solid'); if (boss && !boss.dead) { boss.intro = 0; boss.hp = 0; bossDown(); } },
    jumpToBoss: () => { if (active && phase === 'race') p.pos = raceLen; },
    // Read-only view for the automated smoke test
    inspect: () => ({ p, boss, objs, zones, shots, phase, event, collapse, convoy, timer, raceLen, PZ, LANES, shielded: boss ? shielded(boss) : false, hp: p.hp }),
    getHudContext: () => ({ mode: 'DRIFT', stage: sector }),
    cooldowns: () => ({ e: p.emp, b: String(p.rockets) })
  };
})();
