// =====================================================================
// THE CROSSING — TEO'S STREET-LEVEL RESCUE MODE (Arcade 06)
// Lead a line of frightened people over roads, rivers, rails and breaking
// ground while the static closes in behind. Hop too fast and the line panics;
// wait too long and the route is gone. 5 bosses, beaten with street lamps.
// =====================================================================
window.NV_CROSSING = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const DIR   = window.NV_DIRECTOR;
  const FX    = window.NV_FX;

  const W = 540, H = 720, TAU = Math.PI * 2, C = 45, COLS = 12;
  const WRAP = 170;             // vehicles and rafts leave this far past the edge before they come back
  const ARENA = 10;             // rows in a boss plaza
  const THEMES = {
    dusk:  { name: 'OLD TOWN',       walk: ['#3a3458', '#342e50'], road: '#1a1830', water: '#163a66', line: '#ffb347', edge: '#5a5080' },
    neon:  { name: 'NEON MILE',      walk: ['#2a2a55', '#25254c'], road: '#14122c', water: '#123a5c', line: '#ff44ee', edge: '#4a4aa0' },
    frost: { name: 'GLACIER QUAY',   walk: ['#35506e', '#2f4863'], road: '#17263a', water: '#1c5a86', line: '#c8f6ff', edge: '#6a92b8' },
    forge: { name: 'FOUNDRY ROW',    walk: ['#4a322c', '#422c27'], road: '#1f1516', water: '#8a2c0c', line: '#ffd447', edge: '#7a5040' },
    acid:  { name: 'CANAL DISTRICT', walk: ['#2c4634', '#273e2e'], road: '#141f18', water: '#2a6a1c', line: '#7dff2b', edge: '#4c7a58' }
  };
  const ORDER = ['dusk', 'neon', 'acid', 'forge', 'frost'];
  const SHIRTS = ['#ff5a7a', '#38a8ff', '#ffd447', '#44ff66', '#c070ff', '#ff9a3a', '#00ffdd', '#f0f4ff'];
  const SKINS = ['#ffd9b0', '#e0a878', '#a86a42', '#6e4228'];
  const PAINT = ['#ff3b5c', '#38a8ff', '#ffd447', '#e8eeff', '#a855ff', '#44d07a', '#ff8a2a'];

  let active = false, paused = false, godMode = false;
  let opts = {}, theme = THEMES.dusk, base = {}, run = {}, kit = null, spec = null;
  let district = 1, rows = [], routeLen = 0, phase = 'route', phaseT = 0, t = 0, cam = 0, shake = 0;
  let score = 0, credits = 0, saved = 0, lost = 0, bestLine = 0, bossesSlain = 0;
  let line = [], wall = -6, wallHold = 0, nerve = 100, freeze = 0, slowT = 0, rushT = 0, quakeT = 0, sirenT = 0, countdown = 0, cacheRow = 0, panicT = 0;
  let boss = null, lamps = [], zones = [], ghosts = [], parts = [], pops = [], beam = 0;

  const p = { spot: null, px: 0, py: 0, face: 1, dir: 'w', hop: 0, cd: 0, buf: '', hp: 4, maxHp: 4, shields: 0, inv: 0, whistle: 0, dash: 0, flare: 0, top: 0 };

  const fx = (k) => (base[k] || 0) + (run[k] || 0) + ((kit && kit.fx && kit.fx[k]) || 0);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const colX = (c) => c * C + C / 2;
  const toCol = (x) => clamp(Math.round((x - C / 2) / C), 0, COLS - 1);
  const Y = (r) => 560 - (r - cam) * C;
  // A spot is a place to stand: a column, or a point on a raft that carries you along
  const spotX = (s) => s.raft ? s.raft.x + s.off : colX(s.c);

  function pop(text, col = '#ffd447', x = W / 2, y = 250) { if (pops.length > 7) pops.shift(); pops.push({ x, y, text, col, life: 1.2 }); }
  function popAt(text, col, s) { pop(text, col, clamp(spotX(s), 90, W - 90), Y(s.r) - 30); }
  function burst(x, y, cols, n = 12, sp = 190) {
    for (let i = 0; i < n; i++) { if (parts.length > 150) parts.shift(); const a = Math.random() * TAU, s = sp * rnd(0.3, 1); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 50, col: pick(cols), life: rnd(0.2, 0.55), sz: rnd(2, 5) }); }
  }
  function earn(v) {
    const amt = Math.max(1, Math.round(v * (1 + fx('crLoot') + (base.credit || 0) + (DIR.has('fog') ? 1 : 0))));
    credits += amt; STORE.addCredits(amt);
    const el = document.getElementById('cs-val'); if (el) el.textContent = STORE.get().credits.toLocaleString();
    return amt;
  }
  const maxLine = () => 7 + fx('crLine');
  const person = () => ({ shirt: pick(SHIRTS), skin: pick(SKINS), small: Math.random() < 0.28 });

  // ---------------- THE ROUTE ----------------
  function makeRow(kind, o) {
    const r = { kind, blocks: [], people: [], items: [], ...o }, pace = Math.min(1.7, 1 + (district - 1) * 0.07);
    if (kind === 'road') {
      r.spd = r.dir * rnd(70, 150) * pace; r.cars = []; const gap = rnd(150, 215) - Math.min(40, district * 5); let x = -WRAP;
      while (x < W + WRAP - gap * 0.7) { const len = Math.random() < 0.25 ? 92 : 56; r.cars.push({ x, w: len, col: pick(PAINT) }); x += len + gap * rnd(0.85, 1.35); }
    } else if (kind === 'water') {
      r.spd = r.dir * rnd(38, 72) * pace; r.rafts = []; let x = -WRAP;
      while (x < W + WRAP - 110) { const len = C * (3 + (Math.random() * 2 | 0)); r.rafts.push({ x: x + len / 2, w: len }); x += len + C * rnd(1.1, 1.9); }
    } else if (kind === 'rail') { r.T = rnd(3.6, 5.2); r.t = rnd(1.4, r.T); r.on = 0; }
    else if (kind === 'crack') { r.tiles = new Float32Array(COLS); } // >0 counting down to a fall, <0 open and healing
    return r;
  }
  function buildRoute() {
    rows = []; const walk = () => rows.push(makeRow('walk')); walk(); walk(); walk();
    const kinds = ['road', 'road', 'water', 'rail', 'crack'], length = (opts.length || 24) + Math.min(16, district * 3); let prev = '';
    while (rows.length < length) {
      let k = district === 1 && rows.length < 9 ? 'road' : pick(kinds); if (k === prev && k !== 'road') k = 'road'; prev = k;
      const n = k === 'rail' ? 1 : 1 + (Math.random() * Math.min(4, 2 + district * 0.4) | 0); let dir = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) { rows.push(makeRow(k, { dir })); dir = -dir; }
      const first = rows.length; walk(); if (Math.random() < 0.55) walk();
      for (let r = first; r < rows.length; r++) { const row = rows[r]; for (let i = Math.random() * 4 | 0; i > 0; i--) { const c = Math.random() * COLS | 0; if (c !== 1 && c !== COLS - 2 && !row.blocks.some(b => Math.abs(b - c) < 3)) row.blocks.push(c); } } // planters never box you in
      // People wait wherever there is solid ground
      const row = rows[first], many = (DIR.has('parade') ? 2 : 1) * (Math.random() < 0.7 ? 1 : 2);
      for (let i = 0; i < many; i++) { const c = freeCol(row); if (c >= 0) row.people.push({ c, ...person() }); }
      if (Math.random() < 0.55) { const c = freeCol(row); if (c >= 0) row.items.push({ c, kind: Math.random() < 0.72 ? 'star' : (p.hp < p.maxHp && Math.random() < 0.6 ? 'heal' : 'calm') }); }
    }
    cacheRow = 0; for (let r = rows.length >> 1; r < rows.length && !cacheRow; r++) if (rows[r].kind === 'walk') { const c = freeCol(rows[r]); if (c >= 0) { rows[r].items.push({ c, kind: 'cache' }); cacheRow = r; } }
    routeLen = rows.length;
    // The plaza: three pavements with lamps, hazards between them, boss at the far side
    const mid = spec ? spec.ground : 'road';
    for (const k of ['walk', 'road', 'road', 'walk', mid, mid === 'rail' ? 'road' : mid, 'walk', 'road', 'walk', 'walk']) rows.push(makeRow(k, { dir: rows.length % 2 ? 1 : -1 }));
  }
  function freeCol(row) { for (let i = 0; i < 20; i++) { const c = Math.random() * COLS | 0; if (!row.blocks.includes(c) && !row.people.some(q => q.c === c) && !row.items.some(q => q.c === c)) return c; } return -1; }

  // ---------------- START / FINISH ----------------
  function start(o) {
    opts = o || {}; active = true; paused = false; t = 0; district = opts.district || 1;
    base = STORE.getSkillTreeBonuses('crossing'); run = {};
    const list = CFG.CROSSING.kits; kit = list.find(k => k.id === STORE.get().equippedKit) || list[0];
    p.maxHp = kit.hp + fx('crHp') + (base.maxHp || 0); p.hp = p.maxHp; p.shields = fx('crShield') + (base.addShield || 0) + (opts.bonusShield || 0);
    score = 0; credits = 0; saved = 0; lost = 0; bestLine = 0; bossesSlain = 0; line = [];
    setupDistrict(); AUDIO.playSfx('stage_start', 0.6);
    if ((opts.startDraft || (!opts.single && fx('crStartDraft') > 0)) && opts.onDraft) draft('BEFORE YOU GO // CHOOSE A STREET SKILL');
  }
  function setupDistrict() {
    const bosses = CFG.CROSSING.bosses; spec = (opts.bossId && bosses.find(b => b.id === opts.bossId)) || bosses[(district - 1) % bosses.length];
    theme = THEMES[opts.theme] || THEMES[ORDER[(district - 1) % ORDER.length]];
    buildRoute(); phase = 'route'; phaseT = 0; cam = 0; wall = -7; wallHold = 3; nerve = 100; freeze = 0; slowT = 0; rushT = 0; quakeT = 3; sirenT = 6; countdown = 1.2; shake = 0; panicT = 0; beam = 0;
    boss = null; lamps = []; zones = []; ghosts = []; parts = []; pops = []; line = [];
    Object.assign(p, { spot: { r: 1, c: 5 }, px: colX(5), py: 1, face: 1, dir: 'w', hop: 0, cd: 0, buf: '', inv: 1.2, whistle: 0, dash: 0, flare: 0, top: 1 });
    AUDIO.playBgm('bgm_crossing', 1.1);
  }
  function stop() { active = false; }
  function finish(victory) {
    if (!active) return; active = false;
    const d = STORE.get(); if (score > d.highScore) d.highScore = score;
    const xp = Math.round(score / 24 + saved * 30 + bossesSlain * 280 + (victory ? 200 : 0)), rankResult = STORE.addXp(xp); STORE.save();
    if (opts.onFinish) opts.onFinish({ victory, isCrossing: true, score, creditsEarned: credits, xpEarned: xp, district, saved, lost, bestLine, bossesSlain, rankResult });
  }
  function draft(title) {
    if (!opts.onDraft) return;
    paused = true; AUDIO.playSfx('draft', 0.85);
    const pool = [...CFG.CROSSING.powerups], picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
    opts.onDraft(title, picks, (ch) => {
      if (ch && ch.fx) for (const [k, v] of Object.entries(ch.fx)) {
        if (k === 'addShieldNow') p.shields = Math.min(8, p.shields + v);
        else if (k === 'addHeal') p.hp = Math.min(p.maxHp, p.hp + v);
        else { run[k] = (run[k] || 0) + v; if (k === 'crHp') { p.maxHp += v; p.hp += v; } }
      }
      if (ch) { AUDIO.playSfx('buy', 0.9); pop(`${ch.icon} ${ch.name}!`, ch.color); }
      p.inv = Math.max(p.inv, 1); paused = false;
    });
  }

  // ---------------- PEOPLE ----------------
  function join(q) {
    if (line.length >= maxLine()) return false;
    const tail = line.length ? line[line.length - 1].spot : p.spot;
    line.push({ ...q, spot: { ...tail }, px: q.px === undefined ? spotX(tail) : q.px, py: q.py === undefined ? tail.r : q.py, inv: 0.8 });
    bestLine = Math.max(bestLine, line.length); score += 150 * line.length; DIR.style(18); AUDIO.playSfx('gem', 0.6); popAt(line.length >= maxLine() ? 'LINE FULL!' : `+1  LINE OF ${line.length}`, '#44ff66', p.spot);
    return true;
  }
  // Frightened people run back to the nearest pavement and wait to be fetched
  function scatter(f) {
    const i = line.indexOf(f); if (i >= 0) line.splice(i, 1);
    let r = Math.min(f.spot.r, rows.length - 1); while (r > 0 && rows[r].kind !== 'walk') r--;
    const row = rows[r], c0 = toCol(f.px); let c = c0; for (let k = 0; k < COLS * 2; k++) { const n = c0 + (k % 2 ? 1 : -1) * ((k + 1) >> 1); if (n >= 0 && n < COLS && !row.blocks.includes(n) && !row.people.some(q => q.c === n)) { c = n; break; } }
    row.people.push({ c, shirt: f.shirt, skin: f.skin, small: f.small, px: f.px, py: f.py, scared: 1.2 }); burst(f.px, Y(f.py), ['#fff', f.shirt], 7, 110);
  }
  function spook(f, why) { if (f.inv > 0 || rushT > 0 || godMode) return; if (Math.random() < fx('crGuard') + (boss ? 0.5 : 0.25)) { f.inv = 1; popAt('HELD ON!', '#38e8ff', f.spot); return; } popAt(why, '#ff9a3a', f.spot); AUDIO.playSfx('hit', 0.5); scatter(f); }
  function panic() {
    nerve = 55; panicT = 0.9; const n = Math.ceil(line.length / 2); pop('TOO FAST! THE LINE PANICS', '#ff5a7a', W / 2, 220); AUDIO.playSfx('boss_warn', 0.4);
    for (let i = 0; i < n && line.length; i++) scatter(line[line.length - 1]);
  }
  function gather() { const reach = 1 + fx('crMagnet'), s = p.spot, x = spotX(s); // from the pavement you're on
    const row = rows[s.r]; if (!row) return;
    for (let i = row.people.length - 1; i >= 0; i--) { const q = row.people[i]; if (!(q.scared > 0) && Math.abs(colX(q.c) - x) <= reach * C + 4 && join({ shirt: q.shirt, skin: q.skin, small: q.small, px: colX(q.c), py: s.r })) row.people.splice(i, 1); }
    for (let i = row.items.length - 1; i >= 0; i--) {
      const q = row.items[i]; if (Math.abs(colX(q.c) - x) > (reach - 1) * C + 20) continue; row.items.splice(i, 1);
      if (q.kind === 'star') { earn(14); score += 120; AUDIO.playSfx('coin', 0.5); popAt('+STARLIGHT', '#ffd447', s); }
      else if (q.kind === 'heal') { p.hp = Math.min(p.maxHp, p.hp + 1); AUDIO.playSfx('powerup', 0.8); popAt('+1 HP', '#44ff66', s); }
      else if (q.kind === 'calm') { nerve = 100; p.whistle = 0; AUDIO.playSfx('powerup', 0.7); popAt('WARM TEA: EVERYONE CALM', '#9deaff', s); }
      else { draft('CORNER SHOP // CHOOSE A STREET SKILL'); return; }
    }
  }
  function takePeople(list, r) { lost += list.length; burst(W / 2, Y(r), ['#ff44ee', '#fff', '#8fa4ff'], 16, 260); pop(`${list.length} LOST TO THE STATIC`, '#ff5a7a', W / 2, 520); list.length = 0; }

  // ---------------- DAMAGE ----------------
  function regroup() {
    let r = clamp(p.spot.r, 0, rows.length - 1); const low = boss ? routeLen : 0; while (r > low && rows[r].kind !== 'walk') r--;
    const row = rows[r], c0 = toCol(p.px); let c = c0; for (let k = 0; k < COLS * 2; k++) { const n = c0 + (k % 2 ? 1 : -1) * ((k + 1) >> 1); if (n >= 0 && n < COLS && !row.blocks.includes(n)) { c = n; break; } }
    p.spot = { r, c }; for (const f of line) { f.spot = { r, c }; f.inv = 1.2; }
  }
  function hurt(why, back = true) {
    if (phase === 'win') { if (back) regroup(); return; }
    if (godMode || p.inv > 0) { if (back) { regroup(); p.inv = Math.max(p.inv, 0.5); } return; }
    if (back) regroup(); p.inv = 1.5; shake = 0.35;
    if (p.shields > 0) { p.shields--; AUDIO.playSfx('shield', 0.9); pop('SHIELD!', '#38e8ff', W / 2, 300); return; }
    DIR.hit(); p.hp--; AUDIO.playSfx('car_crash', 0.7); burst(p.px, Y(p.py), ['#ff3355', '#ffd447', '#fff'], 20, 260); pop(why, '#ff3355', W / 2, 300);
    if (p.hp <= 0) finish(false);
  }

  // ---------------- MOVEMENT ----------------
  function landing(r, x) { // where you would stand, or null if something solid is there; { wet } if there is only water
    const row = rows[r]; if (!row) return null;
    if (row.kind === 'water') { const f = row.rafts.find(q => Math.abs(q.x - x) < q.w / 2 + 10); return f ? { r, raft: f, off: clamp(x - f.x, -f.w / 2 + 16, f.w / 2 - 16) } : { r, c: toCol(x), wet: true }; }
    const c = toCol(x); return row.blocks.includes(c) ? null : { r, c };
  }
  function hop(d, len = 1) {
    const s = p.spot, x = spotX(s), dx = d === 'a' ? -1 : d === 'd' ? 1 : 0, dy = d === 'w' ? 1 : d === 's' ? -1 : 0; if (dx) p.face = dx;
    const nr = s.r + dy * len, nx = x + dx * C * len, lo = boss ? routeLen : 0, hi = boss ? routeLen + ARENA - 2 : rows.length - 1;
    if (nr < lo || nr > hi || nx < 4 || nx > W - 4) return len > 1 && hop(d, 1);
    const to = landing(nr, nx); if (!to) return len > 1 && hop(d, 1);
    const from = p.spot; p.spot = to; p.dir = d; p.hop = 0.1;
    for (let i = line.length - 1; i > 0; i--) line[i].spot = line[i - 1].spot; if (line.length) line[0].spot = from;
    AUDIO.playSfx('wakka', 0.16);
    if (to.wet) { burst(nx, Y(nr), ['#9deaff', '#fff', theme.water], 18, 200); AUDIO.playSfx('dive', 0.6); hurt('SPLASH!'); return true; }
    if (rows[nr].kind === 'crack') { const k = rows[nr].tiles[to.c]; if (k < 0) { hurt('YOU FELL!'); return true; } if (k === 0) rows[nr].tiles[to.c] = 1.5; }
    if (nr > p.top) { p.top = nr; score += 40 + line.length * 20; DIR.style(3 + line.length); }
    return true;
  }
  const hopCost = () => 15 * Math.max(0.3, 1 - fx('crNerve'));
  function whistle() {
    if (p.whistle > 0) return; p.whistle = 4.8 * (1 - Math.min(0.6, fx('crWhistle') + (base.skillCdr || 0)));
    for (const f of line) { f.spot = { ...p.spot }; f.inv = 1; } nerve = Math.min(100, nerve + 45); AUDIO.playSfx('sonar', 0.7); FX.shock(p.px, Y(p.py), '#44ff66', 130, 0.35);
    if (line.length) popAt('STAY CLOSE!', '#44ff66', p.spot);
    const r = p.spot.r, x = spotX(p.spot); for (const k of [r, r - 1]) { const row = rows[k]; if (!row) continue; for (let i = row.people.length - 1; i >= 0; i--) { const q = row.people[i]; if (Math.abs(colX(q.c) - x) < C * 4 && join({ shirt: q.shirt, skin: q.skin, small: q.small, px: colX(q.c), py: k })) row.people.splice(i, 1); } }
  }
  function flare() {
    if (p.flare > 0) return; p.flare = 12 * (1 - Math.min(0.6, fx('crFlare') + (base.skillCdr || 0)));
    freeze = 2.4 + fx('crFlareDur'); wall -= 1.5; ghosts = []; AUDIO.playSfx('emp', 0.8); FX.shock(p.px, Y(p.py), '#ffb347', 360, 0.5); pop('FLARE! EVERYTHING STOPS', '#ffb347'); DIR.style(12);
    if (boss && boss.intro <= 0) { boss.stun = freeze; zones = []; }
  }

  // ---------------- BOSS ----------------
  function startBoss() {
    phase = 'boss'; const hp = Math.round(spec.hp * (1 + (district - 1) * 0.1) * (opts.hpMult || 1) * (1 + (STORE.get().ascension || 0) * 0.12));
    boss = { id: spec.id, hp, maxHp: hp, x: W / 2, tx: W / 2, cd: 2.2, intro: 2, stun: 0, flash: 0, ph: 1 }; placeLamps();
    FX.bossCard({ name: spec.name, sub: spec.challenge, color: spec.color, sprite: spec.sprite }); p.inv = Math.max(p.inv, 2); AUDIO.playSfx('boss_warn', 1); AUDIO.playBgm('bgm_crossing_boss', 1);
  }
  function placeLamps() { const used = []; lamps = [3, 6, 8].map(k => { let c; do c = 1 + (Math.random() * (COLS - 2) | 0); while (used.some(u => Math.abs(u - c) < 2)); used.push(c); return { r: routeLen + k, c, lit: false }; }); }
  function hurtBoss(dmg, label) {
    const b = boss; if (!b || b.dead || b.intro > 0) return; b.hp -= dmg * (1 + (base.bossDmg || 0) + (base.dmg || 0)); b.flash = 0.15; AUDIO.playSfx('boss_hit', 0.8); if (label) pop(label, '#ffd447', b.x, 190);
    if (b.ph === 1 && b.hp < b.maxHp * 0.5) { b.ph = 2; pop('PHASE 2!', '#ff1a3c', W / 2, 230); shake = 0.4; AUDIO.playSfx('boss_warn', 0.8); }
    if (b.hp <= 0) bossDown();
  }
  function bossDown() {
    const b = boss; if (b.dead) return; b.dead = true; DIR.style(160); FX.bossDown(b.x, Y(routeLen + 9), spec.color); bossesSlain++; phase = 'win'; phaseT = 2.6; zones = []; ghosts = []; lamps = []; shake = 0.8;
    const n = line.length, d = STORE.get(); saved += n; d.stats.peopleSaved = (d.stats.peopleSaved || 0) + n; d.stats.crossingClears = (d.stats.crossingClears || 0) + 1; d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1;
    score += 8000 + district * 2000 + n * 900; earn(spec.bounty + n * 24); STORE.save(); AUDIO.playSfx('boss_boom', 1); burst(b.x, Y(routeLen + 9), [spec.color, '#ffd447', '#fff'], 50, 380);
    pop(n ? `${n} ${n === 1 ? 'PERSON' : 'PEOPLE'} HOME SAFE` : 'THE WAY IS CLEAR', '#44ff66', W / 2, 260);
  }
  function updateBoss(dt) {
    const b = boss; if (b.flash > 0) b.flash -= dt; if (beam > 0) beam -= dt; if (b.intro > 0) { b.intro -= dt; return; }
    const s = p.spot; for (const l of lamps) if (!l.lit && l.r === s.r && Math.abs(l.c - s.c) <= (fx('crMagnet') ? 1 : 0)) { l.lit = true; score += 400; DIR.style(26); AUDIO.playSfx('lab_switch', 0.8); popAt(`LAMP ${lamps.filter(q => q.lit).length}/3`, '#ffd447', s); }
    if (lamps.length && lamps.every(l => l.lit)) { beam = 0.6; const n = line.length; hurtBoss(14 * (1 + n * 0.12) * (1 + fx('crBeacon')), n ? `BEACON x${n + 1} PEOPLE!` : 'BEACON!'); shake = 0.3; if (!b.dead) placeLamps(); }
    if (b.dead) return; if (b.stun > 0) { b.stun -= dt; return; }
    b.x += clamp(b.tx - b.x, -110 * dt, 110 * dt); if (Math.abs(b.tx - b.x) < 2) b.tx = rnd(80, W - 80);
    if ((b.cd -= dt) <= 0) attack(b);
  }
  function attack(b) {
    const fast = b.ph === 2 ? 1.35 : 1, r = p.spot.r, c = toCol(p.px), row = (k, w = 1.1) => zones.push({ kind: 'row', r: k, warn: w, t: 0.45 }), col = (k, w = 1) => zones.push({ kind: 'col', c: clamp(k, 0, COLS - 1), warn: w, t: 0.45 }), cell = (kr, kc, w = 1.1) => { if (kr >= routeLen && kr < routeLen + 9 && kc >= 0 && kc < COLS) zones.push({ kind: 'cell', r: kr, c: kc, warn: w, t: 0.6 }); };
    AUDIO.playSfx('laser', 0.35);
    if (b.id === 'gridlock') { b.cd = 2.7 / fast; col(c); if (b.ph === 2) col(c + pick([-2, 2]), 1.3); }
    else if (b.id === 'conductor') { b.cd = 2.8 / fast; row(r); if (b.ph === 2) row(routeLen + pick([0, 3, 6, 8].filter(k => routeLen + k !== r)), 1.4); }
    else if (b.id === 'undertow') { b.cd = 2.9 / fast; const k = Math.random() < 0.5 ? 0 : COLS - 1, d = k ? -1 : 1, gap = c; for (let i = 0; i < 4 + b.ph; i++) { const q = k + d * i * 2; if (Math.abs(q - gap) > 0 || i % 2) col(q, 1 + i * 0.22); } }
    else if (b.id === 'faultline') { b.cd = 2.6 / fast; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (b.ph === 2 || !i || !j) cell(r + i, c + j); }
    else { b.cd = 3.1 / fast; if (ghosts.length < 2 + b.ph) ghosts.push({ x: b.x, r: routeLen + 9, life: 7 }); if (Math.random() < 0.5) col(c); else row(r); }
  }

  // ---------------- UPDATE ----------------
  function update(dt, keys, just) {
    if (!active || paused) return;
    t += dt; if (shake > 0) shake = Math.max(0, shake - dt); if (countdown > 0) countdown -= dt; if (panicT > 0) panicT -= dt;
    for (const k of ['inv', 'whistle', 'dash', 'flare', 'hop', 'cd']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
    if (rushT > 0) { rushT -= dt; p.inv = Math.max(p.inv, 0.1); nerve = 100; } if (slowT > 0) slowT -= dt; if (freeze > 0) freeze -= dt;
    nerve = Math.min(100, nerve + dt * 32 * (1 + fx('crCalm')) * (DIR.has('tailwind') ? 2 : 1));

    // Input: a tap always counts, holding repeats
    const D = [['w', 'arrowup'], ['a', 'arrowleft'], ['s', 'arrowdown'], ['d', 'arrowright']];
    for (const [k, a] of D) if (just(k) || just(a)) p.buf = k;
    if (p.cd <= 0 && countdown <= 0 && phase !== 'win') {
      let d = p.buf; if (!d) for (const [k, a] of D) if (keys[k] || keys[a]) { d = k; break; }
      if (d) { p.buf = ''; if (hop(d)) { p.cd = rushT > 0 ? 0.09 : 0.15; if (line.length && rushT <= 0 && !godMode) { nerve -= hopCost(); if (nerve <= 0) panic(); } } if (!active) return; }
    }
    if (just(' ') || just('j')) whistle(); if (just('e') || just('q')) flare();
    if (just('shift') && p.dash <= 0 && phase !== 'win') { p.dash = 3.2 * (1 - Math.min(0.6, fx('crDash') + (base.skillCdr || 0))); p.inv = Math.max(p.inv, 0.35); AUDIO.playSfx('rover_dash', 0.6); hop(p.dir, 2); if (!active) return; }

    const wk = freeze > 0 ? 0 : (slowT > 0 ? 0.3 : 1) * (1 - Math.min(0.5, fx('crSlow'))) * (DIR.has('tailwind') ? 1.2 : 1) * (sirenT < 0 ? 0 : 1);
    if (DIR.has('sirens')) { const was = sirenT; sirenT -= dt; if (was > 0 && sirenT <= 0) { pop('SIRENS: TRAFFIC STOPS', '#ff3355', W / 2, 200); AUDIO.playSfx('boss_warn', 0.35); } if (sirenT < -2.2) sirenT = 6.5; } else sirenT = 6;
    updateRows(dt, dt * wk); if (!active) return;
    checkFeet(); if (!active) return;
    gather(); if (!active || paused) return;
    if (phase === 'route') {
      if (p.spot.r >= routeLen) { for (let r = 0; r < routeLen; r++) if (rows[r].people.length) { lost += rows[r].people.length; rows[r].people.length = 0; } startBoss(); }
      else updateWall(dt); if (!active) return;
      if (DIR.has('aftershocks') && countdown <= 0 && (quakeT -= dt) <= 0) { quakeT = rnd(2.2, 3.6); shake = Math.max(shake, 0.2); const r = p.spot.r, c = toCol(p.px); for (let i = 0; i < 4; i++) zones.push({ kind: 'cell', r: r + (Math.random() * 3 | 0), c: clamp(c + (Math.random() * 5 | 0) - 2, 0, COLS - 1), warn: 1.1, t: 0.5 }); }
    } else if (phase === 'boss') updateBoss(dt * (slowT > 0 ? 0.35 : 1));
    else if ((phaseT -= dt) <= 0) {
      if (opts.single) { AUDIO.playSfx('extract', 1); finish(true); return; }
      district++; p.hp = Math.min(p.maxHp, p.hp + 1); DIR.nextFloor(); FX.wipe('#44ff99', true); setupDistrict(); draft(`DISTRICT ${district} // CHOOSE A STREET SKILL`); return;
    }
    updateZones(dt * (freeze > 0 ? 0 : slowT > 0 ? 0.35 : 1)); if (!active) return;

    // Everyone glides to where they stand
    const go = Math.min(1, dt * 22); p.px += (spotX(p.spot) - p.px) * go; p.py += (p.spot.r - p.py) * go;
    for (const f of line) { if (f.inv > 0) f.inv -= dt; f.px += (spotX(f.spot) - f.px) * go; f.py += (f.spot.r - f.py) * go; }
    const aim = boss ? routeLen + 1.6 : Math.max(0, p.spot.r - 2.5); cam += (aim - cam) * Math.min(1, dt * 5);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 420 * dt; if ((q.life -= dt) <= 0) parts.splice(i, 1); }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].y -= 24 * dt; if ((pops[i].life -= dt) <= 0) pops.splice(i, 1); }
  }

  function updateRows(dt, wd) {
    const a = Math.max(0, Math.floor(cam) - 5), b = Math.min(rows.length, Math.floor(cam) + 15), span = W + WRAP * 2;
    for (let r = a; r < b; r++) {
      const row = rows[r]; for (const q of row.people) if (q.scared > 0) q.scared -= dt;
      if (row.cars) for (const c of row.cars) { c.x += row.spd * wd; if (row.spd > 0 && c.x > W + WRAP) c.x -= span; else if (row.spd < 0 && c.x < -WRAP) c.x += span; }
      else if (row.rafts) for (const c of row.rafts) { c.x += row.spd * wd; if (row.spd > 0 && c.x > W + WRAP) c.x -= span; else if (row.spd < 0 && c.x < -WRAP) c.x += span; }
      else if (row.kind === 'rail') { const was = row.t; row.t -= wd; if (was > 1.1 && row.t <= 1.1) AUDIO.playSfx('nexus_chime', 0.3); if (was > 0 && row.t <= 0) { AUDIO.playSfx('drill_rumble', 0.6); shake = Math.max(shake, 0.15); } if (row.t < -0.8) row.t = row.T; }
      else if (row.tiles) for (let c = 0; c < COLS; c++) { const k = row.tiles[c]; if (k > 0) { row.tiles[c] = k - dt; if (row.tiles[c] <= 0) { row.tiles[c] = -3.5; burst(colX(c), Y(r), [theme.edge, '#000'], 6, 90); AUDIO.playSfx('bunker_break', 0.25); } } else if (k < 0) row.tiles[c] = Math.min(0, k + dt); }
    }
  }
  // What happens to a person standing at this spot right now: '' if nothing
  function danger(s, half) {
    const row = rows[s.r], x = spotX(s); if (!row) return '';
    if (row.kind === 'road') return row.cars.some(c => Math.abs(c.x + c.w / 2 - x) < c.w / 2 + half) ? 'LOOK OUT!' : '';
    if (row.kind === 'water') return x < 2 || x > W - 2 ? 'SWEPT AWAY!' : '';
    if (row.kind === 'rail') return row.t <= 0 ? 'TRAIN!' : '';
    if (row.kind === 'crack') return row.tiles[s.c] < 0 ? 'YOU FELL!' : '';
    return '';
  }
  function checkFeet() {
    const d = danger(p.spot, 11); if (d && (p.inv <= 0 || d === 'SWEPT AWAY!' || (d === 'YOU FELL!' && p.inv < 0.1))) { hurt(d); if (!active) return; }
    for (let i = line.length - 1; i >= 0; i--) { const f = line[i], w = danger(f.spot, 5); if (w === 'SWEPT AWAY!') { f.inv = 0; scatter(f); } else if (w) spook(f, 'SCARED OFF!'); }
  }
  function updateWall(dt) {
    if (countdown > 0) return; if (wallHold > 0) { wallHold -= dt; return; } if (freeze > 0) return;
    wall += dt * (0.5 + Math.min(0.5, district * 0.05)) * (1 - Math.min(0.6, fx('crWall'))) * (slowT > 0 ? 0.3 : 1); wall = Math.max(wall, p.spot.r - 11);
    for (let r = Math.max(0, Math.floor(wall) - 1); r <= wall && r < rows.length; r++) if (rows[r].people.length) takePeople(rows[r].people, r);
    for (let i = line.length - 1; i >= 0; i--) if (line[i].spot.r <= wall && !godMode) { const f = line[i]; line.splice(i, 1); takePeople([f], f.spot.r); }
    if (p.spot.r <= wall) { wall = p.spot.r - 4; wallHold = 1; hurt('THE STATIC!', false); }
  }
  function updateZones(dt) {
    for (let i = ghosts.length - 1; i >= 0; i--) { const g = ghosts[i]; g.life -= dt; g.x += clamp(p.px - g.x, -62 * dt, 62 * dt); g.r += clamp(p.py - g.r, -1.25 * dt, 1.25 * dt); if (Math.abs(g.x - p.px) < 24 && Math.abs(g.r - p.py) < 0.5) { ghosts.splice(i, 1); hurt('STATIC TOUCH!', false); if (!active) return; } else if (g.life <= 0) ghosts.splice(i, 1); }
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i]; if (z.warn > 0) { z.warn -= dt; if (z.warn <= 0) AUDIO.playSfx(z.kind === 'cell' ? 'bunker_break' : 'laser', 0.5); continue; }
      const on = (s) => (z.kind !== 'col' && s.r !== z.r ? false : z.kind === 'row' || toCol(spotX(s)) === z.c);
      if (on(p.spot) && p.inv <= 0) { hurt('HIT!', false); if (!active) return; } for (let k = line.length - 1; k >= 0; k--) if (on(line[k].spot)) spook(line[k], 'SCARED OFF!');
      if ((z.t -= dt) <= 0) { zones.splice(i, 1); if (p.hp > 0) score += 40; }
    }
  }

  // ---------------- DRAW ----------------
  function human(ctx, x, y, q, bob, scared) {
    const s = q.small ? 0.78 : 1, h = 24 * s; y -= bob; ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x - 8 * s, y + 9, 16 * s, 4);
    ctx.fillStyle = '#1a2038'; ctx.fillRect(x - 5 * s, y + 3, 4 * s, 8); ctx.fillRect(x + 1 * s, y + 3, 4 * s, 8); ctx.fillStyle = q.shirt; ctx.fillRect(x - 7 * s, y + 10 - h * 0.75, 14 * s, 11 * s); if (scared) { ctx.fillRect(x - 10 * s, y - 2 - h * 0.6, 3, 9); ctx.fillRect(x + 7 * s, y - 2 - h * 0.6, 3, 9); }
    ctx.fillStyle = q.skin; ctx.fillRect(x - 5 * s, y + 1 - h * 0.78, 10 * s, 9 * s); ctx.fillStyle = '#20182a'; ctx.fillRect(x - 5 * s, y - 1 - h * 0.78, 10 * s, 3);
  }
  function drawRow(ctx, r, y) {
    const row = rows[r], top = y - C / 2;
    if (row.kind === 'walk') {
      ctx.fillStyle = theme.walk[r % 2]; ctx.fillRect(0, top, W, C + 1); ctx.fillStyle = 'rgba(255,255,255,0.045)'; for (let c = r % 2; c < COLS; c += 2) ctx.fillRect(c * C, top, C, C); ctx.fillStyle = theme.edge; ctx.fillRect(0, top, W, 2);
      for (const c of row.blocks) { const x = colX(c); ctx.fillStyle = '#20293f'; ctx.fillRect(x - 17, y - 4, 34, 20); ctx.fillStyle = '#2f9a58'; ctx.fillRect(x - 14, y - 18, 28, 16); ctx.fillStyle = '#54d07f'; ctx.fillRect(x - 9, y - 21, 11, 8); }
    } else if (row.kind === 'road') {
      ctx.fillStyle = theme.road; ctx.fillRect(0, top, W, C + 1); ctx.fillStyle = theme.line; ctx.globalAlpha = 0.35; for (let x = 8; x < W; x += 54) ctx.fillRect(x, top, 24, 2); ctx.globalAlpha = 1;
    } else if (row.kind === 'water') {
      ctx.fillStyle = theme.water; ctx.fillRect(0, top, W, C + 1); ctx.fillStyle = 'rgba(255,255,255,0.13)'; for (let i = 0; i < 9; i++) ctx.fillRect(((i * 71 + r * 37 + t * row.spd * 0.6) % (W + 40) + W + 40) % (W + 40) - 30, top + 8 + (i * 13) % 30, 22, 2);
      for (const f of row.rafts) { const x = f.x - f.w / 2; ctx.fillStyle = '#4a2c18'; ctx.fillRect(x, top + 5, f.w, C - 8); ctx.fillStyle = '#8a5a34'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 2, top + 7 + k * 8, f.w - 4, 6); }
    } else if (row.kind === 'rail') {
      ctx.fillStyle = '#1c1a22'; ctx.fillRect(0, top, W, C + 1); ctx.fillStyle = '#4a3a30'; for (let x = 6; x < W; x += 26) ctx.fillRect(x, top + 6, 9, C - 12); ctx.fillStyle = '#9aa6c4'; ctx.fillRect(0, top + 11, W, 3); ctx.fillRect(0, top + C - 14, W, 3);
      if (row.t < 1.1 && Math.floor(t * 9) % 2 === 0) { ctx.fillStyle = 'rgba(255,42,74,0.4)'; ctx.fillRect(0, top, W, C); }
    } else {
      for (let c = 0; c < COLS; c++) { const k = row.tiles[c], j = k > 0 ? Math.sin(t * 50 + c) * 2 : 0; ctx.fillStyle = k < 0 ? '#050308' : theme.walk[c % 2]; ctx.fillRect(c * C + j, top, C, C + 1); if (k >= 0) { ctx.strokeStyle = k > 0 ? '#ff7a1a' : 'rgba(0,0,0,0.55)'; ctx.lineWidth = k > 0 ? 2.5 : 1.5; ctx.beginPath(); ctx.moveTo(c * C + 6 + j, top + 8); ctx.lineTo(c * C + 21 + j, top + 20); ctx.lineTo(c * C + 15 + j, top + 30); ctx.lineTo(c * C + 36 + j, top + 40); ctx.stroke(); } }
    }
    for (const q of row.items) {
      const x = colX(q.c), yy = y + Math.sin(t * 5 + q.c) * 2, col = { star: '#ffe44d', heal: '#44ff66', calm: '#9deaff', cache: '#ff44ee' }[q.kind]; ctx.fillStyle = '#071024'; ctx.beginPath(); ctx.arc(x, yy, 14, 0, TAU); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.fillText({ star: '✦', heal: '+', calm: '☕', cache: '⚡' }[q.kind], x, yy + 5.5);
    }
  }
  function drawTraffic(ctx, r, y) {
    const row = rows[r];
    if (row.cars) for (const c of row.cars) {
      if (c.x > W || c.x + c.w < 0) continue; const h = 30, yy = y - h / 2, f = row.spd > 0, still = freeze > 0 || sirenT < 0;
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(c.x + 2, yy + 5, c.w, h); ctx.fillStyle = c.col; ctx.fillRect(c.x, yy, c.w, h); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(c.x + (c.w > 80 ? (f ? 0 : 24) : 14), yy + 3, c.w > 80 ? c.w - 24 : c.w - 28, h - 6);
      ctx.fillStyle = '#bfe8ff'; ctx.fillRect(f ? c.x + c.w - 19 : c.x + 13, yy + 4, 6, h - 8); ctx.fillStyle = still ? '#ff2a4a' : '#fff6b8'; ctx.fillRect(f ? c.x + c.w - 4 : c.x, yy + 3, 4, 6); ctx.fillRect(f ? c.x + c.w - 4 : c.x, yy + h - 9, 4, 6);
      if (!still) { ctx.fillStyle = 'rgba(255,246,184,0.12)'; ctx.fillRect(f ? c.x + c.w : c.x - 34, yy + 1, 34, h - 2); }
    }
    if (row.kind === 'rail' && row.t <= 0) { const k = -row.t / 0.8, x = k * (W + 900) - 900; ctx.fillStyle = '#c8d2ea'; ctx.fillRect(x, y - 20, 860, 40); ctx.fillStyle = '#ff3355'; ctx.fillRect(x, y + 6, 860, 7); ctx.fillStyle = '#1a2444'; for (let i = 0; i < 15; i++) ctx.fillRect(x + 14 + i * 57, y - 13, 36, 13); }
  }
  function draw(ctx) {
    const sh = shake > 0 ? shake * 14 * (STORE.get().settings.shakeMult ?? 1) : 0; ctx.fillStyle = '#04050c'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(sh ? rnd(-sh, sh) : 0, sh ? rnd(-sh, sh) : 0); ctx.imageSmoothingEnabled = false;
    const a = Math.max(0, Math.floor(cam) - 4), b = Math.min(rows.length - 1, Math.ceil(cam) + 13);
    { const y = Y(rows.length - 1) - C / 2; if (y > 0) for (let i = 0; i < 14; i++) { const h = 60 + (i * 53) % 90; ctx.fillStyle = i % 2 ? '#0d1026' : '#12162f'; ctx.fillRect(i * 40 - 8, y - h, 42, h); ctx.fillStyle = theme.line; ctx.globalAlpha = 0.35; for (let k = 0; k < 4; k++) if ((i * 7 + k * 3) % 4) ctx.fillRect(i * 40 + 2 + (k % 2) * 14, y - h + 12 + k * 14, 6, 6); ctx.globalAlpha = 1; } } // the skyline past the plaza
    for (let r = b; r >= a; r--) drawRow(ctx, r, Y(r));
    for (const l of lamps) { const x = colX(l.c), y = Y(l.r); if (!l.lit) { ctx.fillStyle = `rgba(255,212,71,${0.18 + 0.12 * Math.sin(t * 6)})`; ctx.fillRect(x - C / 2, y - C / 2, C, C); } else { ctx.fillStyle = 'rgba(255,230,140,0.3)'; ctx.beginPath(); ctx.arc(x, y - 16, 36, 0, TAU); ctx.fill(); } ctx.fillStyle = '#8fa4ce'; ctx.fillRect(x + 13, y - 24, 4, 40); ctx.fillStyle = l.lit ? '#fff3b0' : '#39415c'; ctx.fillRect(x + 7, y - 34, 16, 12); }
    for (const z of zones) { const x = z.kind === 'row' ? 0 : z.c * C, w = z.kind === 'row' ? W : C, y = z.kind === 'col' ? Y(routeLen + 9) : Y(z.r) - C / 2, h = z.kind === 'col' ? 10 * C : C; if (z.warn > 0) { ctx.fillStyle = `rgba(255,42,74,${0.16 + 0.14 * Math.sin(t * 18)})`; ctx.fillRect(x, y, w, h); ctx.strokeStyle = '#ff2a4a'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); } else { ctx.fillStyle = spec.color; ctx.fillRect(x, y, w, h); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + w * 0.25, y + h * 0.25, w * 0.5, h * 0.5); } }
    for (let r = b; r >= a; r--) {
      const y = Y(r); for (const q of rows[r].people) { const x = colX(q.c), call = Math.floor(t * 3 + q.c) % 3 === 0; human(ctx, q.scared > 0 && q.px !== undefined ? x + (q.px - x) * q.scared / 1.2 : x, y, q, call ? 3 : 0, true); if (call) { ctx.fillStyle = '#fff'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center'; ctx.fillText('!', x + 13, y - 14); } }
      for (let i = line.length - 1; i >= 0; i--) if (line[i].spot.r === r) { const f = line[i], ph = Math.abs(f.py - r) + Math.abs(f.px - spotX(f.spot)) / C; human(ctx, f.px + (f.spot.r === p.spot.r && Math.abs(f.px - p.px) < 6 ? (i % 2 ? 9 : -9) * (1 + (i >> 1) * 0.4) : 0), Y(f.py), f, Math.min(1, ph) * 12, nerve < 35); }
      if (p.spot.r === r && !(p.inv > 0 && rushT <= 0 && Math.floor(t * 16) % 2 === 0)) {
        const y2 = Y(p.py) - (p.hop > 0 ? Math.sin(p.hop / 0.1 * Math.PI) * 10 : 0), img = SPR.getSprite(kit.sprite); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(p.px - 11, Y(p.py) + 11, 22, 5);
        ctx.fillStyle = kit.color; ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.arc(p.px, Y(p.py), 23, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.save(); ctx.translate(p.px, y2); ctx.scale(p.face, 1); ctx.drawImage(img, -16, -24, 32, 38); ctx.restore();
        if (p.shields > 0 || godMode || rushT > 0) { ctx.strokeStyle = rushT > 0 ? '#a855ff' : godMode ? '#44ff66' : '#38e8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.px, y2 - 4, 25, 0, TAU); ctx.stroke(); }
      }
      drawTraffic(ctx, r, y);
    }
    if (beam > 0) { ctx.strokeStyle = `rgba(255,240,170,${beam / 0.6})`; ctx.lineWidth = 16 * beam / 0.6; ctx.beginPath(); ctx.moveTo(p.px, Y(p.py)); ctx.lineTo(boss.x, Y(routeLen + 9)); ctx.stroke(); }
    if (boss && !boss.dead) { const y = Y(routeLen + 9) - 14 + Math.sin(t * 2.4) * 5, im = boss.flash > 0 && SPR.getFlashSprite(spec.sprite) ? SPR.getFlashSprite(spec.sprite) : SPR.getSprite(spec.sprite); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(boss.x - 50, y + 46, 100, 8); ctx.drawImage(im, boss.x - 62, y - 48, 124, 96); if (boss.stun > 0) { ctx.fillStyle = '#ffb347'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.fillText('✦ STUNNED ✦', boss.x, y + 64); } }
    for (const g of ghosts) { const y = Y(g.r); for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 3 ? '#e8d8ff' : spec.color; ctx.fillRect(g.x - 16 + Math.random() * 30, y - 20 + Math.random() * 34, 7, 3); } }
    if (phase === 'route' && Y(wall) < H) { // the static: where the route has already closed
      const y = Y(wall) - C / 2; ctx.fillStyle = 'rgba(10,4,24,0.93)'; ctx.fillRect(0, y, W, H); for (let i = 0; i < 90; i++) { ctx.fillStyle = i % 4 ? 'rgba(190,170,255,0.5)' : '#ff44ee'; ctx.fillRect(Math.random() * W, y + Math.random() ** 2 * 150, 4 + Math.random() * 22, 2); } ctx.fillStyle = '#ff44ee'; ctx.fillRect(0, y - 2 + Math.random() * 3, W, 3);
    }
    if (DIR.has('fog') && phase === 'route') { const y = Y(p.py + 5); const g = ctx.createLinearGradient(0, y - 110, 0, y + 40); g.addColorStop(0, 'rgba(176,190,214,0.97)'); g.addColorStop(1, 'rgba(176,190,214,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(0, y + 40)); }
    for (const q of parts) { ctx.globalAlpha = Math.min(1, q.life * 3); ctx.fillStyle = q.col; ctx.fillRect(q.x, q.y, q.sz, q.sz); } ctx.globalAlpha = 1;
    if (freeze > 0) { ctx.fillStyle = 'rgba(255,179,71,0.09)'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
    ctx.textAlign = 'center'; for (const q of pops) { ctx.globalAlpha = Math.min(1, q.life * 2); ctx.font = 'bold 15px monospace'; ctx.fillStyle = '#000'; ctx.fillText(q.text, q.x + 1.5, q.y + 1.5); ctx.fillStyle = q.col; ctx.fillText(q.text, q.x, q.y); } ctx.globalAlpha = 1;
    hud(ctx);
  }
  function bar(ctx, x, y, w, h, k, col) { ctx.fillStyle = '#131a34'; ctx.fillRect(x, y, w, h); ctx.fillStyle = col; ctx.fillRect(x, y, w * clamp(k, 0, 1), h); }
  function hud(ctx) {
    ctx.fillStyle = 'rgba(4,8,20,0.88)'; ctx.fillRect(0, 0, W, 42); ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = theme.line; ctx.fillText(opts.single ? theme.name : `DISTRICT ${district} • ${theme.name}`, 12, 17);
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd447'; ctx.fillText(`SCORE ${score.toLocaleString()}`, W - 12, 17);
    if (phase === 'route') { bar(ctx, 12, 26, 300, 8, p.spot.r / routeLen, '#44ff99'); ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillText('TO THE PLAZA', 320, 34); }
    if (boss && !boss.dead) { ctx.fillStyle = 'rgba(8,4,16,0.9)'; ctx.fillRect(10, 48, W - 20, 36); ctx.strokeStyle = spec.color; ctx.lineWidth = 1.5; ctx.strokeRect(10, 48, W - 20, 36); bar(ctx, 18, 69, W - 36, 9, boss.hp / boss.maxHp, boss.stun > 0 ? '#ffb347' : spec.color); ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(`${spec.name} — ${spec.challenge}`.slice(0, 84), 18, 62); }
    ctx.fillStyle = 'rgba(4,8,20,0.9)'; ctx.fillRect(0, H - 56, W, 56);
    for (let i = 0; i < p.maxHp; i++) { ctx.fillStyle = i < p.hp ? '#44ff66' : '#1f2b48'; ctx.fillRect(12 + i * 13, H - 48, 10, 11); } for (let i = 0; i < p.shields; i++) { ctx.fillStyle = '#38e8ff'; ctx.fillRect(12 + i * 9, H - 33, 6, 5); }
    const shaky = nerve < 35 && line.length; bar(ctx, 160, H - 48, 120, 12, nerve / 100, panicT > 0 || (shaky && Math.floor(t * 8) % 2) ? '#ff3355' : nerve < 60 ? '#ffd447' : '#38a8ff'); ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(shaky ? 'SLOW DOWN!' : 'NERVE', 220, H - 38.5);
    ctx.textAlign = 'left'; ctx.font = 'bold 10px monospace'; ctx.fillStyle = line.length >= maxLine() ? '#ffd447' : '#44ff99'; ctx.fillText(`LINE ${line.length}/${maxLine()}  SAFE ${saved}`, 160, H - 25);
    for (const [k, v, x, y, c] of [['[SPACE] CALL', p.whistle, 296, 39, '#44ff66'], ['[E] FLARE', p.flare, 406, 39, '#ffb347'], ['[SHIFT] DASH', p.dash, 296, 25, '#00ffdd']]) { ctx.fillStyle = v <= 0 ? c : '#7c8fb8'; ctx.fillText(v <= 0 ? k : `${k} ${v.toFixed(1)}`, x, H - y); }
    ctx.textAlign = 'center'; ctx.font = '9.5px monospace'; ctx.fillStyle = '#8fa4ce'; ctx.fillText('WASD HOP • SPACE CALL THE LINE IN • SHIFT DASH • E FLARE • P PAUSE', W / 2, H - 9);
    if (countdown > 0) { ctx.font = 'bold 34px monospace'; ctx.fillStyle = '#ffd447'; ctx.fillText(countdown > 0.5 ? 'READY' : 'GO!', W / 2, 230); }
    if (paused && !(window.NV_UI && window.NV_UI.isDraftOpen())) { ctx.fillStyle = 'rgba(0,0,12,0.75)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#44ff99'; ctx.font = 'bold 30px monospace'; ctx.fillText('CROSSING PAUSED', W / 2, H / 2 - 12); ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME • ESC: RETURN TO CITADEL', W / 2, H / 2 + 20); }
  }

  const assist = {
    strike: (k) => { const a = Math.floor(cam) - 4; for (let r = Math.max(0, a); r < Math.min(rows.length, a + 18); r++) if (rows[r].cars) for (const c of rows[r].cars) if (c.x > -c.w && c.x < W) { burst(c.x + c.w / 2, Y(r), ['#ffd447', '#ff7a1a', '#fff'], 5, 200); c.x = rows[r].spd > 0 ? -WRAP - Math.random() * 60 : W + WRAP - Math.random() * 60; } ghosts = []; if (boss && !boss.dead) hurtBoss(boss.maxHp * 0.1 * k, 'STRAFED!'); shake = 0.5; },
    clear: () => { zones = []; ghosts = []; }, guard: (n) => { p.shields = Math.min(8, p.shields + n); p.hp = Math.min(p.maxHp, p.hp + 1); }, rush: (s) => { rushT = s; }, slow: (s) => { slowT = s; }
  };
  return {
    start, stop, update, draw, assist, isLow: () => p.hp <= 1 && p.maxHp > 1,
    isActive: () => active, isPaused: () => paused, setPaused: (v) => { paused = v; },
    setGodMode: (g) => { godMode = !!g; },
    endRun: () => finish(false),
    killAll: () => { zones = []; ghosts = []; if (boss && !boss.dead) { boss.intro = 0; boss.hp = 0; bossDown(); } },
    jumpToBoss: () => { if (active && phase === 'route') { p.spot = { r: routeLen, c: 5 }; p.py = routeLen; for (const f of line) f.spot = { r: routeLen, c: 5 }; } },
    // Read-only view for the automated smoke test
    inspect: () => ({ p, rows, line, boss, lamps, zones, ghosts, phase, routeLen, wall, nerve, saved, lost, district, freeze, spotX, toCol, landing, C, W }),
    getHudContext: () => ({ mode: 'CROSSING', stage: district }),
    cooldowns: () => ({ ' ': p.whistle, shift: p.dash, e: p.flare })
  };
})();
