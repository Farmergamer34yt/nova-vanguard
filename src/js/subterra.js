// =====================================================================
// PROJECT SUBTERRA — THE MINER'S DIGGING MODE (Arcade 04)
// Free-form strata digging, drill heat, seismic sonar, rock collapses, 7 bosses.
// Public surface mirrors NV_LABYRINTH so engine.js can treat every mode alike.
// =====================================================================
window.NV_SUBTERRA = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const DIR   = window.NV_DIRECTOR;
  const FX    = window.NV_FX;

  const W = 540, H = 720, T = 36;
  const COLS = 31, ROWS = 46;
  const WORLD_W = COLS * T, WORLD_H = ROWS * T;
  const TAU = Math.PI * 2;

  // Tile types
  const EMPTY = 0, SOIL = 1, ROCK = 2, HARD = 3, BED = 4, LAVA = 5, GEM = 6, COOL = 7, CACHE = 8, GATE = 9;
  const DIG_TIME = [0, 0.17, 0.36, 0.68, 0, 0, 0.22, 0.17, 0.22, 0];
  const DIG_HEAT = [0, 3.2, 7.5, 14, 0, 0, 3, 0, 3, 0];

  // Boss arena: exactly one screen wide, below the gate row
  const GATE_R = 31, GATE_C = 15;
  const A_C0 = 8, A_C1 = 22, A_R0 = 32, A_R1 = 43;
  const AX0 = A_C0 * T, AX1 = (A_C1 + 1) * T, AY0 = A_R0 * T, AY1 = (A_R1 + 1) * T;

  // Directions: 0=none 1=R 2=L 3=U 4=D
  const DX = [0, 1, -1, 0, 0], DY = [0, 0, 0, -1, 1], OPP = [0, 2, 1, 4, 3];

  const THEMES = {
    cryo:    { name: 'FROZEN STRATA',     soil: ['#24506e', '#1d4260', '#183651', '#132b43'], edge: '#66f0ff', bg: '#050d18', rock: '#7fa9c9', hard: '#2a3f66', glow: '102,240,255' },
    acid:    { name: 'BURIED BOG',        soil: ['#4a3b1e', '#3d3520', '#2f2f1d', '#24271a'], edge: '#7dff2b', bg: '#0a0c06', rock: '#8c8468', hard: '#3a3f2c', glow: '125,255,43' },
    forge:   { name: 'MOLTEN MANTLE',     soil: ['#5a2a1c', '#4a2018', '#3b1815', '#2c1113'], edge: '#ff7a1a', bg: '#0f0506', rock: '#96786c', hard: '#43282a', glow: '255,122,26' },
    void:    { name: 'LIGHTLESS DEEP',    soil: ['#33244f', '#2a1d44', '#211638', '#18102b'], edge: '#a855ff', bg: '#06030d', rock: '#7d72a0', hard: '#33285a', glow: '168,85,255' },
    cyber:   { name: 'CONDUIT CRUST',     soil: ['#16405a', '#143450', '#122946', '#101f3b'], edge: '#00ffdd', bg: '#040a14', rock: '#7b9cb8', hard: '#23395f', glow: '0,255,221' },
    citadel: { name: 'MEMORY CORE VAULT', soil: ['#54295a', '#45214e', '#361a42', '#281335'], edge: '#ff44ee', bg: '#0c0410', rock: '#a687b0', hard: '#4a2b5c', glow: '255,68,238' }
  };
  const THEME_ORDER = ['cryo', 'acid', 'forge', 'void', 'forge', 'acid', 'citadel'];
  const GEMS = [
    { id: 'aqua',  name: 'Aquaglow',  col: '#00ffdd', val: 14 },
    { id: 'amber', name: 'Amberite',  col: '#ffd447', val: 18 },
    { id: 'rose',  name: 'Rosevault', col: '#ff44ee', val: 24 },
    { id: 'echo',  name: 'Echostone', col: '#ffffff', val: 40 }
  ];

  // ---------------- STATE ----------------
  const grid = new Uint8Array(COLS * ROWS), gemKind = new Uint8Array(COLS * ROWS);
  const seen = new Uint8Array(COLS * ROWS), dist = new Int16Array(COLS * ROWS);
  const bfsQ = new Int16Array(COLS * ROWS);

  let active = false, paused = false, godMode = false;
  let depth = 1, t = 0, shake = 0, camX = 0, camY = 0;
  let theme = THEMES.cryo, opts = {}, bossSpec = null;
  let base = {}, run = {}, rig = null;
  let score = 0, credits = 0, gems = 0, quota = 0, gemsRun = 0, kills = 0, bossesSlain = 0, regenCnt = 0;
  let gateOpen = false, arena = false, bossDead = false, lift = null, bfsT = 0, boulderT = 0;
  let mobs = [], boulders = [], waves = [], shots = [], parts = [], pops = [], rings = [], drops = [];
  let boss = null, trail = [], trailT = 0, slowT = 0, rushT = 0, condT = 0, vents = [];

  const p = {
    x: 0, y: 0, c: 15, r: 1, fx: 0, fy: 0, tx: 0, ty: 0, moving: 0, moveDur: 0.13, digging: 0, digDur: 0, digC: 0, digR: 0,
    dir: 4, hp: 4, maxHp: 4, shields: 0, inv: 0, heat: 0, overheat: false, waveCd: 0, sonarCd: 0, dashCd: 0, dashLeft: 0, dashHit: false,
    chill: 0, coolant: 0, reveal: 0
  };

  const idx = (c, r) => r * COLS + c;
  const tile = (c, r) => (c < 0 || r < 0 || c >= COLS || r >= ROWS) ? BED : grid[r * COLS + c];
  const fx = (k) => (base[k] || 0) + (run[k] || 0) + ((rig && rig.fx && rig.fx[k]) || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const cx = (c) => (c + 0.5) * T;
  const boulderAt = (c, r) => boulders.find(b => b.c === c && b.r === r && b.st !== 'fall');
  const inArena = (c, r) => c >= A_C0 && c <= A_C1 && r >= A_R0 && r <= A_R1;

  function pop(x, y, text, col = '#ffd447') { if (pops.length > 20) pops.shift(); pops.push({ x, y, text, col, life: 1.05 }); }
  function burst(x, y, cols, n = 10, sp = 150) {
    for (let i = 0; i < n; i++) {
      if (parts.length > 170) parts.shift();
      const a = Math.random() * TAU, s = sp * (0.3 + Math.random() * 0.7);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, col: cols[(Math.random() * cols.length) | 0], life: rnd(0.22, 0.5), sz: rnd(2, 5) });
    }
  }
  function earn(v) {
    const amt = Math.max(1, Math.round(v * (1 + fx('subLoot') + (base.credit || 0) + (DIR.has('goldvein') ? 1 : 0))));
    credits += amt; STORE.addCredits(amt);
    const el = document.getElementById('cs-val'); if (el) el.textContent = STORE.get().credits.toLocaleString();
    return amt;
  }

  // ---------------- WORLD GENERATION ----------------
  function vein(c, r, type, len) {
    const k = (Math.random() * (r > 22 ? 4 : 3)) | 0;
    for (let i = 0; i < len; i++) {
      if (c > 0 && c < COLS - 1 && r > 2 && r < GATE_R - 1) {
        const g = grid[idx(c, r)];
        if (g >= SOIL && g <= HARD) { grid[idx(c, r)] = type; gemKind[idx(c, r)] = k; }
      }
      if (Math.random() < 0.5) c += Math.random() < 0.5 ? 1 : -1; else r += Math.random() < 0.5 ? 1 : -1;
    }
  }

  function generate() {
    vents = []; condT = 7; slowT = 0; rushT = 0;
    mobs = []; boulders = []; waves = []; shots = []; parts = []; pops = []; rings = []; drops = []; trail = [];
    gateOpen = false; arena = false; bossDead = false; lift = null; boss = null; gems = 0; bfsT = 0; boulderT = 5;
    seen.fill(0); gemKind.fill(0);

    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let v = BED;
      if (r === 0) v = BED;
      else if (r === 1) v = (c === 0 || c === COLS - 1) ? BED : EMPTY;
      else if (r < GATE_R) {
        if (c === 0 || c === COLS - 1) v = BED;
        else {
          const f = r / GATE_R, x = Math.random();
          v = x < 0.02 + f * 0.13 ? HARD : (x < 0.10 + f * 0.26 ? ROCK : SOIL);
        }
      } else if (inArena(c, r)) v = EMPTY;
      grid[idx(c, r)] = v;
    }
    // Arena cover: small soil clumps the player can hide behind
    for (const [c, r] of [[11, 36], [19, 36], [15, 39], [10, 41], [20, 41]]) {
      for (const [dc, dr] of [[0, 0], [1, 0], [0, 1]]) if (inArena(c + dc, r + dr)) grid[idx(c + dc, r + dr)] = SOIL;
    }
    grid[idx(GATE_C, GATE_R)] = GATE;
    for (let c = 1; c < COLS - 1; c++) seen[idx(c, 1)] = 1;

    // Entry shaft
    for (let r = 2; r <= 4; r++) grid[idx(15, r)] = EMPTY;

    // Gems (roughly double the quota so routes stay a choice), coolant, lava
    quota = Math.max(4, Math.round((opts.gemQuota || (6 + Math.min(6, depth))) * (1 - Math.min(0.5, fx('subQuota')))));
    let guard = 0;
    const countGems = () => { let n = 0; for (let i = 0; i < grid.length; i++) if (grid[i] === GEM) n++; return n; };
    while (countGems() < quota * 2 + 2 && guard++ < 200) vein(2 + (Math.random() * (COLS - 4) | 0), 6 + (Math.random() * (GATE_R - 9) | 0), GEM, 1 + (Math.random() * 2 | 0));
    for (let i = 0; i < 9; i++) vein(2 + (Math.random() * (COLS - 4) | 0), 6 + (Math.random() * (GATE_R - 9) | 0), COOL, 1);
    const lavaVeins = (theme === THEMES.forge ? 9 : 3) + Math.min(5, depth);
    for (let i = 0; i < lavaVeins; i++) vein(2 + (Math.random() * (COLS - 4) | 0), 12 + (Math.random() * (GATE_R - 15) | 0), LAVA, 2 + (Math.random() * 3 | 0));
    for (const [c, r] of [[5, 9], [25, 15], [8, 24]]) grid[idx(c, r)] = CACHE;

    // Monster pockets
    const n = Math.min(16, 5 + depth + (DIR.has('goldvein') || DIR.has('infested') ? 3 : 0));
    for (let i = 0; i < n; i++) {
      const r = 6 + Math.floor((i / n) * (GATE_R - 10)) + (Math.random() * 2 | 0);
      const c = 3 + (Math.random() * (COLS - 8) | 0);
      for (let k = 0; k < 4; k++) if (c + k < COLS - 1 && grid[idx(c + k, r)] !== CACHE) grid[idx(c + k, r)] = EMPTY;
      const kind = i % 3 === 2 ? 'wraith' : (i % 3 === 1 && depth + r / 10 > 2 ? 'spitter' : 'burrower');
      spawnMob((DIR.has('infested') ? i % 3 !== 0 : depth >= 2 && i % 5 === 4) ? 'bomber' : kind, c + 1, r);
      if (DIR.has('gas') || (depth >= 3 && i % 5 === 0)) vents.push({ x: cx(c + 2), y: cx(r) });
    }
    // Boulders need solid ground beneath them
    for (let i = 0; i < 60 && boulders.length < 13; i++) {
      const c = 2 + (Math.random() * (COLS - 4) | 0), r = 4 + (Math.random() * (GATE_R - 8) | 0);
      const u = tile(c, r + 1);
      if (tile(c, r) === SOIL && u >= SOIL && u <= HARD && c !== 15 && !boulderAt(c, r)) { grid[idx(c, r)] = EMPTY; boulders.push({ c, r, x: cx(c), y: cx(r), st: 'rest', tm: 0, vy: 0, crush: 0 }); }
    }

    Object.assign(p, { c: 15, r: 1, x: cx(15), y: cx(1), moving: 0, digging: 0, dir: 4, inv: 1.6, heat: 0, overheat: false, waveCd: 0, sonarCd: 0, dashCd: 0, dashLeft: 0, chill: 0, coolant: 0, reveal: 0 });
    camX = clamp(p.x - W / 2, 0, WORLD_W - W); camY = 0;
    light();
  }

  function spawnMob(kind, c, r) {
    const hp = (kind === 'burrower' ? 2 : 3) + Math.floor(depth / 3);
    mobs.push({ kind, c, r, x: cx(c), y: cx(r), fx: cx(c), fy: cx(r), nc: c, nr: r, k: 1, dir: 1, hp, maxHp: hp, stun: 0, reveal: 0, cd: rnd(1.5, 3), aim: 0, step: (kind === 'burrower' ? 0.30 : kind === 'bomber' ? 0.36 : kind === 'spitter' ? 0.42 : 0.62) * Math.max(0.68, 1 - depth * 0.025) });
  }

  // ---------------- START / FINISH ----------------
  function start(o) {
    opts = o || {};
    active = true; paused = false; t = 0; shake = 0;
    depth = opts.depth || 1;
    base = STORE.getSkillTreeBonuses('subterra'); run = {};
    const list = (CFG.SUBTERRA && CFG.SUBTERRA.rigs) || [];
    rig = list.find(r => r.id === STORE.get().equippedRig) || list[0] || { hp: 4, drill: 1, speed: 1, cool: 1, sprite: 'subterra/rig_mole', fx: {} };
    p.maxHp = rig.hp + fx('subHp') + (base.maxHp || 0); p.hp = p.maxHp;
    p.shields = fx('subShield') + (base.addShield || 0) + (opts.bonusShield || 0);
    score = 0; credits = 0; gemsRun = 0; kills = 0; bossesSlain = 0; regenCnt = 0;
    setupFloor();
    AUDIO.playSfx('drill_rumble', 0.9);
    if ((opts.startDraft || (!opts.single && fx('subStartDraft') > 0)) && opts.onDraft) draft('EXCAVATION PREP // CHOOSE A SUBTERRA POWER');
  }
  function setupFloor() {
    const bosses = (CFG.SUBTERRA && CFG.SUBTERRA.bosses) || [];
    bossSpec = opts.bossId ? bosses.find(b => b.id === opts.bossId) : null;
    if (!bossSpec) bossSpec = bosses[(depth - 1) % Math.max(1, bosses.length)];
    theme = THEMES[opts.biome] || THEMES[THEME_ORDER[(depth - 1) % THEME_ORDER.length]];
    generate();
    AUDIO.playBgm('bgm_subterra', 1.1);
  }
  function stop() { active = false; }

  function finish(victory) {
    if (!active) return;
    active = false;
    const d = STORE.get();
    if (score > d.highScore) d.highScore = score;
    if (victory && opts.single) d.stats.subterraClears = (d.stats.subterraClears || 0) + 1;
    const xp = Math.round(score / 22 + kills * 12 + bossesSlain * 280);
    const rankResult = STORE.addXp(xp); STORE.save();
    if (opts.onFinish) opts.onFinish({ victory, isSubterra: true, score, creditsEarned: credits, xpEarned: xp, depth, gems: gemsRun, kills, bossesSlain, rankResult });
  }

  function draft(title) {
    if (!opts.onDraft) return;
    paused = true; AUDIO.playSfx('draft', 0.85);
    const pool = [...((CFG.SUBTERRA && CFG.SUBTERRA.powerups) || [])], picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
    opts.onDraft(title, picks, (ch) => {
      if (ch && ch.fx) for (const [k, v] of Object.entries(ch.fx)) {
        if (k === 'addShieldNow') p.shields = Math.min(8, p.shields + v);
        else if (k === 'addHeal') p.hp = Math.min(p.maxHp, p.hp + v);
        else { run[k] = (run[k] || 0) + v; if (k === 'subHp') { p.maxHp += v; p.hp += v; } }
      }
      if (ch) { AUDIO.playSfx('buy', 0.9); pop(p.x, p.y - 22, `${ch.icon} ${ch.name}!`, ch.color); }
      paused = false;
    });
  }

  // ---------------- COMBAT ----------------
  function hurt(n = 1) {
    if (godMode || p.inv > 0 || p.dashLeft > 0 || bossDead) return;
    if (p.shields > 0) { p.shields--; p.inv = 1.2; AUDIO.playSfx('shield', 0.9); pop(p.x, p.y - 20, 'SHIELD!', '#38e8ff'); burst(p.x, p.y, ['#38e8ff', '#fff'], 12); return; }
    DIR.hit(); p.hp -= n; p.inv = arena ? 2.2 : 1.6; shake = 0.35;
    AUDIO.playSfx('player_die', 0.8); burst(p.x, p.y, ['#ff3355', '#ffd447', '#fff'], 18, 200);
    if (p.hp <= 0) finish(false);
  }

  function killMob(m, how) {
    if (m.dead) return;
    m.dead = true; kills++; { const d = STORE.get(); d.stats.totalKills = (d.stats.totalKills || 0) + 1; } regenCnt++; DIR.style(how === 'crush' ? 62 : (how === 'boom' ? 40 : 26));
    const pts = how === 'crush' ? 1200 : 350;
    score += pts; earn(how === 'crush' ? 14 : 6);
    AUDIO.playSfx('kill', 0.7); burst(m.x, m.y, ['#ff3355', '#a855ff', '#ffd447'], 14);
    pop(m.x, m.y - 12, how === 'crush' ? `CRUSHED! +${pts}` : `+${pts}`, how === 'crush' ? '#ffd447' : '#fff');
    const heal = fx('subRegen');
    if (heal > 0 && regenCnt >= heal) { regenCnt = 0; if (p.hp < p.maxHp) { p.hp++; pop(p.x, p.y - 26, '+1 HP', '#44ff66'); } }
  }
  function hitMob(m, dmg, stun) { m.hp -= dmg; m.stun = Math.max(m.stun, stun * (fx('subStun') ? 2 : 1)); m.reveal = 1.5; AUDIO.playSfx('hit', 0.5); if (m.hp <= 0) killMob(m, 'wave'); }

  // Snap to a lined-up target so you can dodge one way and still fire the other
  function waveDir(range) {
    const cand = []; const reach = arena ? range * 1.9 : range;
    if (boss && !boss.dead) { if (boss.id !== 'gloom' || boss.reveal > 0) cand.push([boss.x, boss.y, 40]); for (const n of boss.nodes) if (n.hp > 0) cand.push([n.x, n.y, 24]); if (boss.id === 'leviathan') for (let i = 0; i < segCount(); i++) cand.push([boss.segs[i].x, boss.segs[i].y, 24]); }
    else for (const m of mobs) if (m.reveal > 0 || Math.hypot(m.x - p.x, m.y - p.y) < (4 + fx('subLight')) * T) cand.push([m.x, m.y, 20]);
    let best = p.dir || 1, bd = 1e9;
    for (const [x, y, tol] of cand) {
      const dx = x - p.x, dy = y - p.y; let k = 0;
      if (Math.abs(dy) < tol) k = dx > 0 ? 1 : 2; else if (Math.abs(dx) < tol) k = dy > 0 ? 4 : 3; if (!k) continue;
      const d = Math.abs(dx) + Math.abs(dy); if (d > reach || d >= bd) continue;
      let clear = true; for (let c = p.c + DX[k], r = p.r + DY[k], s = T; s < d - 20 && clear; s += T, c += DX[k], r += DY[k]) if (tile(c, r) !== EMPTY && tile(c, r) !== LAVA) clear = false;
      if (clear) { bd = d; best = k; }
    }
    return best;
  }

  function pressureWave() {
    if (p.waveCd > 0) return;
    p.waveCd = 0.36 / (1 + fx('subWaveRof') + (base.rof || 0));
    AUDIO.playSfx('pressure_wave', 0.6);
    const dmg = (1 + fx('subWave') + (base.dmg || 0));
    const range = (4 + fx('subWaveRange')) * T, d = waveDir(range);
    const fire = (dd) => waves.push({ x: p.x, y: p.y, d: dd, left: arena ? range * 1.9 : range, dmg, cool: false });
    fire(d); if (fx('subTwin') > 0) fire(OPP[d]);
    if (p.coolant > 0) { p.coolant--; waves[waves.length - 1].cool = true; }
  }

  function sonar() {
    if (p.sonarCd > 0) return;
    const inGloom = boss && !bossDead && boss.id === 'gloom';
    p.sonarCd = Math.max(1.6, (inGloom ? 4.2 : 6.5) * (1 - Math.min(0.65, fx('subSonar') + (base.skillCdr || 0))));
    AUDIO.playSfx('sonar', 0.8);
    const R = 9 + fx('subSonarR');
    rings.push({ x: p.x, y: p.y, r: 0, max: R * T, col: theme.glow });
    const pc = Math.floor(p.x / T), pr = Math.floor(p.y / T);
    for (let r = Math.max(0, pr - R); r <= Math.min(ROWS - 1, pr + R); r++) for (let c = Math.max(0, pc - R); c <= Math.min(COLS - 1, pc + R); c++)
      if ((c - pc) ** 2 + (r - pr) ** 2 <= R * R) seen[idx(c, r)] = 1;
    for (const m of mobs) if (Math.hypot(m.x - p.x, m.y - p.y) < R * T) m.reveal = 5;
    if (boss && inGloom) { boss.reveal = 3.4; pop(boss.x, boss.y - 40, 'EXPOSED BY SONAR!', '#00ffdd'); }
  }

  function overclock() {
    if (p.dashCd > 0 || p.dashLeft > 0 || !p.dir) return;
    p.dashCd = Math.max(1.6, 4.6 * (1 - Math.min(0.6, fx('subDashCdr'))));
    p.dashLeft = 4 + fx('subDashLen'); p.dashHit = false; p.digging = 0;
    if (!fx('subDashCool')) p.heat = Math.min(99, p.heat + 18);
    AUDIO.playSfx('rover_dash', 0.85); shake = Math.max(shake, 0.12);
  }

  // dmg after armor; returns true if it counted as a clean hit
  function hurtBoss(dmg, src) {
    const b = boss; if (!b || b.dead || b.intro > 0) return;
    let m = 1 + fx('subBossDmg') + (base.bossDmg || 0);
    const open = isExposed(b);
    if (src === 'boulder') m *= 1;
    else if (!open) m *= b.id === 'memory' ? 0 : 0.45;
    else if (b.id === 'memory') m *= 1.6; // short windows between tether hunts should feel decisive
    if (m === 0) { if (b.tinkT <= 0) { b.tinkT = 0.5; pop(b.x, b.y - 44, 'SEVER THE TETHERS!', '#ff44ee'); AUDIO.playSfx('shield', 0.4); } return; }
    DIR.style(open ? Math.min(9, dmg * m * 3) : 0.5); b.hp -= dmg * m; b.flash = 0.09; AUDIO.playSfx(open ? 'boss_hit' : 'hit', 0.5);
    if (!open && src === 'wave' && b.tinkT <= 0) { b.tinkT = 0.7; pop(b.x, b.y - 44, 'ARMORED', '#8fa4ce'); }
    if (b.hp <= 0) bossDown();
  }
  function isExposed(b) {
    if (b.id === 'gloom') return b.reveal > 0;
    if (b.id === 'leviathan') return true;
    if (b.id === 'memory') return b.exposed > 0 && b.nodes.every(n => n.hp <= 0);
    return b.exposed > 0;
  }

  function bossDown() {
    if (boss.dead) return;
    DIR.style(160); FX.bossDown(boss.x - camX, boss.y - camY, bossSpec.color); boss.dead = true; bossDead = true; bossesSlain++; shots = []; drops = []; mobs = [];
    for (let r = A_R1 - 4; r <= A_R1; r++) for (let c = A_C0; c <= A_C1; c++) if (tile(c, r) === LAVA) grid[idx(c, r)] = EMPTY;
    score += 9000 + depth * 2500; earn(bossSpec.bounty); shake = 0.9;
    const d = STORE.get(); d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1;
    if (!opts.single) d.stats.subterraClears = (d.stats.subterraClears || 0) + 1;
    STORE.save();
    AUDIO.playSfx('boss_boom', 1.0); AUDIO.playSfx('rock_fall', 0.8);
    burst(boss.x, boss.y, [bossSpec.color, '#ffd447', '#fff'], 50, 300);
    const lc = Math.abs(p.c - 15) < 2 ? 12 : 15;
    for (let r = 36; r <= 38; r++) for (let c = lc - 1; c <= lc + 1; c++) if (grid[idx(c, r)] !== BED) grid[idx(c, r)] = EMPTY;
    boulders = boulders.filter(b => !(inArena(b.c, b.r)));
    lift = { x: cx(lc), y: cx(37) };
    pop(lift.x, lift.y - 30, '★ BOSS SHATTERED — RIDE THE LIFT! ★', '#44ff66');
  }

  function openGate() {
    gateOpen = true; grid[idx(GATE_C, GATE_R)] = EMPTY; seen[idx(GATE_C, GATE_R)] = 1;
    AUDIO.playSfx('victory', 0.9); pop(p.x, p.y - 26, '🔓 CORE GATE OPEN — DIG DOWN!', '#ffd447');
  }

  function enterArena() {
    arena = true; grid[idx(GATE_C, GATE_R)] = BED; mobs = []; boulders = boulders.filter(b => b.r < GATE_R);
    p.r = Math.max(p.r, A_R0 + 1); p.c = clamp(p.c, A_C0, A_C1); p.x = cx(p.c); p.y = cx(p.r); p.moving = 0; p.digging = 0; p.inv = 1.8; p.dashLeft = 0; p.heat = 0; p.hp = Math.min(p.maxHp, p.hp + 2);
    grid[idx(p.c, p.r)] = EMPTY; seen.fill(1);
    const hp = Math.round(bossSpec.hp * (1 + (depth - 1) * 0.07) * (opts.hpMult || 1) * (1 + (STORE.get().ascension || 0) * 0.12));
    boss = { id: bossSpec.id, x: cx(15), y: cx(40), hp, maxHp: hp, intro: 1.5, st: 'idle', tm: 1.2, cd: 2, exposed: 0, reveal: 0, flash: 0, tinkT: 0, ang: 0, vx: 0, vy: 0, dir: 1, line: null, ring: null, dead: false, R: 34, phase: 1, segs: [], hist: [], nodes: [], cy: 0, coldT: 3 };
    if (boss.id === 'crusher') { boss.y = AY0 + 60; boss.st = 'track'; boss.tm = 2; }
    if (boss.id === 'leviathan') { boss.R = 26; for (let i = 0; i < 9; i++) boss.segs.push({ x: boss.x, y: boss.y + i * 4 }); }
    if (boss.id === 'memory') {
      boss.R = 32; boss.y = cx(37); boss.x = cx(15);
      for (const [c, r] of [[9, 33], [21, 33], [9, 42], [21, 42]]) { grid[idx(c, r)] = EMPTY; boss.nodes.push({ x: cx(c), y: cx(r), hp: 3, max: 3 }); }
    }
    boss.intro = 2.1; p.inv = 2.6; vents = []; FX.bossCard({ name: bossSpec.name, sub: bossSpec.challenge, color: bossSpec.color, sprite: bossSpec.sprite });
    AUDIO.playSfx('boss_warn', 1.0); AUDIO.playBgm('bgm_subterra_boss', 1.1);
    ceilingRocks();
  }
  function ceilingRocks() {
    for (const c of [10, 13, 17, 20]) if (!boulders.some(b => b.c === c && b.r === A_R0) && !(p.c === c && p.r <= A_R0 + 1)) boulders.push({ c, r: A_R0, x: cx(c), y: cx(A_R0), st: 'hang', tm: 0, vy: 0, crush: 0 });
  }

  // ---------------- PLAYER MOVEMENT ----------------
  const DIGGABLE = (v) => v >= SOIL && v <= HARD || v === GEM || v === COOL || v === CACHE;

  function collect(v, c, r) {
    const x = cx(c), y = cx(r);
    if (v === GEM) {
      const g = GEMS[gemKind[idx(c, r)]] || GEMS[0];
      DIR.style(17); FX.shock(x - camX, y - camY, g.col, 46, 0.3); gems++; gemsRun++; score += g.val * 12; const got = earn(g.val);
      const d = STORE.get(); d.stats.gemsDug = (d.stats.gemsDug || 0) + 1;
      if (!d.gemVault) d.gemVault = {}; d.gemVault[g.id] = (d.gemVault[g.id] || 0) + 1;
      AUDIO.playSfx('gem', 0.8); burst(x, y, [g.col, '#fff'], 12); pop(x, y - 14, `${g.name} +${got}✦`, g.col);
      if (!gateOpen && gems >= quota) openGate();
    } else if (v === COOL) {
      p.heat = 0; p.overheat = false; AUDIO.playSfx('cryo', 0.7); burst(x, y, ['#66f0ff', '#fff'], 12); pop(x, y - 14, 'COOLANT!', '#66f0ff');
    } else if (v === CACHE) draft('BURIED CACHE // CHOOSE A SUBTERRA POWER');
  }
  function carve(c, r) {
    const v = tile(c, r); if (!DIGGABLE(v)) return;
    grid[idx(c, r)] = EMPTY; seen[idx(c, r)] = 1;
    burst(cx(c), cx(r), [theme.soil[1], theme.rock], 5, 90);
    collect(v, c, r);
  }
  function magnet() {
    const m = Math.min(2, fx('subMagnet')); if (!m) return;
    for (let r = p.r - m; r <= p.r + m; r++) for (let c = p.c - m; c <= p.c + m; c++) if (tile(c, r) === GEM) { grid[idx(c, r)] = SOIL; collect(GEM, c, r); }
  }
  function light() {
    const R = 4 + fx('subLight');
    for (let r = Math.max(0, p.r - R); r <= Math.min(ROWS - 1, p.r + R); r++) for (let c = Math.max(0, p.c - R); c <= Math.min(COLS - 1, p.c + R); c++)
      if ((c - p.c) ** 2 + (r - p.r) ** 2 <= R * R) seen[idx(c, r)] = 1;
  }
  function beginStep(c, r, dur) { p.fx = p.x; p.fy = p.y; p.c = c; p.r = r; p.tx = cx(c); p.ty = cx(r); p.moving = dur; p.moveDur = dur; }
  function arrived() {
    p.x = p.tx; p.y = p.ty; light(); magnet();
    if (tile(p.c, p.r) === LAVA) { grid[idx(p.c, p.r)] = EMPTY; if (!fx('subLava')) hurt(1); }
    if (!arena && gateOpen && p.r > GATE_R) enterArena();
  }

  function movePlayer(dt, want) {
    if (p.moving > 0) {
      p.moving -= dt; const k = clamp(1 - p.moving / p.moveDur, 0, 1);
      p.x = p.fx + (p.tx - p.fx) * k; p.y = p.fy + (p.ty - p.fy) * k;
      if (p.moving > 0) return;
      arrived(); if (!active) return;
    }
    if (p.dashLeft > 0) {
      const c = p.c + DX[p.dir], r = p.r + DY[p.dir], v = tile(c, r), bl = boulderAt(c, r);
      if (v === BED || v === GATE) { p.dashLeft = 0; p.inv = Math.max(p.inv, 0.35); return; }
      if (bl) { boulders.splice(boulders.indexOf(bl), 1); burst(bl.x, bl.y, ['#a9b4d0', '#5b6480'], 12); AUDIO.playSfx('bunker_break', 0.6); }
      carve(c, r); if (tile(c, r) === LAVA) grid[idx(c, r)] = EMPTY;
      p.dashLeft--; if (p.dashLeft === 0) p.inv = Math.max(p.inv, 0.35);
      beginStep(c, r, 0.05); return;
    }
    if (!want) { p.digging = 0; return; }
    if (want !== p.dir) { p.dir = want; p.digging = 0; }
    const c = p.c + DX[want], r = p.r + DY[want], v = tile(c, r);
    const slow = p.chill > 0 ? 1.9 : 1;
    if (v === BED || v === GATE || boulderAt(c, r)) { p.digging = 0; return; }
    if (v === EMPTY || v === LAVA) { beginStep(c, r, 0.14 * slow / (rig.speed * (rushT > 0 ? 1.6 : 1) * (1 + fx('subSpd') + (base.speed || 0)))); return; }
    if (p.overheat) { p.digging = 0; return; }
    if (p.digging <= 0 || p.digC !== c || p.digR !== r) { p.digC = c; p.digR = r; p.digDur = DIG_TIME[v] * (DIR.has('permafrost') ? 1.25 : 1) * slow / (rig.drill * (1 + fx('subDrill'))); p.digging = p.digDur; }
    p.digging -= dt;
    if (Math.random() < dt * 30) burst(p.x + DX[want] * 18, p.y + DY[want] * 18, [theme.rock, '#ffd447'], 1, 80);
    if (p.digging <= 0) {
      p.heat += DIG_HEAT[v] * (DIR.has('permafrost') ? 0.5 : 1) * (1 - Math.min(0.75, fx('subHeat')));
      AUDIO.playSfx('dig', 0.5); carve(c, r);
      if (p.heat >= 100) { p.heat = 100; p.overheat = true; AUDIO.playSfx('overheat', 0.7); pop(p.x, p.y - 22, 'DRILL OVERHEATED!', '#ff5522'); }
      beginStep(c, r, 0.07 * slow);
    }
  }

  // ---------------- MONSTERS ----------------
  function flood() {
    dist.fill(-1); let h = 0, q = 0; const s = idx(p.c, p.r); dist[s] = 0; bfsQ[q++] = s;
    while (h < q) {
      const i = bfsQ[h++], c = i % COLS, r = (i / COLS) | 0, d = dist[i]; if (d > 40) break;
      for (let k = 1; k <= 4; k++) { const nc = c + DX[k], nr = r + DY[k]; if (tile(nc, nr) !== EMPTY) continue; const j = idx(nc, nr); if (dist[j] < 0) { dist[j] = d + 1; bfsQ[q++] = j; } }
    }
  }
  function mobStep(m) {
    const ghost = m.kind === 'wraith', opts2 = [];
    for (let k = 1; k <= 4; k++) {
      const c = m.c + DX[k], r = m.r + DY[k], v = tile(c, r);
      if (v === BED || v === GATE || v === LAVA || boulderAt(c, r) || (!ghost && v !== EMPTY)) continue;
      opts2.push(k);
    }
    if (!opts2.length) { m.k = 0; m.nc = m.c; m.nr = m.r; return; }
    let pick = 0;
    if (ghost) {
      const near = Math.hypot(p.c - m.c, p.r - m.r) < 13;
      if (near) pick = opts2.slice().sort((a, b) => ((m.c + DX[a] - p.c) ** 2 + (m.r + DY[a] - p.r) ** 2) - ((m.c + DX[b] - p.c) ** 2 + (m.r + DY[b] - p.r) ** 2))[0];
    } else {
      let bd = 999; for (const k of opts2) { const d = dist[idx(m.c + DX[k], m.r + DY[k])]; if (d >= 0 && d < bd) { bd = d; pick = k; } }
    }
    if (!pick || Math.random() < 0.12) { const f = opts2.filter(k => k !== OPP[m.dir]); const l = f.length ? f : opts2; pick = l[(Math.random() * l.length) | 0]; }
    m.dir = pick; m.nc = m.c + DX[pick]; m.nr = m.r + DY[pick]; m.fx = m.x; m.fy = m.y; m.k = 0;
  }
  function updateMobs(dt) {
    for (const m of mobs) {
      if (m.reveal > 0) m.reveal -= dt;
      if (m.stun > 0 && !(m.fuse > 0)) { m.stun -= dt; continue; }
      if (m.kind === 'bomber') { // lights its fuse near you, then opens a crater
        if (m.fuse > 0) { m.fuse -= dt; m.reveal = 1; if (m.fuse <= 0) { m.dead = true; explode(m.x, m.y, 2.3); if (!active) return; } continue; }
        if (Math.hypot(m.x - p.x, m.y - p.y) < 78) { m.fuse = 0.95; AUDIO.playSfx('overheat', 0.4); continue; }
      }
      if (Math.abs(m.r - p.r) > 16) continue;
      const slow = m.kind === 'wraith' && tile(m.c, m.r) === EMPTY ? 0.7 : 1;
      m.k += dt / (m.step * slow);
      if (m.k >= 1) { m.c = m.nc; m.r = m.nr; m.x = cx(m.c); m.y = cx(m.r); m.k = 1; if (m.aim <= 0) mobStep(m); }
      else { m.x = m.fx + (cx(m.nc) - m.fx) * m.k; m.y = m.fy + (cx(m.nr) - m.fy) * m.k; }
      if (m.kind === 'spitter') {
        if (m.aim > 0) { m.aim -= dt; if (m.aim <= 0) { AUDIO.playSfx('acid', 0.6); shots.push({ x: m.x, y: m.y, vx: DX[m.dir] * 260, vy: DY[m.dir] * 260, r: 8, life: 1.1, col: '#7dff2b' }); m.cd = rnd(2.2, 3.6); } }
        else if ((m.cd -= dt) <= 0 && (m.r === p.r || m.c === p.c) && Math.hypot(p.x - m.x, p.y - m.y) < 230) { m.dir = m.r === p.r ? (p.x > m.x ? 1 : 2) : (p.y > m.y ? 4 : 3); m.aim = 0.55; m.reveal = 1; }
      }
      if (Math.hypot(m.x - p.x, m.y - p.y) < 24) { if (p.dashLeft > 0) killMob(m, 'dash'); else hurt(1); }
    }
    for (let i = mobs.length - 1; i >= 0; i--) if (mobs[i].dead) mobs.splice(i, 1);
  }

  function explode(x, y, R) {
    AUDIO.playSfx('cluster', 0.9); AUDIO.playSfx('rock_fall', 0.6); shake = Math.max(shake, 0.4); burst(x, y, ['#ff7a1a', '#ffd447', '#fff', '#7dff2b'], 34, 320); FX.shock(x - camX, y - camY, '#ff9a3a', R * T * 1.2, 0.4);
    const c0 = Math.floor(x / T), r0 = Math.floor(y / T), n = Math.ceil(R);
    for (let r = r0 - n; r <= r0 + n; r++) for (let c = c0 - n; c <= c0 + n; c++) if ((c - c0) ** 2 + (r - r0) ** 2 <= R * R && (tile(c, r) === SOIL || tile(c, r) === ROCK || tile(c, r) === HARD)) { grid[idx(c, r)] = EMPTY; seen[idx(c, r)] = 1; }
    for (const m of mobs) if (!m.dead && Math.hypot(m.x - x, m.y - y) < R * T) killMob(m, 'boom');
    for (let i = vents.length - 1; i >= 0; i--) if (Math.hypot(vents[i].x - x, vents[i].y - y) < R * T) { const v = vents.splice(i, 1)[0]; if (v.x !== x || v.y !== y) v.t = 0.12, vents.push(v); }
    if (boss && !boss.dead && Math.hypot(boss.x - x, boss.y - y) < R * T + boss.R) hurtBoss(5, 'boulder');
    if (Math.hypot(p.x - x, p.y - y) < R * T * 0.72) hurt(1);
  }
  function updateCondition(dt) {
    if (slowT > 0) slowT -= dt; if (rushT > 0) { rushT -= dt; p.inv = Math.max(p.inv, 0.1); }
    for (const v of vents) if (v.t > 0 && (v.t -= dt) <= 0) { vents.splice(vents.indexOf(v), 1); explode(v.x, v.y, 2.6); break; }
    if (!active || !DIR.has('quake') || bossDead || (condT -= dt) > 0) return;
    condT = arena ? 8 : 9; shake = 0.7; AUDIO.playSfx('drill_rumble', 0.8); pop(p.x, p.y - 34, '≈ TREMOR! ≈', '#ff9a3a'); let n = 0;
    for (let i = 0; i < 90 && n < 4; i++) { const c = p.c + ((Math.random() * 15) | 0) - 7, r = p.r + ((Math.random() * 9) | 0) - 6; if (tile(c, r) === SOIL && tile(c, r + 1) === EMPTY && r > 2 && !(c === p.c && r === p.r - 1)) { grid[idx(c, r)] = EMPTY; seen[idx(c, r)] = 1; boulders.push({ c, r, x: cx(c), y: cx(r), st: 'wob', tm: 0.7 + Math.random() * 0.4, vy: 0, crush: 0 }); n++; } }
    if (arena) for (const b of boulders) if (b.st === 'hang' && Math.random() < 0.5) { b.st = 'wob'; b.tm = 0.8; }
  }
  const assist = {
    strike: (k) => { for (const m of mobs) if (Math.hypot(m.x - p.x, m.y - p.y) < 460) killMob(m, 'wave'); if (boss && !boss.dead && boss.intro <= 0) { for (const n of boss.nodes) if (n.hp > 0) { n.hp = 0; severed(n); break; } boss.exposed = Math.max(boss.exposed, boss.id === 'memory' ? boss.exposed : 1.5); boss.reveal = Math.max(boss.reveal, 2); hurtBoss(boss.maxHp * 0.1 * k, 'boulder'); } shake = 0.5; },
    clear: () => { shots = []; }, guard: (n) => { p.shields = Math.min(8, p.shields + n); p.hp = Math.min(p.maxHp, p.hp + 1); }, rush: (s) => { rushT = s; p.heat = 0; p.overheat = false; }, slow: (s) => { slowT = s; }
  };

  // ---------------- BOULDERS ----------------
  function updateBoulders(dt) {
    for (let i = boulders.length - 1; i >= 0; i--) {
      const b = boulders[i];
      if (b.st === 'rest' && tile(b.c, b.r + 1) === EMPTY && !boulderAt(b.c, b.r + 1) && !(p.c === b.c && p.r === b.r + 1)) { b.st = 'wob'; b.tm = 0.55; }
      else if (b.st === 'hang' && p.c === b.c && p.r < A_R0 + 7 && p.r > A_R0) { b.st = 'wob'; b.tm = 0.75; AUDIO.playSfx('dig', 0.5); }
      else if (b.st === 'wob' && (b.tm -= dt) <= 0) { b.st = 'fall'; b.vy = 120; AUDIO.playSfx('rock_fall', 0.6); }
      else if (b.st === 'fall') {
        b.vy = Math.min(560, b.vy + 900 * dt); b.y += b.vy * dt;
        for (const m of mobs) if (!m.dead && Math.abs(m.x - b.x) < 24 && Math.abs(m.y - b.y) < 24) { b.crush++; killMob(m, 'crush'); }
        if (Math.abs(p.x - b.x) < 22 && Math.abs(p.y - b.y) < 24 && !fx('subBoulderSafe')) hurt(1);
        let gone = false;
        if (boss && !boss.dead && bossHit(b.x, b.y, 16)) { hurtBoss(8 * (1 + fx('subBoulder')), 'boulder'); boss.exposed = Math.max(boss.exposed, 1.2); pop(b.x, b.y - 20, 'ROCKSLIDE!', '#ffd447'); gone = true; if (bossDead) return; } // bossDown() rebuilt the list
        const nr = Math.floor((b.y + T * 0.5) / T), v = tile(b.c, nr);
        if (v === LAVA) { gone = true; } else if (v !== EMPTY) gone = true;
        if (gone) { burst(b.x, b.y, ['#a9b4d0', '#5b6480', '#2f3650'], 16, 170); shake = Math.max(shake, 0.12); boulders.splice(i, 1); }
      }
    }
    if (arena && !bossDead && (boulderT -= dt) <= 0) { boulderT = 7; ceilingRocks(); }
  }

  // ---------------- WAVES & SHOTS ----------------
  function updateWaves(dt) {
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i], s = 640 * dt; w.x += DX[w.d] * s; w.y += DY[w.d] * s; w.left -= s;
      let dead = w.left <= 0; const c = Math.floor(w.x / T), r = Math.floor(w.y / T);
      const bl = boulders.find(b => b.st !== 'fall' && Math.abs(b.x - w.x) < 20 && Math.abs(b.y - w.y) < 20);
      if (bl) { if (bl.st !== 'wob') { bl.st = 'wob'; bl.tm = 0.25; } dead = true; }
      const gv = vents.find(q => Math.abs(q.x - w.x) < 20 && Math.abs(q.y - w.y) < 20); if (gv && !dead) { dead = true; if (!gv.t) gv.t = 0.01; }
      const v = tile(c, r); if (!dead && v !== EMPTY && v !== LAVA) { dead = true; burst(w.x, w.y, [theme.rock], 4, 80); }
      if (!dead) for (const m of mobs) if (!m.dead && Math.abs(m.x - w.x) < 22 && Math.abs(m.y - w.y) < 22) { hitMob(m, w.dmg, 0.55); dead = true; break; }
      if (!dead && boss && !boss.dead) {
        const nd = boss.nodes.find(n => n.hp > 0 && Math.hypot(n.x - w.x, n.y - w.y) < 24);
        if (nd) { dead = true; nd.hp -= w.dmg; AUDIO.playSfx('hit', 0.6); burst(nd.x, nd.y, ['#ff44ee', '#fff'], 6); if (nd.hp <= 0) severed(nd); }
        else if (bossHit(w.x, w.y, 10)) {
          dead = true; let dmg = w.dmg;
          if (w.cool && boss.id === 'magma') { boss.exposed = 5; dmg *= 4; pop(boss.x, boss.y - 50, 'ARMOR SHATTERED!', '#66f0ff'); burst(boss.x, boss.y, ['#66f0ff', '#fff'], 20); AUDIO.playSfx('boss_crack', 0.8); }
          if (boss.id === 'leviathan' && Math.hypot(boss.x - w.x, boss.y - w.y) < 34) dmg *= 0.35;
          hurtBoss(dmg, 'wave');
        }
      }
      if (dead) waves.splice(i, 1);
    }
  }
  function severed(nd) {
    AUDIO.playSfx('boss_crack', 0.8); burst(nd.x, nd.y, ['#ff44ee', '#ffd447', '#fff'], 22); pop(nd.x, nd.y - 18, 'TETHER SEVERED!', '#ff44ee');
    if (boss.nodes.every(n => n.hp <= 0)) { boss.exposed = 13; pop(boss.x, boss.y - 46, 'CORE EXPOSED — STRIKE!', '#44ff66'); AUDIO.playSfx('synergy', 0.9); }
  }
  function updateShots(dt) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.life -= dt; if (s.g) s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const v = tile(Math.floor(s.x / T), Math.floor(s.y / T));
      if (s.life <= 0 || (v !== EMPTY && v !== LAVA)) { shots.splice(i, 1); continue; }
      if (Math.hypot(s.x - p.x, s.y - p.y) < s.r + 11) { shots.splice(i, 1); if (s.chill) p.chill = 1.8; hurt(1); if (!active) return; }
    }
  }

  // ---------------- BOSSES ----------------
  function bossHit(x, y, pad) {
    const b = boss;
    if (Math.hypot(b.x - x, b.y - y) < b.R + pad) return true;
    if (b.id === 'leviathan') { const n = segCount(); for (let i = 0; i < n; i++) if (Math.hypot(b.segs[i].x - x, b.segs[i].y - y) < 17 + pad) return true; }
    return false;
  }
  const segCount = () => Math.max(1, Math.ceil(boss.hp / boss.maxHp * boss.segs.length));
  const shoot = (x, y, a, sp, o) => shots.push(Object.assign({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7, life: 3.2, col: bossSpec.color }, o));

  function bossGlide(dt, tx, ty, sp) {
    const b = boss, a = Math.atan2(ty - b.y, tx - b.x), d = Math.hypot(tx - b.x, ty - b.y);
    if (d > 4) { b.x += Math.cos(a) * Math.min(sp * dt, d); b.y += Math.sin(a) * Math.min(sp * dt, d); }
    b.x = clamp(b.x, AX0 + b.R, AX1 - b.R); b.y = clamp(b.y, AY0 + b.R, AY1 - b.R);
  }

  function updateBoss(dt) {
    const b = boss; if (!b || b.dead) return;
    if (b.flash > 0) b.flash -= dt; if (b.tinkT > 0) b.tinkT -= dt; if (b.exposed > 0) b.exposed -= dt; if (b.reveal > 0) b.reveal -= dt;
    if (b.intro > 0) { b.intro -= dt; return; }
    if (b.phase === 1 && b.hp < b.maxHp * 0.5) { b.phase = 2; AUDIO.playSfx('boss_warn', 0.9); shake = 0.4; pop(b.x, b.y - 50, 'PHASE 2!', '#ff1a3c'); drops.push({ x: cx(p.c < 15 ? 19 : 11), y: cx(38), life: 14, fix: 1 }); }
    const fast = b.phase === 2 ? 1.35 : 1, aim = Math.atan2(p.y - b.y, p.x - b.x);
    b.ang += dt; b.tm -= dt; b.cd -= dt;

    if (b.id === 'cryo') {
      bossGlide(dt, cx(15) + Math.sin(b.ang * 0.7) * 170, cx(37) + Math.sin(b.ang * 1.1) * 110, 90 * fast);
      if (b.ring) {
        const pr = b.ring.r; b.ring.r += 190 * dt; const d = Math.hypot(p.x - b.ring.x, p.y - b.ring.y);
        if (pr < d && b.ring.r >= d && p.dashLeft <= 0) { p.chill = 2.4; pop(p.x, p.y - 20, 'CHILLED!', '#66f0ff'); }
        if (b.ring.r > 420) b.ring = null;
      }
      if (b.tm <= 0) { b.tm = 4.2 / fast; b.ring = { x: b.x, y: b.y, r: 20 }; b.exposed = 3.0; AUDIO.playSfx('cryo', 0.9); pop(b.x, b.y - 44, 'ARMOR DOWN!', '#44ff66'); }
      if (b.cd <= 0) { b.cd = 1.7 / fast; for (let k = -1; k <= 1; k++) shoot(b.x, b.y, aim + k * 0.3, 190, { chill: 1, col: '#c8f6ff' }); }
    } else if (b.id === 'excavator') {
      if (b.st === 'idle') {
        bossGlide(dt, b.x, p.y, 120 * fast);
        if (b.tm <= 0) { b.st = 'aim'; b.tm = 0.95 / fast; b.dir = Math.abs(p.x - b.x) > Math.abs(p.y - b.y) ? (p.x > b.x ? 1 : 2) : (p.y > b.y ? 4 : 3); AUDIO.playSfx('drill_rumble', 0.7); }
      } else if (b.st === 'aim') { if (b.tm <= 0) b.st = 'charge'; }
      else if (b.st === 'charge') {
        b.x += DX[b.dir] * 440 * fast * dt; b.y += DY[b.dir] * 440 * fast * dt;
        for (let r = Math.floor((b.y - 26) / T); r <= Math.floor((b.y + 26) / T); r++) for (let c = Math.floor((b.x - 26) / T); c <= Math.floor((b.x + 26) / T); c++) if (inArena(c, r) && grid[idx(c, r)] === SOIL) { grid[idx(c, r)] = EMPTY; burst(cx(c), cx(r), [theme.rock], 5); }
        if (b.x < AX0 + b.R || b.x > AX1 - b.R || b.y < AY0 + b.R || b.y > AY1 - b.R) {
          b.x = clamp(b.x, AX0 + b.R, AX1 - b.R); b.y = clamp(b.y, AY0 + b.R, AY1 - b.R);
          b.st = 'stun'; b.tm = b.exposed = 2.8; shake = 0.4; AUDIO.playSfx('boss_crack', 0.8); pop(b.x, b.y - 44, 'STUNNED!', '#44ff66');
          if (b.phase === 2) for (let k = 0; k < 8; k++) shoot(b.x, b.y, k / 8 * TAU, 170, {});
        }
      } else if (b.tm <= 0) { b.st = 'idle'; b.tm = rnd(0.9, 1.5) / fast; }
    } else if (b.id === 'magma') {
      bossGlide(dt, cx(15) + Math.sin(b.ang * 0.6) * 180, cx(35) + Math.cos(b.ang * 0.9) * 40, 80 * fast);
      if (b.cd <= 0) { b.cd = 1.9 / fast; for (let k = 0; k < 3 + b.phase; k++) shoot(b.x, b.y, -Math.PI / 2 + rnd(-0.9, 0.9), rnd(120, 230), { g: 260, r: 8, col: '#ff7a1a', life: 4 }); }
      if (b.st !== 'lava' && b.tm <= 0) { b.st = 'warn'; b.st2 = 1.3; b.tm = 99; b.st = 'lava'; AUDIO.playSfx('meteor', 0.7); pop(cx(15), AY1 - 90, '⚠ LAVA RISING ⚠', '#ff7a1a'); }
      if (b.st === 'lava') {
        const was = b.st2; b.st2 -= dt; const h = b.phase + 1;
        const fill = (from, to) => { for (let r = A_R1 - h + 1; r <= A_R1; r++) for (let c = A_C0; c <= A_C1; c++) if (grid[idx(c, r)] === from) grid[idx(c, r)] = to; };
        if (was > 0 && b.st2 <= 0) fill(EMPTY, LAVA);
        if (b.st2 <= -3.2) { fill(LAVA, EMPTY); b.st = 'idle'; b.tm = 5.5; }
        if (b.st2 <= 0 && tile(p.c, p.r) === LAVA && !fx('subLava')) hurt(1);
      }
      if ((b.coldT -= dt) <= 0) { b.coldT = 6; if (drops.filter(d => !d.fix).length < 2) drops.push({ x: cx(A_C0 + 1 + (Math.random() * 13 | 0)), y: cx(A_R0 + 3 + (Math.random() * 4 | 0)), life: 11 }); }
    } else if (b.id === 'gloom') {
      if (b.st === 'idle') { bossGlide(dt, p.x + Math.cos(b.ang) * 170, p.y + Math.sin(b.ang) * 150, 150 * fast); if (b.tm <= 0) { b.st = 'aim'; b.tm = 0.85; AUDIO.playSfx('boss_warn', 0.35); } }
      else if (b.st === 'aim') { if (b.tm <= 0) { b.st = 'lunge'; b.tm = 0.75; b.vx = Math.cos(aim) * 350 * fast; b.vy = Math.sin(aim) * 350 * fast; } }
      else if (b.st === 'lunge') { b.x = clamp(b.x + b.vx * dt, AX0 + b.R, AX1 - b.R); b.y = clamp(b.y + b.vy * dt, AY0 + b.R, AY1 - b.R); if (b.tm <= 0) { b.st = 'idle'; b.tm = rnd(1.7, 2.5) / fast; } }
      if (b.phase === 2 && b.cd <= 0) { b.cd = 2.6; for (let k = 0; k < 6; k++) shoot(b.x, b.y, b.ang + k / 6 * TAU, 140, { col: '#a855ff' }); }
    } else if (b.id === 'crusher') {
      if (b.st === 'track') { bossGlide(dt, p.x, AY0 + 60, 190 * fast); if (b.tm <= 0) { b.st = 'aim'; b.tm = 0.8 / fast; AUDIO.playSfx('boss_warn', 0.4); } }
      else if (b.st === 'aim') { if (b.tm <= 0) { b.st = 'slam'; b.vy = 300; } }
      else if (b.st === 'slam') {
        b.vy += 2600 * dt; b.y += b.vy * dt;
        for (let c = Math.floor((b.x - 30) / T); c <= Math.floor((b.x + 30) / T); c++) { const r = Math.floor(b.y / T); if (inArena(c, r) && grid[idx(c, r)] === SOIL) { grid[idx(c, r)] = EMPTY; burst(cx(c), cx(r), [theme.rock], 4); } }
        if (b.y >= AY1 - b.R) {
          b.y = AY1 - b.R; b.st = 'stun'; b.tm = b.exposed = 3.0; shake = 0.6; AUDIO.playSfx('rock_fall', 1.0); pop(b.x, b.y - 50, 'PISTONS EXPOSED!', '#44ff66');
          for (const s of [-1, 1]) for (let k = 0; k < b.phase + 1; k++) shots.push({ x: b.x + s * 40, y: AY1 - 14 - k * 30, vx: s * (250 + k * 45), vy: 0, r: 10, life: 2.4, col: '#ff9a3a' });
          for (let k = 0; k < b.phase * 2; k++) { const c = A_C0 + (Math.random() * 15 | 0); if (!boulders.some(q => q.c === c && q.r === A_R0)) boulders.push({ c, r: A_R0, x: cx(c), y: cx(A_R0), st: 'wob', tm: rnd(0.5, 1.2), vy: 0, crush: 0 }); }
        }
      } else if (b.st === 'stun') { if (b.tm <= 0) b.st = 'rise'; }
      else { b.y -= 260 * dt; if (b.y <= AY0 + 60) { b.y = AY0 + 60; b.st = 'track'; b.tm = rnd(1.3, 2.0) / fast; } }
    } else if (b.id === 'leviathan') {
      const want = b.tm > 0 ? Math.atan2(cx(38) + Math.sin(b.ang * 1.3) * 170 - b.y, cx(15) + Math.cos(b.ang * 0.8) * 230 - b.x) : aim;
      if (b.tm < -1.6) b.tm = rnd(2, 3.2);
      let df = want - (b.head || 0); while (df > Math.PI) df -= TAU; while (df < -Math.PI) df += TAU;
      b.head = (b.head || 0) + clamp(df, -3.1 * dt, 3.1 * dt);
      const sp = (b.tm > 0 ? 170 : 225) * fast;
      b.x = clamp(b.x + Math.cos(b.head) * sp * dt, AX0 + 24, AX1 - 24); b.y = clamp(b.y + Math.sin(b.head) * sp * dt, AY0 + 24, AY1 - 24);
      const hc = Math.floor(b.x / T), hr = Math.floor(b.y / T); if (inArena(hc, hr) && grid[idx(hc, hr)] === SOIL) { grid[idx(hc, hr)] = EMPTY; burst(b.x, b.y, [theme.rock], 5); }
      let lx = b.x, ly = b.y;
      for (const s of b.segs) { const d = Math.hypot(lx - s.x, ly - s.y) || 1, gap = 27; if (d > gap) { s.x += (lx - s.x) / d * (d - gap); s.y += (ly - s.y) / d * (d - gap); } lx = s.x; ly = s.y; }
      if (b.cd <= 0) { b.cd = 2.8 / fast; const n = segCount(); for (let i = 0; i < n; i += 2) shoot(b.segs[i].x, b.segs[i].y, Math.atan2(p.y - b.segs[i].y, p.x - b.segs[i].x), 150, { col: '#00ffdd', r: 6 }); }
    } else if (b.id === 'memory') {
      b.x = cx(15) + Math.sin(b.ang * 0.8) * 60; b.y = cx(37) + Math.sin(b.ang * 1.3) * 30;
      if (b.nodes.every(n => n.hp <= 0) && b.exposed <= 0) { for (const n of b.nodes) n.hp = n.max; pop(b.x, b.y - 46, 'IT REMEMBERS — TETHERS RESTORED!', '#ff3355'); AUDIO.playSfx('boss_warn', 0.7); }
      if (b.cd <= 0) { b.cd = 2.9 / fast; const n = 5 + b.phase * 2; for (let k = 0; k < n; k++) shoot(b.x, b.y, b.ang * 0.7 + k / n * TAU, 125, { col: k % 2 ? '#ff44ee' : '#ffd447', r: 7 }); }
      // Echoes of the past: your own trail comes back to hurt you
      for (const e of echoes()) if (Math.hypot(e.x - p.x, e.y - p.y) < 18) { hurt(1); break; }
    }
    if (bossHit(p.x, p.y, -3)) {
      if (p.dashLeft > 0) { if (!p.dashHit) { p.dashHit = true; hurtBoss(4 * (1 + fx('subDashDmg')), 'dash'); } }
      else if (!(b.id === 'gloom' && b.st !== 'lunge')) hurt(1);
    }
  }
  function echoes() {
    const out = [], n = trail.length, k1 = n - 54, k2 = n - 96;
    if (k1 >= 0) out.push(trail[k1]); if (boss && boss.phase === 2 && k2 >= 0) out.push(trail[k2]);
    return out;
  }

  // ---------------- MAIN UPDATE ----------------
  let held = 0;
  function update(dt, keys, just) {
    if (!active || paused) return;
    t += dt; if (shake > 0) shake = Math.max(0, shake - dt);
    for (const k of ['inv', 'waveCd', 'sonarCd', 'dashCd', 'chill']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    const idle = p.digging <= 0;
    p.heat = Math.max(0, p.heat - dt * (p.overheat ? (fx('subRestart') ? 90 : 45) : (idle ? 17 : 5)) * rig.cool * (1 + fx('subCool')));
    if (p.overheat && p.heat < 35) p.overheat = false;

    // Most recently pressed direction wins, so corners feel crisp
    const dn = { 1: keys['d'] || keys['arrowright'], 2: keys['a'] || keys['arrowleft'], 3: keys['w'] || keys['arrowup'], 4: keys['s'] || keys['arrowdown'] };
    if (just('d') || just('arrowright')) held = 1; else if (just('a') || just('arrowleft')) held = 2; else if (just('w') || just('arrowup')) held = 3; else if (just('s') || just('arrowdown')) held = 4;
    if (!dn[held]) held = dn[1] ? 1 : dn[2] ? 2 : dn[3] ? 3 : dn[4] ? 4 : 0;

    if (just('shift') || just('l')) overclock();
    if (keys[' '] || keys['j']) pressureWave();
    if (just('e') || just('q')) sonar();
    movePlayer(dt, held); if (!active || paused) return;

    if (!arena && (bfsT -= dt) <= 0) { bfsT = 0.22; flood(); }
    if ((trailT -= dt) <= 0) { trailT = 0.05; trail.push({ x: p.x, y: p.y }); if (trail.length > 100) trail.shift(); }
    updateCondition(dt); if (!active) return;
    const wdt = dt * (slowT > 0 ? 0.28 : 1);
    updateMobs(wdt); if (!active) return;
    updateBoulders(dt); if (!active) return;
    updateWaves(dt);
    updateBoss(wdt); if (!active) return;
    updateShots(wdt); if (!active) return;

    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.life -= dt;
      if (Math.hypot(d.x - p.x, d.y - p.y) < 26) { if (d.fix) { p.hp = Math.min(p.maxHp, p.hp + 2); AUDIO.playSfx('powerup', 0.9); pop(p.x, p.y - 24, '+2 HP FIELD REPAIR!', '#44ff66'); drops.splice(i, 1); continue; } p.coolant = 3; p.heat = 0; AUDIO.playSfx('cryo', 0.9); pop(p.x, p.y - 24, '3 CRYO-WAVES LOADED!', '#66f0ff'); drops.splice(i, 1); }
      else if (d.life <= 0) drops.splice(i, 1);
    }
    if (lift && Math.hypot(lift.x - p.x, lift.y - p.y) < 26) {
      AUDIO.playSfx('extract', 1.0);
      if (opts.single) { finish(true); return; }
      depth++; p.hp = Math.min(p.maxHp, p.hp + 1); DIR.nextFloor(); FX.wipe('#ff7a1a', true); setupFloor(); draft(`DEPTH ${depth} REACHED // CHOOSE A SUBTERRA POWER`); return;
    }

    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 260 * dt; if ((q.life -= dt) <= 0) parts.splice(i, 1); }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].y -= 26 * dt; if ((pops[i].life -= dt) <= 0) pops.splice(i, 1); }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].r += 520 * dt; if (rings[i].r > rings[i].max) rings.splice(i, 1); }
    const tx = arena ? AX0 : clamp(p.x - W / 2, 0, WORLD_W - W);
    const ty = arena ? clamp(AY0 - 150, 0, WORLD_H - H) : clamp(p.y - H * 0.46, 0, WORLD_H - H);
    camX += (tx - camX) * Math.min(1, dt * 7); camY += (ty - camY) * Math.min(1, dt * 7);
  }

  // ---------------- RENDER ----------------
  let darkCv = null;
  function lamp(ctx, x, y, R) {
    if (!darkCv) { darkCv = document.createElement('canvas'); darkCv.width = W / 2; darkCv.height = H / 2; }
    const g = darkCv.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W / 2, H / 2);
    g.fillStyle = 'rgba(2,2,8,0.78)'; g.fillRect(0, 0, W / 2, H / 2);
    g.globalCompositeOperation = 'destination-out';
    const gr = g.createRadialGradient(x / 2, y / 2, R * 0.16, x / 2, y / 2, R / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W / 2, H / 2);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(darkCv, 0, 0, W, H); ctx.imageSmoothingEnabled = false;
  }
  function gemShape(ctx, x, y, r, col) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.8, y - r * 0.15); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.8, y - r * 0.15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(x - r * 0.35, y - r * 0.45, r * 0.35, r * 0.35);
  }

  function draw(ctx) {
    if (!active) return;
    const sm = STORE.get().settings.shakeMult ?? 1;
    const sx = shake > 0 ? (Math.random() - 0.5) * 9 * sm : 0, sy = shake > 0 ? (Math.random() - 0.5) * 9 * sm : 0;
    ctx.setTransform(1, 0, 0, 1, sx | 0, sy | 0); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = theme.bg; ctx.fillRect(-16, -16, W + 32, H + 32);
    const ox = camX | 0, oy = camY | 0;
    const c0 = Math.max(0, (ox / T) | 0), c1 = Math.min(COLS - 1, ((ox + W) / T) | 0), r0 = Math.max(0, (oy / T) | 0), r1 = Math.min(ROWS - 1, ((oy + H) / T) | 0);

    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const v = grid[idx(c, r)], x = c * T - ox, y = r * T - oy, vis = seen[idx(c, r)], h = (c * 7 + r * 13) % 5;
      if (v === EMPTY) { if (r > 1) { ctx.fillStyle = 'rgba(255,255,255,0.025)'; ctx.fillRect(x + (h * 6), y + 10 + h * 3, 3, 3); } continue; }
      if (v === BED) { ctx.fillStyle = '#0c0d18'; ctx.fillRect(x, y, T, T); ctx.strokeStyle = '#23263f'; ctx.lineWidth = 1; ctx.strokeRect(x + 3.5, y + 3.5, T - 7, T - 7); continue; }
      if (v === GATE) { ctx.fillStyle = '#3a0f1c'; ctx.fillRect(x, y, T, T); ctx.fillStyle = '#ff1a3c'; ctx.fillRect(x + 4, y + 14, T - 8, 8); continue; }
      const band = Math.min(3, (Math.max(0, r - 2) / 8) | 0);
      ctx.fillStyle = arena ? theme.soil[1] : theme.soil[band]; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x + 5 + h * 4, y + 6 + h * 2, 6, 4); ctx.fillRect(x + 20 - h * 2, y + 22 + h, 5, 4);
      if (!vis) continue;
      if (v === ROCK) { ctx.fillStyle = theme.rock; ctx.globalAlpha = 0.5; ctx.fillRect(x + 6, y + 8, 12, 9); ctx.fillRect(x + 18, y + 19, 12, 9); ctx.globalAlpha = 1; }
      else if (v === HARD) { ctx.fillStyle = theme.hard; ctx.fillRect(x + 2, y + 2, T - 4, T - 4); ctx.strokeStyle = theme.rock; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 6, y + 28); ctx.lineTo(x + 16, y + 12); ctx.lineTo(x + 28, y + 20); ctx.stroke(); }
      else if (v === LAVA) { ctx.fillStyle = '#ff5a10'; ctx.fillRect(x, y, T, T); ctx.fillStyle = '#ffc23d'; const o = Math.sin(t * 3 + c + r) * 5; ctx.fillRect(x + 8 + o, y + 9, 12, 5); ctx.fillRect(x + 15 - o, y + 23, 10, 4); }
      else if (v === GEM) { const g = GEMS[gemKind[idx(c, r)]]; ctx.globalAlpha = 0.22 + 0.14 * Math.sin(t * 4 + c); ctx.fillStyle = g.col; ctx.beginPath(); ctx.arc(x + 18, y + 18, 15, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; gemShape(ctx, x + 18, y + 18, 10, g.col); }
      else if (v === COOL) { ctx.fillStyle = '#66f0ff'; ctx.fillRect(x + 12, y + 8, 12, 20); ctx.fillStyle = '#fff'; ctx.fillRect(x + 14, y + 11, 3, 13); }
      else if (v === CACHE) { ctx.fillStyle = '#7a4a2a'; ctx.fillRect(x + 6, y + 11, 24, 17); ctx.fillStyle = '#ffd447'; ctx.fillRect(x + 6, y + 17, 24, 3); ctx.fillRect(x + 16, y + 15, 5, 7); }
    }
    // Neon rims where tunnels meet rock
    ctx.strokeStyle = theme.edge; ctx.globalAlpha = 0.45; ctx.lineWidth = 2; ctx.beginPath();
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (grid[idx(c, r)] !== EMPTY || !seen[idx(c, r)]) continue; const x = c * T - ox, y = r * T - oy;
      if (tile(c, r - 1) !== EMPTY) { ctx.moveTo(x, y); ctx.lineTo(x + T, y); } if (tile(c, r + 1) !== EMPTY) { ctx.moveTo(x, y + T); ctx.lineTo(x + T, y + T); }
      if (tile(c - 1, r) !== EMPTY) { ctx.moveTo(x, y); ctx.lineTo(x, y + T); } if (tile(c + 1, r) !== EMPTY) { ctx.moveTo(x + T, y); ctx.lineTo(x + T, y + T); }
    }
    ctx.stroke(); ctx.globalAlpha = 1;

    const bImg = SPR.getSprite('subterra/boulder');
    for (const b of boulders) { if (!seen[idx(b.c, b.r)] && b.st === 'rest') continue; const j = b.st === 'wob' ? Math.sin(t * 50) * 2.5 : 0; ctx.drawImage(bImg, (b.x - ox - 17 + j) | 0, (b.y - oy - 16) | 0, 34, 32); }
    for (const d of drops) { const y = d.y - oy + Math.sin(t * 5) * 3; ctx.strokeStyle = d.fix ? '#44ff66' : '#66f0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(d.x - ox, y, 16, 0, TAU); ctx.stroke(); if (d.fix) { ctx.fillStyle = '#44ff66'; ctx.fillRect(d.x - ox - 8, y - 3, 16, 6); ctx.fillRect(d.x - ox - 3, y - 8, 6, 16); } else gemShape(ctx, d.x - ox, y, 11, '#66f0ff'); }

    for (const v of vents) { const x = v.x - ox, y = v.y - oy; if (!seen[idx(Math.floor(v.x / T), Math.floor(v.y / T))]) continue; ctx.fillStyle = '#26351c'; ctx.fillRect(x - 11, y + 9, 22, 8); ctx.fillStyle = '#7dff2b'; ctx.fillRect(x - 7, y + 9, 14, 3); for (let i = 0; i < 4; i++) { const k = (t * 0.7 + i / 4) % 1; ctx.globalAlpha = 0.4 * (1 - k); ctx.beginPath(); ctx.arc(x + Math.sin(i * 9 + t * 2) * 7, y + 8 - k * 28, 4 + k * 8, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
    const lr = (4 + fx('subLight')) * T;
    for (const m of mobs) {
      const near = Math.hypot(m.x - p.x, m.y - p.y) < lr + 20; if (!near && m.reveal <= 0) continue;
      const x = (m.x - ox) | 0, y = (m.y - oy) | 0;
      ctx.globalAlpha = m.kind === 'wraith' && tile(m.c, m.r) !== EMPTY ? 0.6 : 1;
      ctx.drawImage(SPR.getSprite('subterra/' + m.kind), x - 15, y - 14 + Math.sin(t * 8 + m.c) * 1.5, 30, 28); ctx.globalAlpha = 1;
      if (m.stun > 0) { ctx.fillStyle = '#ffd447'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.fillText('✶', x, y - 18); }
      if (m.fuse > 0) { ctx.strokeStyle = Math.floor(t * 14) % 2 ? '#ff1a3c' : '#ffd447'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 14 + (0.95 - m.fuse) * 70, 0, TAU); ctx.stroke(); }
      if (m.aim > 0) { ctx.strokeStyle = '#7dff2b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 20, 0, TAU); ctx.stroke(); }
    }
    if (boss && !boss.dead) drawBoss(ctx, ox, oy);
    if (lift) { const x = lift.x - ox, y = lift.y - oy; ctx.fillStyle = 'rgba(0,255,221,0.18)'; ctx.fillRect(x - 20, 0, 40, y + 18); ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 3; ctx.strokeRect(x - 20, y - 18, 40, 36); ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.fillText('LIFT ▲', x, y - 24); }

    for (const w of waves) {
      const x = w.x - ox, y = w.y - oy, a = [0, 0, Math.PI, -Math.PI / 2, Math.PI / 2][w.d];
      ctx.strokeStyle = w.cool ? '#66f0ff' : '#ffd447'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x - DX[w.d] * 8, y - DY[w.d] * 8, 14, a - 0.95, a + 0.95); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - DX[w.d] * 14, y - DY[w.d] * 14, 14, a - 0.7, a + 0.7); ctx.stroke();
    }
    for (const s of shots) { const x = s.x - ox, y = s.y - oy; ctx.fillStyle = '#0b0412'; ctx.beginPath(); ctx.arc(x, y, s.r + 2.5, 0, TAU); ctx.fill(); ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(x, y, s.r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, s.r * 0.4, 0, TAU); ctx.fill(); }

    // Player rig
    const px = p.x - ox, py = p.y - oy;
    if (!(p.inv > 0 && p.dashLeft <= 0 && Math.floor(t * 16) % 2 === 0)) {
      const shk = p.digging > 0 ? Math.sin(t * 70) * 1.4 : 0;
      ctx.save(); ctx.translate(px + shk, py); if (p.dir === 2) ctx.scale(-1, 1); else if (p.dir === 3) ctx.rotate(-Math.PI / 2); else if (p.dir === 4) ctx.rotate(Math.PI / 2);
      if (p.dashLeft > 0) { ctx.fillStyle = 'rgba(255,122,26,0.5)'; ctx.fillRect(-46, -10, 34, 20); }
      if (p.moving > 0 && p.digging <= 0) ctx.translate(0, Math.sin(t * 34) * 0.9);
      if (p.waveCd > 0.24) ctx.translate(-3, 0);
      if (p.digging > 0) { ctx.save(); ctx.translate(21, 0); ctx.rotate(t * 26); ctx.fillStyle = 'rgba(255,240,190,0.85)'; for (let i = 0; i < 4; i++) { ctx.rotate(TAU / 4); ctx.fillRect(3, -1, 7, 2); } ctx.restore(); }
      ctx.drawImage(SPR.getSprite(rig.sprite), -20, -13, 40, 27); ctx.restore();
      if (p.shields > 0 || godMode) { ctx.strokeStyle = godMode ? '#44ff66' : '#38e8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 23, 0, TAU); ctx.stroke(); }
      if (p.chill > 0) { ctx.strokeStyle = 'rgba(200,246,255,0.8)'; ctx.lineWidth = 3; ctx.strokeRect(px - 18, py - 18, 36, 36); }
    }
    for (const q of parts) { ctx.fillStyle = q.col; ctx.fillRect((q.x - ox) | 0, (q.y - oy) | 0, q.sz, q.sz); }

    if (!arena) lamp(ctx, px, py, lr * 1.7);
    else if (boss && boss.id === 'gloom' && !boss.dead) lamp(ctx, px, py, 330);
    for (const r of rings) { ctx.strokeStyle = `rgba(${r.col},${1 - r.r / r.max})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r.x - ox, r.y - oy, r.r, 0, TAU); ctx.stroke(); }
    ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    for (const q of pops) { const x = clamp(q.x - ox, 90, W - 90); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(q.text, x + 1, q.y - oy + 1); ctx.fillStyle = q.col; ctx.fillText(q.text, x, q.y - oy); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    hud(ctx);
  }

  function drawBoss(ctx, ox, oy) {
    const b = boss, x = b.x - ox, y = b.y - oy, open = isExposed(b);
    const img = b.flash > 0 ? SPR.getFlashSprite(bossSpec.sprite) : SPR.getSprite(bossSpec.sprite);
    if (b.id === 'crusher' && (b.st === 'aim' || b.st === 'track')) { ctx.fillStyle = `rgba(255,26,60,${b.st === 'aim' ? 0.26 : 0.08})`; ctx.fillRect(x - 38, y, 76, AY1 - oy - y); }
    if (b.id === 'excavator' && b.st === 'aim') { ctx.fillStyle = 'rgba(255,26,60,0.25)'; if (b.dir <= 2) ctx.fillRect(b.dir === 1 ? x : AX0 - ox, y - 32, b.dir === 1 ? AX1 - ox - x : x - AX0 + ox, 64); else ctx.fillRect(x - 32, b.dir === 4 ? y : AY0 - oy, 64, b.dir === 4 ? AY1 - oy - y : y - AY0 + oy); }
    if (b.id === 'magma' && b.st === 'lava' && b.st2 > 0) { ctx.fillStyle = 'rgba(255,90,16,0.3)'; const h = (b.phase + 1) * T; ctx.fillRect(AX0 - ox, AY1 - oy - h, AX1 - AX0, h); }
    if (b.ring) { ctx.strokeStyle = 'rgba(200,246,255,0.8)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(b.ring.x - ox, b.ring.y - oy, b.ring.r, 0, TAU); ctx.stroke(); }
    if (b.id === 'leviathan') { const s = SPR.getSprite('subterra/leviathan_seg'), n = segCount(); for (let i = n - 1; i >= 0; i--) ctx.drawImage(s, b.segs[i].x - ox - 18, b.segs[i].y - oy - 16, 36, 32); }
    if (b.id === 'memory') {
      for (const n of b.nodes) {
        const nx = n.x - ox, ny = n.y - oy; if (n.hp <= 0) { ctx.strokeStyle = '#4b1f86'; ctx.lineWidth = 2; ctx.strokeRect(nx - 9, ny - 9, 18, 18); continue; }
        ctx.strokeStyle = `rgba(255,68,238,${0.45 + 0.25 * Math.sin(t * 6)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(x, y); ctx.stroke();
        gemShape(ctx, nx, ny, 16, '#ff44ee');
      }
      const rs = SPR.getSprite(rig.sprite);
      for (const e of echoes()) { ctx.globalAlpha = 0.5; ctx.drawImage(rs, e.x - ox - 20, e.y - oy - 13, 40, 27); ctx.globalAlpha = 1; ctx.strokeStyle = '#ff44ee'; ctx.lineWidth = 1.5; ctx.strokeRect(e.x - ox - 20, e.y - oy - 16, 40, 32); }
    }
    let al = 1; if (b.id === 'gloom') al = b.reveal > 0 ? 1 : (b.st === 'lunge' ? 0.5 : 0.05);
    ctx.globalAlpha = al; const w = b.id === 'leviathan' ? 66 : 88, h = b.id === 'leviathan' ? 52 : 68;
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h); ctx.globalAlpha = 1;
    if (b.id === 'gloom' && b.st === 'aim') { ctx.fillStyle = '#ff44ee'; ctx.fillRect(x - 14, y - 6, 8, 5); ctx.fillRect(x + 6, y - 6, 8, 5); }
    if (open && b.id !== 'leviathan') { ctx.strokeStyle = '#44ff66'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 48 + Math.sin(t * 10) * 2, 0, TAU); ctx.stroke(); }
  }

  function hud(ctx) {
    ctx.fillStyle = 'rgba(4,8,20,0.86)'; ctx.fillRect(0, 0, W, 42);
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#ffb347';
    ctx.fillText(`${opts.single ? theme.name : 'DEPTH ' + depth + ' • ' + theme.name}`, 12, 17);
    ctx.fillStyle = gateOpen ? '#44ff66' : '#38e8ff';
    ctx.fillText(arena ? (bossDead ? 'BOSS SHATTERED — RIDE THE LIFT' : bossSpec.name) : (gateOpen ? 'CORE GATE OPEN — REACH THE BOTTOM!' : `GEMS ${gems}/${quota}`), 12, 34);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd447'; ctx.fillText(`SCORE ${score.toLocaleString()}`, W - 12, 17);
    if (!arena) { ctx.fillStyle = '#8fa4ce'; ctx.fillText(`${p.r * 12}m / ${GATE_R * 12}m`, W - 12, 34); }

    if (!arena && gateOpen) {
      const a = Math.atan2(cx(GATE_R) - p.y, cx(GATE_C) - p.x), x = p.x - camX + Math.cos(a) * 52, y = p.y - camY + Math.sin(a) * 52;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#44ff66'; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, -8); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    if (arena && boss && !bossDead) {
      ctx.fillStyle = 'rgba(8,4,16,0.9)'; ctx.fillRect(10, 48, W - 20, 36); ctx.strokeStyle = bossSpec.color; ctx.lineWidth = 1.5; ctx.strokeRect(10, 48, W - 20, 36);
      ctx.fillStyle = '#1c1230'; ctx.fillRect(18, 69, W - 36, 9); ctx.fillStyle = isExposed(boss) ? '#44ff66' : bossSpec.color; ctx.fillRect(18, 69, (W - 36) * clamp(boss.hp / boss.maxHp, 0, 1), 9);
      ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(bossSpec.challenge, 18, 62);
      if (boss.intro > 0 && Math.floor(t * 6) % 2 === 0) { ctx.textAlign = 'center'; ctx.font = 'bold 26px monospace'; ctx.fillStyle = '#ff1a3c'; ctx.fillText('⚠ WARNING ⚠', W / 2, 260); }
    }
    // Bottom strip: HP, heat, cooldowns
    ctx.fillStyle = 'rgba(4,8,20,0.88)'; ctx.fillRect(0, H - 52, W, 52);
    for (let i = 0; i < p.maxHp; i++) { ctx.fillStyle = i < p.hp ? '#44ff66' : '#1f2b48'; ctx.fillRect(12 + i * 15, H - 43, 12, 12); }
    for (let i = 0; i < p.shields; i++) { ctx.fillStyle = '#38e8ff'; ctx.fillRect(12 + i * 9, H - 27, 6, 5); }
    const bx = 190, bw = 130; ctx.fillStyle = '#16203c'; ctx.fillRect(bx, H - 43, bw, 12); ctx.fillStyle = p.overheat ? (Math.floor(t * 10) % 2 ? '#ff1a3c' : '#ffd447') : (p.heat > 70 ? '#ff5522' : '#ffb347'); ctx.fillRect(bx, H - 43, bw * p.heat / 100, 12);
    ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(p.overheat ? 'OVERHEATED — VENTING' : (p.coolant > 0 ? `CRYO-WAVES x${p.coolant}` : 'DRILL HEAT'), bx + bw / 2, H - 34);
    ctx.textAlign = 'right'; ctx.font = 'bold 10px monospace';
    ctx.fillStyle = p.sonarCd <= 0 ? '#00ffdd' : '#7c8fb8'; ctx.fillText(p.sonarCd <= 0 ? '[E] SONAR' : `[E] ${p.sonarCd.toFixed(1)}s`, W - 118, H - 33);
    ctx.fillStyle = p.dashCd <= 0 ? '#ff7a1a' : '#7c8fb8'; ctx.fillText(p.dashCd <= 0 ? '[SHIFT] OVERCLOCK' : `[SHIFT] ${p.dashCd.toFixed(1)}s`, W - 10, H - 33);
    ctx.textAlign = 'center'; ctx.font = '9.5px monospace'; ctx.fillStyle = '#8fa4ce'; ctx.fillText('WASD DIG • SPACE PRESSURE WAVE • SHIFT OVERCLOCK • E SONAR • P PAUSE', W / 2, H - 9);
    if (paused && !(window.NV_UI && window.NV_UI.isDraftOpen())) {
      ctx.fillStyle = 'rgba(0,0,12,0.75)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#ffb347'; ctx.font = 'bold 30px monospace'; ctx.fillText('SUBTERRA PAUSED', W / 2, H / 2 - 12);
      ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME • ESC: RETURN TO CITADEL', W / 2, H / 2 + 20);
    }
  }

  return {
    start, stop, update, draw, GEMS, assist, isLow: () => p.hp <= 1 && p.maxHp > 1,
    isActive: () => active, isPaused: () => paused, setPaused: (v) => { paused = v; },
    setGodMode: (g) => { godMode = !!g; },
    endRun: () => finish(false),
    killAll: () => { for (const m of mobs) killMob(m, 'wave'); mobs = []; if (boss && !boss.dead) { boss.hp = 0; bossDown(); } },
    jumpToBoss: () => { if (!active || arena) return; gateOpen = true; p.c = 15; p.r = A_R0 + 1; enterArena(); },
    // Read-only view for the automated smoke test
    inspect: () => ({ p, boss, gems, quota, gateOpen, arena, bossDead, lift, drops, mobs, boulders, tile, seen, shots, echoes: boss ? echoes() : [], hp: p.hp, COLS, ROWS, T, GATE_R, GATE_C, exposed: boss ? isExposed(boss) : false }),
    getHudContext: () => ({ mode: 'SUBTERRA', stage: depth }),
    cooldowns: () => ({ shift: p.dashCd, e: p.sonarCd })
  };
})();
