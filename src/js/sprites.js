window.NV_SPRITES = (() => {
  const ASSET_URLS = window.__ASSET_URLS__ || {};
  const loaded = {};
  const flashCache = {};
  let totalToLoad = 0, loadedDone = 0;

  function bakeGlow(rgb, size = 64) {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d'), r = size / 2;
    const grad = g.createRadialGradient(r, r, 1, r, r, r);
    grad.addColorStop(0, `rgba(${rgb}, 0.88)`);
    grad.addColorStop(0.35, `rgba(${rgb}, 0.30)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
    return c;
  }

  function bakeRing(rgb, size = 96) {
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d');
    g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 4;
    g.beginPath(); g.arc(size / 2, size / 2, size / 2 - 4, 0, 6.283185); g.stroke();
    return c;
  }

  function bakeNebula(rgb1, rgb2, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const g1 = g.createRadialGradient(w * 0.32, h * 0.36, 10, w * 0.32, h * 0.36, w * 0.46);
    g1.addColorStop(0, `rgba(${rgb1}, 0.16)`); g1.addColorStop(1, `rgba(${rgb1}, 0)`);
    g.fillStyle = g1; g.fillRect(0, 0, w, h);
    const g2 = g.createRadialGradient(w * 0.72, h * 0.70, 10, w * 0.72, h * 0.70, w * 0.40);
    g2.addColorStop(0, `rgba(${rgb2}, 0.14)`); g2.addColorStop(1, `rgba(${rgb2}, 0)`);
    g.fillStyle = g2; g.fillRect(0, 0, w, h);
    return c;
  }

  function bakeStarTile(w, h, count, minSz, maxSz, alpha) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), cols = ['#ffffff', '#9ac8ff', '#cedcff'];
    for (let i = 0; i < count; i++) {
      g.fillStyle = cols[i % cols.length];
      g.globalAlpha = alpha * (0.5 + Math.random() * 0.5);
      const sz = minSz + Math.random() * (maxSz - minSz);
      g.fillRect((Math.random() * w) | 0, (Math.random() * h) | 0, sz, sz);
    }
    return c;
  }

  function bakeEnemyDart(outerCol) {
    const c = document.createElement('canvas'); c.width = 18; c.height = 30;
    const g = c.getContext('2d'); g.translate(9, 12);
    g.fillStyle = outerCol; g.globalAlpha = 0.4;
    g.beginPath(); g.moveTo(-3.2, 4); g.lineTo(3.2, 4); g.lineTo(0, 17); g.closePath(); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#140008'; g.beginPath(); g.moveTo(0, -11); g.lineTo(6.8, 1.5); g.lineTo(0, 9); g.lineTo(-6.8, 1.5); g.closePath(); g.fill();
    g.fillStyle = outerCol;  g.beginPath(); g.moveTo(0, -9.2); g.lineTo(5.2, 1); g.lineTo(0, 7); g.lineTo(-5.2, 1); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -5.5); g.lineTo(2.4, 0.5); g.lineTo(0, 3.8); g.lineTo(-2.4, 0.5); g.closePath(); g.fill();
    return c;
  }
  function bakeEnemyOrb(outerCol, r = 6) {
    const s = (r + 5) * 2, c = document.createElement('canvas'); c.width = s; c.height = s;
    const g = c.getContext('2d'), m = s / 2;
    g.fillStyle = '#140008'; g.beginPath(); g.arc(m, m, r + 2.5, 0, 6.283185); g.fill();
    g.fillStyle = outerCol;  g.beginPath(); g.arc(m, m, r, 0, 6.283185); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(m, m, r * 0.48, 0, 6.283185); g.fill();
    return c;
  }
  function bakeHazardMine() {
    const c = document.createElement('canvas'); c.width = 22; c.height = 22;
    const g = c.getContext('2d'); g.translate(11, 11);
    g.fillStyle = '#090910'; g.beginPath(); g.arc(0, 0, 8.5, 0, 6.283185); g.fill();
    g.fillStyle = '#7dff2b'; g.beginPath(); g.arc(0, 0, 6.2, 0, 6.283185); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(-8.5, 0); g.lineTo(8.5, 0); g.moveTo(0, -8.5); g.lineTo(0, 8.5); g.stroke();
    return c;
  }
  function bakeSaw(col, rad) {
    const s = (rad + 4) * 2, c = document.createElement('canvas'); c.width = s; c.height = s;
    const g = c.getContext('2d'); g.translate(s / 2, s / 2); g.fillStyle = col;
    for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(rad * 0.4, -2); g.lineTo(rad + 2, 0); g.lineTo(rad * 0.4, 3); g.closePath(); g.fill(); }
    g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, rad * 0.65, 0, 6.283185); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, rad * 0.28, 0, 6.283185); g.fill();
    return c;
  }
  function bakeScythe(col) {
    const c = document.createElement('canvas'); c.width = 30; c.height = 18;
    const g = c.getContext('2d'); g.strokeStyle = col; g.lineWidth = 3.8; g.lineCap = 'round';
    g.beginPath(); g.arc(15, 16, 13, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(15, 16, 13, Math.PI * 1.22, Math.PI * 1.78); g.stroke();
    return c;
  }
  function bakeOrb(c1, c2, rad) {
    const s = rad * 2 + 4, c = document.createElement('canvas'); c.width = s; c.height = s;
    const g = c.getContext('2d'), m = s / 2;
    g.fillStyle = c1; g.beginPath(); g.arc(m, m, rad, 0, 6.283185); g.fill();
    g.fillStyle = c2; g.beginPath(); g.arc(m, m, rad * 0.65, 0, 6.283185); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(m - 1, m - 1, rad * 0.32, 0, 6.283185); g.fill();
    return c;
  }

  function makeFallback(color, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(2, 2, w - 4, h - 4);
    return c;
  }
  function makeWhiteFlash(img) {
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, 0, c.width, c.height);
      return c;
    } catch (_) { return img; }
  }

  function preloadKey(key) {
    if (loaded[key]) return loaded[key];
    totalToLoad++;
    const entry = { img: null, ready: false, fallback: makeFallback('#38e8ff', 36, 36) };
    loaded[key] = entry;
    const img = new Image();
    img.onload = () => {
      entry.img = img; entry.ready = true; loadedDone++;
      if (key.startsWith('bosses/') || key.startsWith('subterra/boss_') || key.startsWith('drift/boss_') || key.startsWith('crossing/boss_') || key.startsWith('rovers/boss_') || key === 'rovers/surface_boss') flashCache[key] = makeWhiteFlash(img);
    };
    img.onerror = () => { loadedDone++; };
    img.src = ASSET_URLS[key] || `../assets/sprites/${key}.png`;
    return entry;
  }

  // Preload all sprites from config + custom overrides
  const CFG = window.NV_CONFIG;
  for (const v of CFG.VEHICLES) preloadKey(v.sprite);
  for (const s of CFG.COSMETICS.skins) if (s.sprite && s.sprite !== 'AUTO') preloadKey(s.sprite);
  for (const g of CFG.GALAXIES) for (const en of g.enemies) preloadKey('enemies/' + en);
  for (const b of CFG.BOSSES) preloadKey(b.sprite);
  for (const extra of ['enemies/bonus_prism', 'enemies/drone', 'enemies/turret_ally', 'enemies/ghost_ally', 'bosses/turret', 'bosses/pylon', 'bosses/astral_eclipse', 'enemies/swarm_unit', 'ships/veh_swarm', 'items/rover_teaser', 'items/arcade_token', 'items/subterra_drill', 'portraits/pilot', 'portraits/soldier', 'portraits/hacker', 'portraits/miner', 'portraits/driver', 'portraits/squad', 'labyrinth/ghost_red', 'labyrinth/ghost_pink', 'labyrinth/ghost_cyan', 'labyrinth/ghost_amber', 'labyrinth/ghost_scared', 'labyrinth/boss_warden', 'labyrinth/boss_hydra', 'labyrinth/boss_cryo', 'labyrinth/boss_spider', 'labyrinth/boss_void', 'labyrinth/boss_chrono', 'labyrinth/boss_architect', 'rovers/rov_pathfinder', 'rovers/rov_goliath', 'rovers/rov_hopper', 'rovers/rov_crawler', 'rovers/rov_drillrig', 'rovers/rov_apex', 'rovers/chest', 'rovers/relic_orb', 'rovers/weapon_pod', 'rovers/walker', 'rovers/bunker', 'rovers/surface_boss']) preloadKey(extra);
  for (const l of ((CFG.CAMPAIGN_ECHOES && CFG.CAMPAIGN_ECHOES.levels) || [])) if (l.bossSprite) preloadKey(l.bossSprite);
  for (const list of [CFG.SUBTERRA.rigs, CFG.SUBTERRA.bosses, CFG.DRIFT.cars, CFG.DRIFT.bosses, CFG.CROSSING.kits, CFG.CROSSING.bosses]) for (const o of list) preloadKey(o.sprite);
  for (const k of ['subterra/bomber', 'labyrinth/ghost_king', 'drift/patrol', ...['pilot', 'soldier', 'hacker', 'miner', 'driver'].flatMap(h => ['', '_talk', '_blink', '_happy', '_angry', '_shock', '_sad'].map(e => 'portraits/' + h + e)), 'subterra/burrower', 'subterra/wraith', 'subterra/spitter', 'subterra/boulder', 'subterra/leviathan_seg', 'drift/traffic_a', 'drift/traffic_b', 'drift/phantom_racer', 'drift/apc', 'ships/x2_fighter']) preloadKey(k);
  for (const k of Object.keys(ASSET_URLS)) preloadKey(k);

  // Pre-bake per-galaxy nebula canvases once!
  const galaxyNebulae = {};
  for (const g of CFG.GALAXIES) {
    galaxyNebulae[g.id] = bakeNebula(g.neb1, g.neb2, 540, 540);
  }

  const TEX = {
    starSlow:    bakeStarTile(540, 720, 62, 1.0, 1.8, 0.55),
    starFast:    bakeStarTile(540, 720, 38, 1.6, 2.4, 0.78),
    ebDartRed:   bakeEnemyDart('#ff1a3c'),
    ebDartOrg:   bakeEnemyDart('#ff5500'),
    ebDartMag:   bakeEnemyDart('#ff0099'),
    ebOrbRed:    bakeEnemyOrb('#ff1a3c', 6),
    ebOrbOrg:    bakeEnemyOrb('#ff5500', 6),
    ebOrbMag:    bakeEnemyOrb('#ff0099', 6),
    ebHazard:    bakeHazardMine(),
    wpSaw:       bakeSaw('#ff66aa', 9),
    wpSawBig:    bakeSaw('#ff44ee', 14),
    wpRipSaw:    bakeSaw('#ff8833', 10),
    wpChakram:   bakeSaw('#00ffd5', 8),
    wpScythe:    bakeScythe('#ff44aa'),
    wpReaper:    bakeScythe('#ff1a3c'),
    wpMeteor:    bakeOrb('#ff5500', '#ffbb33', 10),
    wpVortex:    bakeOrb('#a855ff', '#140028', 14),
    wpAcid:      bakeOrb('#35c41f', '#7dff2b', 6),
    wpNecro:     bakeOrb('#1e9c60', '#7dffaa', 7),
    wpChain:     bakeOrb('#ff7722', '#ffe44d', 6),
    glowCyan:    bakeGlow('0, 255, 221', 64),
    glowMagenta: bakeGlow('255, 45, 190', 64),
    glowAmber:   bakeGlow('255, 170, 40', 64),
    glowLime:    bakeGlow('125, 255, 43', 64),
    glowRed:     bakeGlow('255, 26, 60', 64),
    glowViolet:  bakeGlow('168, 85, 255', 64),
    ringCyan:    bakeRing('56, 232, 255', 96),
    ringRed:     bakeRing('255, 26, 60', 96),
    ringGold:    bakeRing('255, 228, 77', 96),
    ringMagenta: bakeRing('255, 68, 238', 96),
    ringLime:    bakeRing('125, 255, 43', 96),
    ringViolet:  bakeRing('168, 85, 255', 96)
  };

  function getSprite(key) { const e = loaded[key] || preloadKey(key); return e.ready ? e.img : e.fallback; }
  function getFlashSprite(key) { return flashCache[key] || getSprite(key); }
  function getActiveShipSprite(skinObj, vehObj) {
    if (skinObj && skinObj.sprite && skinObj.sprite !== 'AUTO') return getSprite(skinObj.sprite);
    return getSprite((vehObj && vehObj.sprite) ? vehObj.sprite : 'ships/veh_interceptor');
  }
  function getLoadProgress() { return totalToLoad > 0 ? Math.min(1, loadedDone / totalToLoad) : 1; }

  return { TEX, galaxyNebulae, getSprite, getFlashSprite, getActiveShipSprite, getLoadProgress };
})();
