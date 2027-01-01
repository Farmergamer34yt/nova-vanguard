window.NV_LABYRINTH = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const DIR   = window.NV_DIRECTOR;
  const FX    = window.NV_FX;

  const W = 540, H = 720;
  const TILE = 32;
  const COLS = 37, ROWS = 29; // Huge 1184 x 928 scrollable mega-maze!
  const WORLD_W = COLS * TILE, WORLD_H = ROWS * TILE;

  // Tile types: 0=empty, 1=wall, 2=pellet, 3=power_pellet, 4=boss_gate, 5=boss_floor, 6=warp
  let grid = new Uint8Array(COLS * ROWS);
  let explored = new Uint8Array(COLS * ROWS);

  // Direction vectors: 0=none, 1=R, 2=L, 3=U, 4=D
  const DX = [0, 1, -1, 0, 0];
  const DY = [0, 0, 0, -1, 1];

  // Runtime state
  let active = false, paused = false, godMode = false;
  let floorNum = 1, tGlobal = 0, shakeT = 0;
  let camX = 0, camY = 0;
  let onFinishCb = null, onDraftCb = null, singleFloorClear = false, bossNameOverride = null;

  let baseBonuses = {}, runBonuses = {};
  let runScore = 0, runCredits = 0, pelletsEaten = 0, totalPellets = 0, pelletsToOpenGate = 0;
  let ghostsEatenRun = 0, bossesDefeatedRun = 0, combo = 0, comboTimer = 0;
  let gateOpen = false, inBossRoom = false, bossDefeated = false;

  // Boss Room bounds (tiles)
  const BOSS_C0 = 13, BOSS_C1 = 23, BOSS_R0 = 10, BOSS_R1 = 18;
  const GATE_C = 18, GATE_R = 18;

  const pac = {
    x: 0, y: 0, dir: 1, wantDir: 1,
    lives: 3, maxLives: 3, shields: 0, invuln: 0,
    frenzy: 0, freezeTimer: 0, speedBuff: 0,
    dashCd: 0, dashTimer: 0, blastCd: 0,
    pelletSiphonCnt: 0
  };

  let ghosts = [];      // { x, y, dir, homeX, homeY, sprite, color, state:'CHASE'|'SCARED'|'DEAD', speed, speedMul, isBossMinion }
  let vaultOrbs = [];   // { x, y, kind:'draft'|'fruit'|'subterra', taken, col }
  let blasts = [];      // { x, y, vx, vy, life, col }
  let decoys = [];      // { x, y, life }
  let particles = [];
  let pacTrail = [];
  let startGrace = 0, rushT = 0, hpMult = 1;
  let popups = [];
  let boss = null;      // { spec, x, y, hp, maxHp, switches:[{x,y,on}], vulnerableTimer, laserAng, laserCd, flash }
  let portal = null;    // { x, y }

  function idx(c, r) { return r * COLS + c; }
  function tileAt(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return 1;
    return grid[r * COLS + c];
  }
  function isWalkable(c, r, allowGate = false) {
    const t = tileAt(c, r);
    if (t === 1) return false;
    if (t === 4 && !gateOpen && !allowGate) return false;
    return true;
  }

  function effStat(k) { return (baseBonuses[k] || 0) + (runBonuses[k] || 0); }

  function addPop(x, y, text, col = '#ffe038') {
    if (popups.length > 24) popups.shift();
    popups.push({ x, y, text, col, life: 0.95 });
  }
  function spawnPt(x, y, cols, cnt = 10) {
    for (let i = 0; i < cnt; i++) {
      if (particles.length > 140) particles.shift();
      const a = Math.random() * 6.283185, sp = 50 + Math.random() * 140;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, col: cols[(Math.random() * cols.length) | 0], life: 0.25 + Math.random() * 0.25, sz: 2.5 + Math.random() * 2.5 });
    }
  }
  function earnStar(base) {
    const mult = 1 + effStat('labLoot') + (baseBonuses.credit || 0) + (DIR.has('gilded') ? 1 : 0);
    const amt = Math.max(1, Math.round(base * mult));
    runCredits += amt; STORE.addCredits(amt);
    const csEl = document.getElementById('cs-val');
    if (csEl) csEl.textContent = STORE.get().credits.toLocaleString();
    return amt;
  }

  // ---------------------------------------------------------
  // PROCEDURAL HUGE INTERCONNECTED MEGA-MAZE GENERATOR
  // ---------------------------------------------------------
  function generateFloor(fl) {
    grid.fill(1);
    explored.fill(effStat('labFullMap') > 0 ? 1 : 0);
    ghosts = []; vaultOrbs = []; blasts = []; decoys = []; particles = []; popups = [];
    gateOpen = false; inBossRoom = false; bossDefeated = false; portal = null;

    // 1. Carve recursive-backtracker maze on odd coordinates (avoiding central Boss Chamber)
    const inBossBox = (c, r) => c >= BOSS_C0 - 1 && c <= BOSS_C1 + 1 && r >= BOSS_R0 - 1 && r <= BOSS_R1 + 1;
    const stack = [[1, 1]];
    grid[idx(1, 1)] = 2;

    while (stack.length > 0) {
      const [cx, cy] = stack[stack.length - 1];
      const dirs = [[2,0],[-2,0],[0,2],[0,-2]];
      // Shuffle directions
      for (let i = dirs.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const tmp = dirs[i]; dirs[i] = dirs[j]; dirs[j] = tmp; }
      let carved = false;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && !inBossBox(nx, ny) && grid[idx(nx, ny)] === 1) {
          grid[idx(cx + dx / 2, cy + dy / 2)] = 2;
          grid[idx(nx, ny)] = 2;
          stack.push([nx, ny]);
          carved = true; break;
        }
      }
      if (!carved) stack.pop();
    }

    // 2. Braid dead ends & carve classic Pac-Man loops so chases feel super fluid & tactical!
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (grid[idx(c, r)] !== 1 || inBossBox(c, r)) continue;
        const hOpen = grid[idx(c - 1, r)] !== 1 && grid[idx(c + 1, r)] !== 1;
        const vOpen = grid[idx(c, r - 1)] !== 1 && grid[idx(c, r + 1)] !== 1;
        if ((hOpen || vOpen) && Math.random() < 0.24) grid[idx(c, r)] = 2;
      }
    }

    // 3. Carve outer ring perimeter corridor & Horizontal Warp Tunnels on row 14!
    for (let c = 1; c < COLS - 1; c++) { grid[idx(c, 1)] = 2; grid[idx(c, ROWS - 2)] = 2; }
    for (let r = 1; r < ROWS - 1; r++) { grid[idx(1, r)] = 2; grid[idx(COLS - 2, r)] = 2; }
    const warpR = 14;
    grid[idx(0, warpR)] = 6; grid[idx(1, warpR)] = 2; grid[idx(2, warpR)] = 2;
    grid[idx(COLS - 1, warpR)] = 6; grid[idx(COLS - 2, warpR)] = 2; grid[idx(COLS - 3, warpR)] = 2;

    // 4. Carve the Grand Central BOSS CHAMBER + Boss Gate at bottom center (GATE_C, GATE_R)!
    for (let r = BOSS_R0; r <= BOSS_R1; r++) {
      for (let c = BOSS_C0; c <= BOSS_C1; c++) {
        const isBorder = (r === BOSS_R0 || r === BOSS_R1 || c === BOSS_C0 || c === BOSS_C1);
        grid[idx(c, r)] = isBorder ? 1 : 5;
      }
    }
    // Internal boss chamber tactical pillars
    grid[idx(BOSS_C0 + 3, BOSS_R0 + 3)] = 1; grid[idx(BOSS_C1 - 3, BOSS_R0 + 3)] = 1;
    grid[idx(BOSS_C0 + 3, BOSS_R1 - 3)] = 1; grid[idx(BOSS_C1 - 3, BOSS_R1 - 3)] = 1;
    // Boss Gate & entrance corridor
    grid[idx(GATE_C, GATE_R)] = 4;
    for (let r = GATE_R + 1; r <= GATE_R + 3 && r < ROWS - 1; r++) grid[idx(GATE_C, r)] = 2;
    for (let c = BOSS_C0; c <= BOSS_C1; c++) grid[idx(c, GATE_R + 1)] = 2;

    // 5. Place Power Pellets across the huge map (6 base + skill bonuses!)
    const pwrCoords = [[2,2],[COLS-3,2],[2,ROWS-3],[COLS-3,ROWS-3],[18,2],[18,ROWS-3],[6,14],[COLS-7,14]];
    const pwrCount = Math.min(pwrCoords.length, 6 + effStat('labExtraPwr'));
    for (let i = 0; i < pwrCount; i++) {
      const [pc, pr] = pwrCoords[i];
      grid[idx(pc, pr)] = 3;
    }

    // 6. Place 3 Roguelike Vault Power-Up Draft Orbs + Fruits + Secret Subterra Drill Teaser!
    const draftSpots = [[5, 5], [COLS - 6, 5], [COLS - 6, ROWS - 6]];
    for (const [vc, vr] of draftSpots) {
      grid[idx(vc, vr)] = 0;
      vaultOrbs.push({ x: (vc + 0.5) * TILE, y: (vr + 0.5) * TILE, kind: 'draft', taken: false, col: '#00ffdd' });
    }
    const fruitCount = 3 + effStat('labFruits') * 2;
    for (let k = 0; k < fruitCount; k++) {
      const fc = 3 + ((k * 7) % (COLS - 6)), fr = 3 + ((k * 5) % (ROWS - 6));
      if (!inBossBox(fc, fr) && grid[idx(fc, fr)] === 2) {
        vaultOrbs.push({ x: (fc + 0.5) * TILE, y: (fr + 0.5) * TILE, kind: 'fruit', taken: false, col: '#ff44ee' });
      }
    }
    // Hidden Subterra Deep-Drill Teaser Token in lower-left corner!
    grid[idx(3, ROWS - 4)] = 0;
    vaultOrbs.push({ x: 3.5 * TILE, y: (ROWS - 3.5) * TILE, kind: 'subterra', taken: false, col: '#ff9922' });

    // Count total pellets & set Boss Gate unlock threshold (~38% of pellets!)
    totalPellets = 0;
    for (let i = 0; i < grid.length; i++) if (grid[i] === 2 || grid[i] === 3) totalPellets++;
    pelletsEaten = 0;
    const red = Math.min(0.45, effStat('labGateRed'));
    pelletsToOpenGate = Math.max(25, Math.round(totalPellets * (0.36 * (1 - red))));

    // 7. Spawn Player at bottom-center entrance
    pac.x = (GATE_C + 0.5) * TILE;
    pac.y = (ROWS - 2.5) * TILE;
    pac.dir = 1; pac.wantDir = 1;
    pac.invuln = 1.6; pac.frenzy = 0;

    // 8. Spawn Hunter Ghosts patrolling the mega-maze!
    const gSprites = ['labyrinth/ghost_red', 'labyrinth/ghost_pink', 'labyrinth/ghost_cyan', 'labyrinth/ghost_amber'];
    const gCols = ['#ff2a55', '#ff66dd', '#00ffdd', '#ffaa22'];
    const gCount = Math.min(12, 5 + fl * 2 + (DIR.has('gilded') ? 2 : 0));
    const spawnPts = [[3,3],[COLS-4,3],[3,ROWS-4],[COLS-4,ROWS-4],[10,5],[COLS-11,5],[6,22],[COLS-7,22],[18,5],[8,14],[COLS-9,14],[18,22]];
    for (let k = 0; k < gCount; k++) {
      const [gc, gr] = spawnPts[k % spawnPts.length];
      grid[idx(gc, gr)] = 2;
      ghosts.push({
        x: (gc + 0.5) * TILE, y: (gr + 0.5) * TILE,
        homeX: (gc + 0.5) * TILE, homeY: (gr + 0.5) * TILE,
        dir: 1 + (k % 4), sprite: gSprites[k % 4], color: gCols[k % 4],
        state: 'CHASE', speed: 108 + fl * 11 + (k % 3) * 8, respawnCd: 0, isBossMinion: false
      });
    }

    if (DIR.has('ghostking')) ghosts.push({ x: 18.5 * TILE, y: 5.5 * TILE, homeX: 18.5 * TILE, homeY: 5.5 * TILE, dir: 1, sprite: 'labyrinth/ghost_king', color: '#ff44ee', state: 'CHASE', speed: 142 + fl * 6, respawnCd: 0, isBossMinion: false, king: true });

    // 9. Setup Boss Chamber Challenge!
    const bList = (CFG.LABYRINTH && CFG.LABYRINTH.bosses) || [{ id:'neon_warden', name:'THE NEON WARDEN', color:'#ff2a55', challenge:'ACTIVATE 4 CIRCUIT SWITCHES!', switches:4, coreHp:3, bounty:320 }];
    const bSpec = bList[(fl - 1) % bList.length];
    const swCoords = [
      [BOSS_C0 + 1, BOSS_R0 + 1], [BOSS_C1 - 1, BOSS_R0 + 1],
      [BOSS_C0 + 1, BOSS_R1 - 1], [BOSS_C1 - 1, BOSS_R1 - 1],
      [GATE_C, BOSS_R0 + 1]
    ];
    const switches = [];
    for (let s = 0; s < Math.min(swCoords.length, bSpec.switches || 4); s++) {
      switches.push({ x: (swCoords[s][0] + 0.5) * TILE, y: (swCoords[s][1] + 0.5) * TILE, on: false });
    }
    const bx0 = (GATE_C + 0.5) * TILE, by0 = ((BOSS_R0 + BOSS_R1) * 0.5 + 0.5) * TILE;
    const effSpec = bossNameOverride ? { ...bSpec, name: bossNameOverride } : bSpec;
    boss = {
      spec: effSpec, x: bx0, y: by0, originX: bx0, originY: by0,
      hp: Math.max(1, Math.round((bSpec.coreHp + Math.floor((fl - 1) / 7)) * hpMult)),
      maxHp: Math.max(1, Math.round((bSpec.coreHp + Math.floor((fl - 1) / 7)) * hpMult)),
      switches, vulnerableTimer: 0, laserAng: 0, laserHot: 0,
      pulseR: 0, pulseCd: 2.4, teleCd: 3.6, flash: 0, chillHit: 0
    };
  }

  function start(opts) {
    active = true; paused = false; tGlobal = 0; shakeT = 0; rushT = 0; hpMult = (opts && opts.hpMult) || 1;
    floorNum = (opts && opts.floor) || 1;
    onFinishCb = (opts && opts.onFinish) || null;
    onDraftCb = (opts && opts.onDraft) || null;
    singleFloorClear = !!(opts && opts.singleFloorClear);
    bossNameOverride = (opts && opts.bossNameOverride) || null;

    baseBonuses = STORE.getSkillTreeBonuses('labyrinth');
    runBonuses = {};
    pac.maxLives = 3 + effStat('labLives');
    pac.lives = pac.maxLives;
    pac.shields = effStat('labShield') + ((opts && opts.bonusShield) || 0);
    pac.dashCd = 0; pac.dashTimer = 0; pac.blastCd = 0; pac.freezeTimer = 0; pac.speedBuff = 0;
    runScore = 0; runCredits = 0; ghostsEatenRun = 0; bossesDefeatedRun = 0; combo = 0; comboTimer = 0;

    startGrace = 0.25; pacTrail = [];
    generateFloor(floorNum);
    AUDIO.playSfx('stage_start', 0.85);
    AUDIO.playBgm('bgm_labyrinth', 1.1);

    if ((effStat('labStartDraft') > 0 || (opts && opts.forceStartDraft)) && onDraftCb) {
      openMazeDraft((opts && opts.forceStartDraft) ? 'CAMPAIGN INFILTRATION // HACKER DRAFT' : 'ARCHITECT OF MAZES // STARTING DRAFT');
    }
  }

  function stop() { active = false; }

  function openMazeDraft(title) {
    if (!onDraftCb) return;
    paused = true;
    AUDIO.playSfx('draft', 0.85);
    const pool = [...((CFG.LABYRINTH && CFG.LABYRINTH.powerups) || [])];
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      picks.push(pool.splice((Math.random() * pool.length) | 0, 1)[0]);
    }
    onDraftCb(title, picks, (chosen) => {
      if (chosen && chosen.fx) {
        for (const [k, v] of Object.entries(chosen.fx)) {
          if (k === 'addLabShield') pac.shields = Math.min(6, pac.shields + v);
          else runBonuses[k] = (runBonuses[k] || 0) + v;
        }
        if (effStat('labFullMap') > 0) explored.fill(1);
        AUDIO.playSfx('buy', 0.9);
        addPop(pac.x, pac.y - 20, `${chosen.icon} ${chosen.name}!`, chosen.color);
      }
      paused = false;
    });
  }

  function damagePac() {
    if (godMode || pac.invuln > 0 || pac.dashTimer > 0) return;
    if (pac.shields > 0) {
      pac.shields--; pac.invuln = 1.6; shakeT = 0.25;
      AUDIO.playSfx('shield', 0.9);
      spawnPt(pac.x, pac.y, ['#38e8ff', '#fff'], 14);
      addPop(pac.x, pac.y - 18, 'SHIELD ABSORB!', '#38e8ff');
      if (effStat('labHitFreeze') > 0) pac.freezeTimer = Math.max(pac.freezeTimer, effStat('labHitFreeze'));
      return;
    }
    DIR.hit(); pac.lives--; pac.invuln = 2.0; shakeT = 0.35; combo = 0;
    AUDIO.playSfx('player_die', 0.95);
    spawnPt(pac.x, pac.y, ['#ffe038', '#ff3355', '#fff'], 22);
    if (pac.lives <= 0) {
      finishRun(false);
    } else if (!inBossRoom) {
      pac.x = (GATE_C + 0.5) * TILE; pac.y = (ROWS - 2.5) * TILE;
    }
  }

  function triggerPhaseDash() {
    if (pac.dashCd > 0) return;
    pac.dashCd = Math.max(1.4, 3.6 * (1 - Math.min(0.6, effStat('labDashCdr'))));
    pac.dashTimer = 0.24;
    AUDIO.playSfx('rover_dash', 0.8);
    spawnPt(pac.x, pac.y, ['#00ffdd', '#ffe038'], 10);
    if (effStat('labDecoy') > 0) decoys.push({ x: pac.x, y: pac.y, life: 4.5 });

    // Wall-Phase Step: blink 2 tiles forward straight through a single thin maze wall!
    if (effStat('labWallPhase') > 0 && pac.dir > 0) {
      const c = Math.floor(pac.x / TILE), r = Math.floor(pac.y / TILE);
      const tc = c + DX[pac.dir] * 2, tr = r + DY[pac.dir] * 2;
      if (tc > 0 && tc < COLS - 1 && tr > 0 && tr < ROWS - 1 && isWalkable(tc, tr)) {
        pac.x = (tc + 0.5) * TILE; pac.y = (tr + 0.5) * TILE;
        AUDIO.playSfx('lab_warp', 0.7);
        spawnPt(pac.x, pac.y, ['#a855ff', '#00ffdd'], 14);
      }
    }
  }

  function triggerPlasmaChomp() {
    if (pac.blastCd > 0) return;
    pac.blastCd = Math.max(2.2, 5.5 * (1 - Math.min(0.6, effStat('labSkillCdr'))));
    AUDIO.playSfx('laser', 0.8);
    const dirs = effStat('labCannonDmg') >= 3 ? [1, 2, 3, 4] : [pac.dir || 1];
    for (const d of dirs) {
      blasts.push({ x: pac.x, y: pac.y, vx: DX[d] * 420, vy: DY[d] * 420, life: 0.9, col: '#ff44ee' });
    }
  }

  function finishRun(victory) {
    active = false;
    const d = STORE.get();
    if (runScore > d.highScore) d.highScore = runScore;
    const xp = Math.round(runScore / 22 + ghostsEatenRun * 18 + bossesDefeatedRun * 260);
    const rankRes = STORE.addXp(xp);
    STORE.save();
    if (onFinishCb) onFinishCb({
      victory, isLabyrinth: true, score: runScore, creditsEarned: runCredits, xpEarned: xp,
      floorNum, ghostsEaten: ghostsEatenRun, bossesSlain: bossesDefeatedRun, rankResult: rankRes
    });
  }

  function eatGhost(g) {
    g.state = 'DEAD'; g.respawnCd = g.king ? 14 : 5.5; g.respawnMax = g.respawnCd; DIR.style(g.king ? 150 : 32); FX.shock(g.x - camX, g.y - camY, g.color, g.king ? 190 : 80, 0.35);
    if (g.king) { runScore += 4000; const b = earnStar(140); addPop(g.x, g.y - 30, `♛ KING'S RANSOM +${b}✦`, '#ffd447'); FX.confetti(g.x - camX, g.y - camY, '#ffd447', 26); }
    ghostsEatenRun++; combo++; comboTimer = 4.0;
    const d = STORE.get(); d.stats.ghostsEaten = (d.stats.ghostsEaten || 0) + 1;
    const pts = 400 * Math.min(8, combo);
    runScore += pts;
    const gloot = Math.round(14 * (1 + effStat('labGhostLoot')));
    earnStar(gloot);
    AUDIO.playSfx('lab_ghost_eat', 0.85);
    spawnPt(g.x, g.y, [g.color, '#00ffdd', '#fff'], 14);
    addPop(g.x, g.y - 10, `+${pts}!`, '#00ffdd');
    if (effStat('labEatExt') > 0 && pac.frenzy > 0) pac.frenzy += effStat('labEatExt');

    // Chain Devour: shock & eat another nearby frightened ghost!
    if (effStat('labChainEat') > 0) {
      const nb = ghosts.find(g2 => g2 !== g && g2.state === 'SCARED' && Math.hypot(g2.x - g.x, g2.y - g.y) < 170);
      if (nb) { nb.state = 'DEAD'; nb.respawnCd = 5.5; ghostsEatenRun++; runScore += 400; earnStar(12); spawnPt(nb.x, nb.y, ['#ffe038', '#fff'], 10); }
    }
  }

  function update(dt, keys, wasJustPressed) {
    if (!active || paused) return;
    tGlobal += dt;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    if (pac.invuln > 0) pac.invuln = Math.max(0, pac.invuln - dt);
    if (pac.frenzy > 0) {
      pac.frenzy = Math.max(0, pac.frenzy - dt);
      if (pac.frenzy === 0) for (const g of ghosts) if (g.state === 'SCARED') g.state = 'CHASE';
    }
    if (pac.freezeTimer > 0) pac.freezeTimer = Math.max(0, pac.freezeTimer - dt);
    if (pac.speedBuff > 0) pac.speedBuff = Math.max(0, pac.speedBuff - dt);
    if (rushT > 0) { rushT -= dt; pac.invuln = Math.max(pac.invuln, 0.1); }
    const cdt = dt * (DIR.has('surge') ? 2 : 1), haste = DIR.has('overclock') ? 1.2 : 1;
    if (pac.dashCd > 0) pac.dashCd = Math.max(0, pac.dashCd - cdt);
    if (pac.dashTimer > 0) pac.dashTimer = Math.max(0, pac.dashTimer - dt);
    if (pac.blastCd > 0) pac.blastCd = Math.max(0, pac.blastCd - cdt);
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }

    // Input Direction Buffering (ultra-smooth Pac-Man cornering!)
    if (keys['d'] || keys['arrowright']) pac.wantDir = 1;
    else if (keys['a'] || keys['arrowleft']) pac.wantDir = 2;
    else if (keys['w'] || keys['arrowup']) pac.wantDir = 3;
    else if (keys['s'] || keys['arrowdown']) pac.wantDir = 4;

    if (startGrace > 0) startGrace -= dt;
    if (startGrace <= 0 && (wasJustPressed('shift') || wasJustPressed(' '))) triggerPhaseDash();
    if (wasJustPressed('e') || wasJustPressed('q')) triggerPlasmaChomp();

    // Move Player along grid with smooth corner assist!
    const chillSlow = (boss && boss.chillHit > 0) ? 0.58 : 1.0;
    const baseSpd = 152 * haste * (rushT > 0 ? 1.45 : 1) * chillSlow * (1 + effStat('labSpd')) * (pac.dashTimer > 0 ? 2.25 : 1) * (pac.speedBuff > 0 ? 1.35 : 1) * (pac.frenzy > 0 ? 1.12 : 1);
    const curC = Math.floor(pac.x / TILE), curR = Math.floor(pac.y / TILE);
    const centerX = (curC + 0.5) * TILE, centerY = (curR + 0.5) * TILE;

    // Allow instant 180 reversal anytime
    const isOpp = (pac.dir === 1 && pac.wantDir === 2) || (pac.dir === 2 && pac.wantDir === 1) || (pac.dir === 3 && pac.wantDir === 4) || (pac.dir === 4 && pac.wantDir === 3);
    if (isOpp) pac.dir = pac.wantDir;
    else if (pac.wantDir !== pac.dir) {
      const nc = curC + DX[pac.wantDir], nr = curR + DY[pac.wantDir];
      if (isWalkable(nc, nr) && Math.abs(pac.x - centerX) < 8 && Math.abs(pac.y - centerY) < 8) {
        pac.x = centerX; pac.y = centerY; pac.dir = pac.wantDir;
      }
    }

    const nx = pac.x + DX[pac.dir] * baseSpd * dt;
    const ny = pac.y + DY[pac.dir] * baseSpd * dt;
    const aheadC = Math.floor((nx + DX[pac.dir] * 12) / TILE);
    const aheadR = Math.floor((ny + DY[pac.dir] * 12) / TILE);

    if (isWalkable(aheadC, aheadR)) {
      pac.x = nx; pac.y = ny;
      // Gently center perpendicular axis
      if (DX[pac.dir] !== 0) pac.y += (centerY - pac.y) * Math.min(1, dt * 14);
      if (DY[pac.dir] !== 0) pac.x += (centerX - pac.x) * Math.min(1, dt * 14);
    } else {
      pac.x = centerX; pac.y = centerY;
    }

    // Horizontal Warp Tunnels!
    const pC = Math.floor(pac.x / TILE), pR = Math.floor(pac.y / TILE);
    if (tileAt(pC, pR) === 6) {
      pac.x = (pC <= 1 ? (COLS - 2.5) : 1.5) * TILE;
      AUDIO.playSfx('lab_warp', 0.75);
      if (effStat('labWarpBoost') > 0) { pac.speedBuff = 3.0; pac.invuln = Math.max(pac.invuln, 1.5); }
    }

    // Fog-of-War Exploration Reveal around Player!
    const visR = DIR.has('blackout') ? 3 : 5;
    for (let rr = Math.max(0, pR - visR); rr <= Math.min(ROWS - 1, pR + visR); rr++) {
      for (let cc = Math.max(0, pC - visR); cc <= Math.min(COLS - 1, pC + visR); cc++) explored[idx(cc, rr)] = 1;
    }

    // Eat Pellets & Power Pellets (including Pellet Magnet Radius!)
    const magTiles = Math.min(3, effStat('labMagnet'));
    for (let rr = Math.max(1, pR - magTiles); rr <= Math.min(ROWS - 2, pR + magTiles); rr++) {
      for (let cc = Math.max(1, pC - magTiles); cc <= Math.min(COLS - 2, pC + magTiles); cc++) {
        if ((cc - pC) ** 2 + (rr - pR) ** 2 > (magTiles + 0.4) ** 2) continue;
        const tv = grid[idx(cc, rr)];
        if (tv === 2 || tv === 3) {
          grid[idx(cc, rr)] = 0;
          pelletsEaten++;
          runScore += (tv === 3 ? 150 : 20) * (DIR.has('blackout') ? 2 : 1); DIR.style(tv === 3 ? 18 : 1.5);
          earnStar(tv === 3 ? 8 : 1);
          if (effStat('labPelletShd') > 0 && ++pac.pelletSiphonCnt >= effStat('labPelletShd')) {
            pac.pelletSiphonCnt = 0; pac.shields = Math.min(6, pac.shields + 1);
            addPop(pac.x, pac.y - 16, '+1 SHIELD', '#38e8ff');
          }
          if (tv === 3) {
            pac.frenzy = Math.max(pac.frenzy, 6.5 + effStat('labFrenzy'));
            AUDIO.playSfx('lab_power', 0.9);
            if (effStat('labPowerStun') > 0) pac.freezeTimer = Math.max(pac.freezeTimer, 2.5);
            for (const g of ghosts) if (g.state === 'CHASE') g.state = 'SCARED';
            addPop(pac.x, pac.y - 18, '⚡ POWER FRENZY!', '#00ffdd');
          } else {
            AUDIO.playSfx('lab_chomp', 0.35);
          }
        }
      }
    }

    // Check Boss Gate Unlock!
    if (!gateOpen && pelletsEaten >= pelletsToOpenGate) {
      gateOpen = true;
      AUDIO.playSfx('victory', 0.9);
      addPop(pac.x, pac.y - 26, '🔓 BOSS CHAMBER UNLOCKED! (CENTER)', '#ffd447');
    }

    // Detect Entering the Boss Chamber!
    if (gateOpen && !inBossRoom && !bossDefeated && pC > BOSS_C0 && pC < BOSS_C1 && pR > BOSS_R0 && pR < BOSS_R1) {
      inBossRoom = true;
      AUDIO.playSfx('boss_warn', 1.0);
      AUDIO.playBgm('bgm_labyrinth_boss', 1.15);
      FX.bossCard({ name: boss.spec.name, sub: boss.spec.challenge, color: boss.spec.color, sprite: boss.spec.sprite }); pac.invuln = Math.max(pac.invuln, 2);
      // Spawn 2 Arena Guardian Ghosts inside the Boss Chamber!
      for (const ox of [-96, 96]) {
        ghosts.push({
          x: boss.x + ox, y: boss.y - 48, homeX: boss.x + ox, homeY: boss.y - 48,
          dir: 1, sprite: 'labyrinth/ghost_red', color: '#ff2a55', state: 'CHASE',
          speed: 118 + floorNum * 10, respawnCd: 0, isBossMinion: true
        });
      }
    }

    // Collect Maze Vault Orbs, Bonus Fruits & Secret Subterra Drill Token!
    for (const vo of vaultOrbs) {
      if (vo.taken) continue;
      if (Math.hypot(pac.x - vo.x, pac.y - vo.y) < 22) {
        vo.taken = true;
        if (vo.kind === 'draft') {
          openMazeDraft('MAZE VAULT // CHOOSE LABYRINTH POWER-UP');
        } else if (vo.kind === 'subterra') {
          AUDIO.playSfx('drill_rumble', 0.95);
          earnStar(180); runScore += 2500;
          addPop(vo.x, vo.y - 18, '⛏ SUBTERRA DRILL SIGNAL FOUND! +180✦', '#ff9922');
        } else {
          AUDIO.playSfx('treasure', 0.85);
          const got = earnStar(45 + floorNum * 15); runScore += 800;
          addPop(vo.x, vo.y - 16, `RELIC FRUIT +${got}✦`, '#ff44ee');
        }
      }
    }

    // Update Plasma Chomp Blasts [E]
    for (let i = blasts.length - 1; i >= 0; i--) {
      const b = blasts[i]; b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.life <= 0 || tileAt(Math.floor(b.x / TILE), Math.floor(b.y / TILE)) === 1) { blasts.splice(i, 1); continue; }
      for (const g of ghosts) {
        if (g.state !== 'DEAD' && Math.hypot(b.x - g.x, b.y - g.y) < 22) {
          eatGhost(g); blasts.splice(i, 1); break;
        }
      }
    }

    // Update Decoys
    for (let i = decoys.length - 1; i >= 0; i--) if ((decoys[i].life -= dt) <= 0) decoys.splice(i, 1);

    // Update Ghosts (Smart Chase / Scared Flee / Decoy Target!)
    const slowMult = 1 - Math.min(0.45, effStat('labSlowAura'));
    for (const g of ghosts) {
      if (g.state === 'DEAD') {
        g.respawnCd -= dt;
        if (g.respawnCd <= 0) { g.x = g.homeX; g.y = g.homeY; g.state = pac.frenzy > 0 ? 'SCARED' : 'CHASE'; }
        continue;
      }
      if (pac.freezeTimer > 0) continue;
      const gSpd = g.speed * haste * slowMult * (g.state === 'SCARED' ? 0.62 : 1.0);
      const gc = Math.floor(g.x / TILE), gr = Math.floor(g.y / TILE);
      const gcx = (gc + 0.5) * TILE, gcy = (gr + 0.5) * TILE;

      // Pick best direction at tile centers
      if (Math.abs(g.x - gcx) < 4 && Math.abs(g.y - gcy) < 4) {
        const opp = [0, 2, 1, 4, 3][g.dir];
        const valid = [];
        for (let d = 1; d <= 4; d++) {
          if (d === opp) continue;
          const nc = gc + DX[d], nr = gr + DY[d];
          if (g.isBossMinion && (nc <= BOSS_C0 || nc >= BOSS_C1 || nr <= BOSS_R0 || nr >= BOSS_R1)) continue;
          if (isWalkable(nc, nr, false)) valid.push(d);
        }
        if (valid.length === 0) valid.push(opp);
        const tgt = decoys.length > 0 ? decoys[0] : pac;
        valid.sort((a, b) => {
          const da = ((gc + DX[a] + 0.5) * TILE - tgt.x) ** 2 + ((gr + DY[a] + 0.5) * TILE - tgt.y) ** 2;
          const db = ((gc + DX[b] + 0.5) * TILE - tgt.x) ** 2 + ((gr + DY[b] + 0.5) * TILE - tgt.y) ** 2;
          return g.state === 'SCARED' ? (db - da) : (da - db);
        });
        g.dir = (Math.random() < 0.78 || valid.length === 1) ? valid[0] : valid[(Math.random() * valid.length) | 0];
      }
      const gnx = g.x + DX[g.dir] * gSpd * dt, gny = g.y + DY[g.dir] * gSpd * dt;
      if (isWalkable(Math.floor((gnx + DX[g.dir] * 11) / TILE), Math.floor((gny + DY[g.dir] * 11) / TILE), false)) {
        g.x = gnx; g.y = gny;
      } else { g.x = gcx; g.y = gcy; g.dir = 1 + ((Math.random() * 4) | 0); }

      if (Math.hypot(pac.x - g.x, pac.y - g.y) < 22) {
        if (g.state === 'SCARED' || pac.frenzy > 0) eatGhost(g);
        else damagePac();
      }
    }

    // Update Boss Chamber Challenge (7 Unique Boss Mechanics!)
    if (inBossRoom && boss && !bossDefeated) {
      if (boss.flash > 0) boss.flash -= dt;
      if (boss.chillHit > 0) boss.chillHit = Math.max(0, boss.chillHit - dt);
      const mech = boss.spec.mechanic || 'laser';
      boss.laserAng += dt * (mech === 'architect' ? 0.85 : (0.95 + floorNum * 0.10));

      if (boss.vulnerableTimer <= 0) {
        if (mech === 'laser' || mech === 'architect') {
          // Rotating Laser Sweep (dual cross for Architect!) — telegraphs & damages if crossed!
          const beams = mech === 'architect' ? [boss.laserAng, boss.laserAng + Math.PI * 0.5, boss.laserAng + Math.PI, boss.laserAng + Math.PI * 1.5] : [boss.laserAng];
          const pdx = pac.x - boss.x, pdy = pac.y - boss.y, pDist = Math.hypot(pdx, pdy);
          if (pDist > 26 && pDist < 155) {
            const pAng = Math.atan2(pdy, pdx);
            for (const ba of beams) {
              let diff = Math.abs(((pAng - ba + Math.PI * 3) % 6.283185) - Math.PI);
              if (diff < 0.085) damagePac();
            }
          }
        } else if (mech === 'hydra') {
          // 3 Orbiting Hydra Wisp Heads
          for (let h = 0; h < 3; h++) {
            const ha = boss.laserAng * 1.25 + (h / 3) * 6.283185;
            const hx = boss.x + Math.cos(ha) * 78, hy = boss.y + Math.sin(ha) * 68;
            if (Math.hypot(pac.x - hx, pac.y - hy) < 20) damagePac();
          }
        } else if (mech === 'cryo') {
          // Expanding Frost Pulse Ring (chills player if caught!)
          boss.pulseR += dt * 108;
          if (boss.pulseR > 185) boss.pulseR = 0;
          const pDist = Math.hypot(pac.x - boss.x, pac.y - boss.y);
          if (boss.pulseR > 35 && Math.abs(pDist - boss.pulseR) < 12 && pac.dashTimer <= 0) {
            boss.chillHit = 2.0;
          }
        } else if (mech === 'spider') {
          // Pulsing Laser Web Spokes (4 diagonal webs that toggle on/off every 2.2s)
          const webOn = Math.floor(tGlobal / 2.2) % 2 === 0;
          if (webOn) {
            const pdx = pac.x - boss.x, pdy = pac.y - boss.y, pDist = Math.hypot(pdx, pdy);
            if (pDist > 30 && pDist < 148) {
              const pAng = Math.atan2(pdy, pdx);
              for (let k = 0; k < 4; k++) {
                const wa = Math.PI * 0.25 + k * Math.PI * 0.5;
                if (Math.abs(((pAng - wa + Math.PI * 3) % 6.283185) - Math.PI) < 0.08) damagePac();
              }
            }
          }
        } else if (mech === 'void') {
          // Active Gravity Pull Vortex gently dragging player toward center!
          const dx = boss.x - pac.x, dy = boss.y - pac.y, d = Math.hypot(dx, dy);
          if (d > 28 && d < 210) {
            const nx = pac.x + (dx / d) * 42 * dt, ny = pac.y + (dy / d) * 42 * dt;
            if (isWalkable(Math.floor(nx / TILE), Math.floor(ny / TILE))) { pac.x = nx; pac.y = ny; }
          }
        } else if (mech === 'chrono') {
          // Teleports between chamber quadrants every 3.4 seconds!
          if ((boss.teleCd -= dt) <= 0) {
            boss.teleCd = 3.4;
            const spots = [[0,0], [-88,-42], [88,-42], [-88,42], [88,42]];
            const sp = spots[(Math.random() * spots.length) | 0];
            boss.x = boss.originX + sp[0]; boss.y = boss.originY + sp[1];
            AUDIO.playSfx('lab_warp', 0.6);
            spawnPt(boss.x, boss.y, ['#ffd447', '#38e8ff'], 14);
          }
        }
      }

      // Step on Circuit Switches to overload Boss Shield!
      let allOn = true;
      for (const sw of boss.switches) {
        if (!sw.on && Math.hypot(pac.x - sw.x, pac.y - sw.y) < 24) {
          sw.on = true; DIR.style(22); FX.shock(sw.x - camX, sw.y - camY, '#00ffdd', 90, 0.4); AUDIO.playSfx('lab_switch', 0.95);
          spawnPt(sw.x, sw.y, ['#00ffdd', '#ffe038'], 14);
          addPop(sw.x, sw.y - 16, 'SWITCH ONLINE!', '#00ffdd');
        }
        if (!sw.on) allOn = false;
      }
      if (allOn && boss.vulnerableTimer <= 0) {
        boss.vulnerableTimer = 7.0 + effStat('labFrenzy') * 0.5;
        pac.frenzy = Math.max(pac.frenzy, boss.vulnerableTimer);
        for (const g of ghosts) if (g.state === 'CHASE') g.state = 'SCARED';
        AUDIO.playSfx('lab_power', 1.0);
        addPop(boss.x, boss.y - 36, '⚡ CORE EXPOSED! CHOMP THE BOSS!', '#44ff66');
      }

      if (boss.vulnerableTimer > 0) {
        boss.vulnerableTimer -= dt;
        if (boss.vulnerableTimer <= 0) {
          // Reset switches for next cycle!
          for (const sw of boss.switches) sw.on = false;
          addPop(boss.x, boss.y - 30, 'SHIELD RESTORED — HIT SWITCHES!', '#ff3355');
        }
      }

      // Chomp Vulnerable Boss Core!
      if (Math.hypot(pac.x - boss.x, pac.y - boss.y) < 34) {
        if (boss.vulnerableTimer > 0) {
          const hitDmg = 1 + (effStat('labBossDmg') >= 0.6 ? 1 : 0);
          boss.hp -= hitDmg; boss.flash = 0.25; shakeT = 0.35;
          boss.vulnerableTimer = 0;
          for (const sw of boss.switches) sw.on = false;
          AUDIO.playSfx('boss_crack', 1.0);
          spawnPt(boss.x, boss.y, ['#ff3355', '#ffd447', '#00ffdd'], 26);
          addPop(boss.x, boss.y - 26, `CORE HIT! (${Math.max(0, boss.hp)}/${boss.maxHp})`, '#ffd447');
          // Push player safely back
          pac.y = boss.y + 72; pac.invuln = 1.2;

          if (boss.hp <= 0) {
            bossDefeated = true; bossesDefeatedRun++; DIR.style(160); FX.bossDown(boss.x - camX, boss.y - camY, boss.spec.color);
            const d = STORE.get();
            d.stats.labBossesSlain = (d.stats.labBossesSlain || 0) + 1; d.stats.totalBossKills = (d.stats.totalBossKills || 0) + 1;
            d.stats.labyrinthClears = (d.stats.labyrinthClears || 0) + 1;
            runScore += 8000 + floorNum * 3000;
            earnStar(boss.spec.bounty);
            STORE.save();
            AUDIO.playSfx('boss_boom', 1.0);
            portal = { x: boss.x, y: boss.y };
            // Clear boss minion ghosts
            ghosts = ghosts.filter(g => !g.isBossMinion);
            addPop(boss.x, boss.y - 20, '★ BOSS SHATTERED! ENTER WARP PORTAL ★', '#44ff66');
          }
        } else {
          damagePac();
        }
      }
    }

    // Enter Next Floor Portal!
    if (bossDefeated && portal && Math.hypot(pac.x - portal.x, pac.y - portal.y) < 26) {
      if (singleFloorClear) { AUDIO.playSfx('extract', 1.0); finishRun(true); return; }
      floorNum++;
      AUDIO.playSfx('extract', 1.0);
      startGrace = 0.25; pacTrail = []; DIR.nextFloor(); FX.wipe('#ffe038', true);
      generateFloor(floorNum);
      AUDIO.playBgm('bgm_labyrinth', 1.1);
      openMazeDraft(`FLOOR ${floorNum} REACHED // LABYRINTH DRAFT`);
      return;
    }

    // Update Camera Smoothly Centered on Player
    const targetCamX = Math.max(0, Math.min(WORLD_W - W, pac.x - W * 0.5));
    const targetCamY = Math.max(0, Math.min(WORLD_H - H, pac.y - H * 0.5));
    camX += (targetCamX - camX) * Math.min(1, dt * 8.5);
    camY += (targetCamY - camY) * Math.min(1, dt * 8.5);

    if (pac.dashTimer > 0 || pac.frenzy > 0 || pac.speedBuff > 0) {
      if (pacTrail.length > 10) pacTrail.shift();
      pacTrail.push({ x: pac.x, y: pac.y, life: 0.22, col: pac.frenzy > 0 ? '#00ffdd' : '#ffe038' });
    }
    for (let i = pacTrail.length - 1; i >= 0; i--) if ((pacTrail[i].life -= dt) <= 0) pacTrail.splice(i, 1);
    for (let i = particles.length - 1; i >= 0; i--) { const p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt; if ((p.life -= dt) <= 0) particles.splice(i, 1); }
    for (let i = popups.length - 1; i >= 0; i--) { popups[i].y -= 26 * dt; if ((popups[i].life -= dt) <= 0) popups.splice(i, 1); }
  }

  function draw(ctx) {
    if (!active) return;
    const sx = shakeT > 0 ? (((Math.random() - 0.5) * 9) | 0) : 0;
    const sy = shakeT > 0 ? (((Math.random() - 0.5) * 9) | 0) : 0;
    ctx.setTransform(1, 0, 0, 1, sx, sy);

    ctx.fillStyle = '#030512';
    ctx.fillRect(-16, -16, W + 32, H + 32);
    // Synthwave Neon Floor Grid
    ctx.strokeStyle = 'rgba(30, 62, 138, 0.22)'; ctx.lineWidth = 1;
    const gx0 = -(camX % TILE), gy0 = -(camY % TILE);
    ctx.beginPath();
    for (let x = gx0; x < W; x += TILE) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = gy0; y < H; y += TILE) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();

    const cx = camX | 0, cy = camY | 0;
    const c0 = Math.max(0, (cx / TILE) | 0), c1 = Math.min(COLS - 1, ((cx + W) / TILE) | 0 + 1);
    const r0 = Math.max(0, (cy / TILE) | 0), r1 = Math.min(ROWS - 1, ((cy + H) / TILE) | 0 + 1);

    // 1. Draw Visible Maze Tiles (Viewport-Culled for Locked 60+ FPS!)
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const tv = grid[idx(c, r)];
        const px = c * TILE - cx, py = r * TILE - cy;
        if (tv === 1) {
          const isBossWall = inBossRoom && c >= BOSS_C0 && c <= BOSS_C1 && r >= BOSS_R0 && r <= BOSS_R1;
          ctx.fillStyle = isBossWall ? '#24091c' : '#0a143a'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
          ctx.strokeStyle = isBossWall ? '#ff2a55' : '#2b78ff'; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
          ctx.strokeStyle = isBossWall ? 'rgba(255,160,180,0.28)' : 'rgba(56,232,255,0.22)'; ctx.lineWidth = 1; ctx.strokeRect(px + 7, py + 7, TILE - 14, TILE - 14);
        } else if (tv === 5) {
          ctx.fillStyle = 'rgba(42, 10, 48, 0.35)'; ctx.fillRect(px, py, TILE, TILE);
        } else if (tv === 4) {
          ctx.fillStyle = gateOpen ? 'rgba(68,255,102,0.22)' : '#ff1a3c';
          ctx.fillRect(px, py + 10, TILE, 12);
        } else if (tv === 6) {
          ctx.fillStyle = 'rgba(0,255,221,0.25)'; ctx.fillRect(px, py, TILE, TILE);
        } else if (tv === 2) {
          ctx.fillStyle = '#ffe89a'; ctx.fillRect(px + 14, py + 14, 4, 4);
        } else if (tv === 3) {
          const rad = 6 + Math.sin(tGlobal * 10) * 2;
          ctx.fillStyle = 'rgba(0,255,221,0.22)'; ctx.beginPath(); ctx.arc(px + 16, py + 16, rad + 6, 0, 6.283); ctx.fill();
          ctx.fillStyle = '#00ffdd'; ctx.beginPath(); ctx.arc(px + 16, py + 16, rad, 0, 6.283); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + 16, py + 16, rad * 0.45, 0, 6.283); ctx.fill();
        }
      }
    }

    // 2. Vault Orbs, Bonus Fruits & Secret Subterra Drill Token
    const drillImg = SPR.getSprite('items/subterra_drill');
    for (const vo of vaultOrbs) {
      if (vo.taken) continue;
      const vx = (vo.x - cx) | 0, vy = (vo.y - cy) | 0;
      if (vx < -30 || vx > W + 30 || vy < -30 || vy > H + 30) continue;
      if (vo.kind === 'subterra') {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(drillImg, vx - 14, vy - 14 + Math.sin(tGlobal * 5) * 3, 28, 26);
      } else {
        ctx.strokeStyle = vo.col; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(vx, vy, 10 + Math.sin(tGlobal * 6) * 2, 0, 6.283); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(vo.kind === 'draft' ? '⚡' : '♦', vx, vy + 1);
      }
    }
    ctx.textBaseline = 'alphabetic';

    // 3. Boss Chamber Switches, Boss Core & Next Floor Portal
    if (boss && !bossDefeated) {
      const bbx = (boss.x - cx) | 0, bby = (boss.y - cy) | 0;
      for (const sw of boss.switches) {
        const swx = (sw.x - cx) | 0, swy = (sw.y - cy) | 0;
        ctx.strokeStyle = sw.on ? 'rgba(0,255,221,0.65)' : 'rgba(255,42,85,0.28)'; ctx.lineWidth = sw.on ? 2.5 : 1.5;
        ctx.beginPath(); ctx.moveTo(swx, swy); ctx.lineTo(bbx, bby); ctx.stroke();
        ctx.fillStyle = sw.on ? '#00ffdd' : '#2a183c';
        ctx.strokeStyle = sw.on ? '#ffffff' : '#ff3355'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(swx, swy, 12, 0, 6.283); ctx.fill(); ctx.stroke();
      }
      const bx = (boss.x - cx) | 0, by = (boss.y - cy) | 0;
      if (bx > -80 && bx < W + 80 && by > -80 && by < H + 80) {
        const mech = boss.spec.mechanic || 'laser';
        if (inBossRoom && boss.vulnerableTimer <= 0) {
          if (mech === 'laser' || mech === 'architect') {
            const beams = mech === 'architect' ? [boss.laserAng, boss.laserAng + Math.PI * 0.5, boss.laserAng + Math.PI, boss.laserAng + Math.PI * 1.5] : [boss.laserAng];
            ctx.strokeStyle = mech === 'architect' ? '#ffd447' : '#ff2a55'; ctx.lineWidth = 4;
            for (const ba of beams) { ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ba) * 150, by + Math.sin(ba) * 150); ctx.stroke(); }
          } else if (mech === 'hydra') {
            for (let h = 0; h < 3; h++) {
              const ha = boss.laserAng * 1.25 + (h / 3) * 6.283185;
              ctx.fillStyle = '#a855ff'; ctx.beginPath(); ctx.arc(bx + Math.cos(ha) * 78, by + Math.sin(ha) * 68, 12, 0, 6.283); ctx.fill();
              ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(bx + Math.cos(ha) * 78, by + Math.sin(ha) * 68, 5, 0, 6.283); ctx.fill();
            }
          } else if (mech === 'cryo' && boss.pulseR > 10) {
            ctx.strokeStyle = 'rgba(102,240,255,0.75)'; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(bx, by, boss.pulseR, 0, 6.283); ctx.stroke();
          } else if (mech === 'spider') {
            const webOn = Math.floor(tGlobal / 2.2) % 2 === 0;
            ctx.strokeStyle = webOn ? '#7dff2b' : 'rgba(125,255,43,0.22)'; ctx.lineWidth = webOn ? 3.5 : 1.5;
            for (let k = 0; k < 4; k++) { const wa = Math.PI * 0.25 + k * Math.PI * 0.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(wa) * 145, by + Math.sin(wa) * 145); ctx.stroke(); }
          } else if (mech === 'void') {
            ctx.strokeStyle = 'rgba(255,68,238,0.45)'; ctx.lineWidth = 2.5;
            for (let r = 0; r < 3; r++) { const vr = 155 - ((tGlobal * 80 + r * 52) % 140); ctx.beginPath(); ctx.arc(bx, by, Math.max(18, vr), 0, 6.283); ctx.stroke(); }
          }
        }
        ctx.imageSmoothingEnabled = false;
        const bSpr = SPR.getSprite(boss.spec.sprite || 'labyrinth/boss_warden');
        ctx.drawImage(bSpr, bx - 32, by - 26, 64, 52);
        ctx.strokeStyle = boss.vulnerableTimer > 0 ? '#44ff66' : '#ff1a3c'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.arc(bx, by, 34, 0, 6.283); ctx.stroke();
      }
    }
    if (portal) {
      const px = (portal.x - cx) | 0, py = (portal.y - cy) | 0;
      ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(px, py, 20 + Math.sin(tGlobal * 8) * 3, 0, 6.283); ctx.stroke();
      ctx.fillStyle = '#00ffdd'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText('NEXT FLOOR', px, py - 26);
    }

    // 4. Decoys, Blasts & Hunter Ghosts
    for (const dc of decoys) { ctx.strokeStyle = '#ff66dd'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(dc.x - cx, dc.y - cy, 11, 0, 6.283); ctx.stroke(); }
    for (const b of blasts) { ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(b.x - cx, b.y - cy, 7, 0, 6.283); ctx.fill(); }

    const scaredImg = SPR.getSprite('labyrinth/ghost_scared');
    for (const g of ghosts) {
      if (g.state === 'DEAD') { // eyes glide home, just like the classics
        const k = 1 - g.respawnCd / (g.respawnMax || 5.5), e = k * k * (3 - 2 * k), ex = (g.x + (g.homeX - g.x) * e - cx) | 0, ey = (g.y + (g.homeY - g.y) * e - cy + Math.sin(tGlobal * 7) * 2) | 0;
        ctx.globalAlpha = 0.75; for (const s of [-5, 5]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + s, ey, 4, 0, 6.283); ctx.fill(); ctx.fillStyle = '#2b55ff'; ctx.fillRect(ex + s - 1 + Math.sign(g.homeX - g.x) * 1.5, ey - 1, 3, 3); } ctx.globalAlpha = 1; continue;
      }
      const gx = (g.x - cx) | 0, gy = (g.y - cy) | 0;
      if (gx < -30 || gx > W + 30 || gy < -30 || gy > H + 30) continue;
      ctx.imageSmoothingEnabled = false;
      const bobY = Math.sin(tGlobal * 6 + g.homeX) * 1.8, gs = g.king ? 19 : 14;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(gx, gy + 13, gs * 0.75, 3, 0, 0, 6.283); ctx.fill();
      ctx.drawImage(g.state === 'SCARED' ? scaredImg : SPR.getSprite(g.sprite), gx - gs, gy - gs + bobY, gs * 2, gs * 1.86);
    }

    // 5. Cyber-Chomper Neon Afterimage Trail + Player!
    for (const tr of pacTrail) {
      ctx.fillStyle = tr.col; ctx.globalAlpha = Math.max(0, (tr.life / 0.22) * 0.38);
      ctx.beginPath(); ctx.arc((tr.x - cx) | 0, (tr.y - cy) | 0, 11, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const px = (pac.x - cx) | 0, py = (pac.y - cy) | 0;
    const blink = pac.invuln > 0 && Math.floor(tGlobal * 16) % 2 === 0;
    if (!blink) {
      const angMap = [0, 0, Math.PI, -Math.PI / 2, Math.PI / 2];
      const da = angMap[pac.dir] || 0;
      const mouth = 0.12 + Math.abs(Math.sin(tGlobal * 16)) * 0.58;
      ctx.fillStyle = pac.frenzy > 0 ? '#00ffdd' : '#ffe038';
      ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 13, da + mouth, da + 6.283185 - mouth); ctx.closePath(); ctx.fill();
      if (pac.shields > 0 || godMode) {
        ctx.strokeStyle = godMode ? '#44ff66' : '#38e8ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(px, py, 17, 0, 6.283); ctx.stroke();
      }
    }

    if (DIR.has('blackout')) FX.darkness(ctx, px, py, 175, 0.93);
    for (const p of particles) { ctx.fillStyle = p.col; ctx.fillRect((p.x - cx) | 0, (p.y - cy) | 0, p.sz, p.sz); }
    ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    for (const p of popups) { ctx.fillStyle = p.col; ctx.fillText(p.text, (p.x - cx) | 0, (p.y - cy) | 0); }

    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 6. CRISP CORNER MINIMAP (Top-Right!)
    const mmS = 3, mmW = COLS * mmS, mmH = ROWS * mmS, mmX = W - mmW - 10, mmY = 46;
    ctx.fillStyle = 'rgba(4, 7, 20, 0.85)'; ctx.fillRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);
    ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 1; ctx.strokeRect(mmX - 2, mmY - 2, mmW + 4, mmH + 4);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!explored[idx(c, r)]) continue;
        const tv = grid[idx(c, r)];
        if (tv === 1) { ctx.fillStyle = '#1d3c8a'; ctx.fillRect(mmX + c * mmS, mmY + r * mmS, mmS, mmS); }
        else if (tv === 3) { ctx.fillStyle = '#00ffdd'; ctx.fillRect(mmX + c * mmS, mmY + r * mmS, mmS, mmS); }
        else if (tv === 4) { ctx.fillStyle = gateOpen ? '#44ff66' : '#ff1a3c'; ctx.fillRect(mmX + c * mmS, mmY + r * mmS, mmS, mmS); }
      }
    }
    for (const g of ghosts) if (g.state !== 'DEAD') { ctx.fillStyle = g.state === 'SCARED' ? '#2b55ff' : g.color; ctx.fillRect(mmX + (g.x / TILE) * mmS - 1, mmY + (g.y / TILE) * mmS - 1, 3, 3); }
    ctx.fillStyle = '#ffe038'; ctx.fillRect(mmX + (pac.x / TILE) * mmS - 1.5, mmY + (pac.y / TILE) * mmS - 1.5, 4, 4);

    // 7. CLEAN LABYRINTH HUD
    ctx.fillStyle = 'rgba(4,8,20,0.82)'; ctx.fillRect(0, 0, W, 40);
    ctx.font = 'bold 12px monospace'; ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe038'; ctx.fillText(`LABYRINTH FL.${floorNum}  •  SCORE ${runScore.toLocaleString()}`, 12, 16);
    ctx.fillStyle = gateOpen ? '#44ff66' : '#38e8ff';
    ctx.fillText(inBossRoom && boss ? `BOSS: ${boss.spec.name} (${boss.hp}/${boss.maxHp})` : (gateOpen ? 'BOSS CHAMBER OPEN → CENTER!' : `GATE PELS: ${pelletsEaten}/${pelletsToOpenGate}`), 12, 33);

    if (pac.frenzy > 0) {
      ctx.fillStyle = '#00ffdd'; ctx.textAlign = 'right';
      ctx.fillText(`FRENZY ${pac.frenzy.toFixed(1)}s`, W - 12, 16);
    }
    if (inBossRoom && boss && !bossDefeated) {
      const swOn = boss.switches.filter(s => s.on).length, swTot = boss.switches.length;
      ctx.fillStyle = 'rgba(10,4,20,0.86)'; ctx.fillRect(10, 44, W - 140, 38);
      ctx.strokeStyle = boss.spec.color; ctx.lineWidth = 1.5; ctx.strokeRect(10, 44, W - 140, 38);
      ctx.fillStyle = '#181028'; ctx.fillRect(18, 66, W - 156, 10);
      ctx.fillStyle = boss.vulnerableTimer > 0 ? '#44ff66' : boss.spec.color;
      ctx.fillRect(18, 66, ((W - 156) * Math.max(0, boss.hp / boss.maxHp)) | 0, 10);
      ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
      ctx.fillText(boss.vulnerableTimer > 0 ? `⚡ CORE EXPOSED (${boss.vulnerableTimer.toFixed(1)}s)! CHOMP IT!` : `${boss.spec.name} • SWITCHES: ${swOn}/${swTot}`, 18, 59);
    }

    // Bottom HUD Strip
    ctx.fillStyle = 'rgba(4,8,20,0.86)'; ctx.fillRect(0, H - 46, W, 46);
    for (let i = 0; i < pac.lives; i++) { ctx.fillStyle = '#ffe038'; ctx.beginPath(); ctx.arc(18 + i * 18, H - 30, 6, 0.3, 6.0); ctx.lineTo(18 + i * 18, H - 30); ctx.fill(); }
    ctx.textAlign = 'center'; ctx.font = 'bold 10px monospace';
    ctx.fillStyle = pac.blastCd <= 0 ? '#ff44ee' : '#7c8fb8';
    ctx.fillText(pac.blastCd <= 0 ? '[E] PLASMA CHOMP READY' : `[E] ${pac.blastCd.toFixed(1)}s`, W / 2, H - 27);
    ctx.textAlign = 'right'; ctx.fillStyle = pac.dashCd <= 0 ? '#00ffdd' : '#7c8fb8';
    ctx.fillText(pac.dashCd <= 0 ? '[SHIFT] PHASE DASH' : `[SHIFT] ${pac.dashCd.toFixed(1)}s`, W - 12, H - 27);
    ctx.textAlign = 'center'; ctx.font = '9.5px monospace'; ctx.fillStyle = '#8fa4ce';
    ctx.fillText('WASD / ARROWS MOVE • SHIFT PHASE DASH • E PLASMA CHOMP • P PAUSE', W / 2, H - 8);

    if (paused) {
      ctx.fillStyle = 'rgba(0,0,12,0.75)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffe038'; ctx.font = 'bold 30px monospace'; ctx.textAlign = 'center'; ctx.fillText('LABYRINTH PAUSED', W / 2, H / 2 - 12);
      ctx.fillStyle = '#cfe0ff'; ctx.font = 'bold 12px monospace'; ctx.fillText('P: RESUME • ESC: RETURN TO CITADEL', W / 2, H / 2 + 20);
    }
  }

  const assist = {
    strike: (p) => { for (const g of ghosts) if (g.state !== 'DEAD' && Math.hypot(g.x - pac.x, g.y - pac.y) < 420 * p) eatGhost(g); if (inBossRoom && boss && !bossDefeated) for (const s of boss.switches) if (!s.on) { s.on = true; break; } shakeT = 0.4; },
    clear: () => { blasts = []; }, guard: (n) => { pac.shields = Math.min(6, pac.shields + n); pac.lives = Math.min(pac.maxLives, pac.lives + 1); }, rush: (s) => { rushT = s; }, slow: (s) => { pac.freezeTimer = Math.max(pac.freezeTimer, s * 0.75); }
  };

  return {
    start, stop, update, draw, assist, isLow: () => pac.lives <= 1 && pac.maxLives > 1,
    isActive: () => active,
    setPaused: (p) => { paused = p; },
    isPaused: () => paused,
    setGodMode: (g) => { godMode = !!g; },
    endRun: () => finishRun(false),
    killAll: () => { for (const g of ghosts) if (g.state !== 'DEAD') eatGhost(g); if (boss && !bossDefeated) { boss.hp = 1; boss.vulnerableTimer = 10; } },
    jumpToBossFloor: (fl) => {
      if (!active) return;
      floorNum = fl;
      generateFloor(fl);
      gateOpen = true;
      pac.x = (GATE_C + 0.5) * TILE;
      pac.y = (GATE_R - 1.5) * TILE;
      AUDIO.playSfx('lab_warp', 0.8);
    },
    getHudContext: () => ({ mode: 'LABYRINTH', stage: floorNum }),
    cooldowns: () => ({ shift: pac.dashCd, e: pac.blastCd })
  };
})();
