window.NV_CUTSCENES = (() => {
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const STORE = window.NV_STORAGE;

  const box = document.getElementById('cutscene-overlay');
  const titleEl = document.getElementById('cs-title');
  const speakerEl = document.getElementById('cs-speaker');
  const textEl = document.getElementById('cs-text');
  const lootEl = document.getElementById('cs-loot-card');
  const stageCv = document.getElementById('cs-canvas');
  const portCv = document.getElementById('cs-portrait-canvas');
  const btnNext = document.getElementById('btn-cs-next');
  const btnSkip = document.getElementById('btn-cs-skip');
  const csStageEl = document.querySelector('.cs-stage');
  const csDialEl  = document.querySelector('.cs-dialogue');

  let active = false, lines = [], idx = 0, charIdx = 0, typeTimer = 0, animT = 0;
  let meta = {}, onDoneCb = null;

  function detectSpeakerPortrait(speakerName) {
    const s = String(speakerName || '').toUpperCase();
    if (s.includes('PILOT'))   return 'portraits/pilot';
    if (s.includes('SOLDIER')) return 'portraits/soldier';
    if (s.includes('HACKER'))  return 'portraits/hacker';
    if (s.includes('MINER'))   return 'portraits/miner';
    if (s.includes('DRIVER'))  return 'portraits/driver';
    if (s.includes('SQUAD') || s.includes('VEX') || s.includes('COMMAND')) return 'portraits/squad';
    if (meta.sprite) return meta.sprite;
    return 'portraits/squad';
  }

  // Reads the mood of a line so portraits act instead of just bobbing. A line can force one with "mood".
  function moodOf(ln) {
    if (ln.mood) return ln.mood; const s = ln.text.toLowerCase();
    if (/\b(sorry|lost|regret|miss(ed)?|blame|couldn't|alone|never even|gone|used to|haunt|afraid|scared)\b/.test(s)) return 'sad';
    if (/\b(haha|heh|pizza|toast|proud|thanks|thank you|together|tomorrow|home|friends|team|squad|laugh)\b/.test(s)) return 'happy';
    if (/(\?!|!\?|what the|no way|impossible|wait|look out|incoming|warning)/.test(s)) return 'shock';
    return /!\s*$/.test(s) ? 'angry' : 'neutral';
  }
  function faceKey(key, ln, talking) {
    const m = /^portraits\/(pilot|soldier|hacker|miner|driver)$/.exec(key); if (!m) return key;
    const mood = moodOf(ln); if (talking && Math.floor(animT * 9) % 2 === 0) return key + '_talk';
    if (mood === 'neutral' && (animT % 3.1) > 2.96) return key + '_blink';
    return mood === 'neutral' ? key : key + '_' + mood;
  }
  let lineT = 0;

  function play(opts, onDone) {
    const d = STORE.get();
    if (opts.cutsceneId && d.settings.skipSeenCutscenes && d.seenCutscenes.includes(opts.cutsceneId) && !opts.force) {
      if (onDone) onDone();
      return;
    }
    if (opts.cutsceneId && !d.seenCutscenes.includes(opts.cutsceneId)) {
      d.seenCutscenes.push(opts.cutsceneId);
      STORE.save();
    }

    active = true;
    lines = opts.lines || [];
    idx = 0; charIdx = 0; typeTimer = 0; animT = 0;
    meta = opts;
    onDoneCb = onDone;

    titleEl.textContent = opts.title || 'INCOMING TRANSMISSION';
    titleEl.style.color = opts.accent || '#ffe44d';

    if (opts.lootRelic) {
      lootEl.style.display = 'block';
      lootEl.style.borderColor = opts.lootRelic.color;
      lootEl.innerHTML = `<div style="color:${opts.lootRelic.color};font-weight:900;font-size:12px;">🏆 BOSS-EXCLUSIVE RELIC OBTAINED: ${opts.lootRelic.name}</div><div style="color:#cfe0ff;font-size:10.5px;margin-top:2px;">${opts.lootRelic.desc}</div>`;
    } else {
      lootEl.style.display = 'none';
    }

    if (opts.bgm) AUDIO.playBgm(opts.bgm, 0.9);
    if (opts.sfx) AUDIO.playSfx(opts.sfx, 0.9);

    box.classList.add('visible');
    showLine(0);
  }

  function showLine(i) {
    idx = i; lineT = 0;
    const ln = lines[idx];
    if (!ln) { finish(); return; }
    speakerEl.textContent = ln.speaker;
    speakerEl.style.color = ln.color || '#38e8ff';
    textEl.textContent = '';
    charIdx = 0; typeTimer = 0;
    btnNext.textContent = idx >= lines.length - 1 ? 'CONTINUE ▶' : 'NEXT ▶';
  }

  function advance() {
    if (!active) return;
    const ln = lines[idx];
    if (ln && charIdx < ln.text.length) {
      charIdx = ln.text.length;
      textEl.textContent = ln.text;
      return;
    }
    AUDIO.playSfx('coin', 0.45);
    if (idx + 1 < lines.length) showLine(idx + 1);
    else finish();
  }

  function finish() {
    if (!active) return;
    active = false;
    box.classList.remove('visible');
    const cb = onDoneCb; onDoneCb = null;
    if (cb) cb();
  }

  // 10 LUSH ANIMATED ILLUSTRATED BACKDROPS!
  function drawBackdrop(g, w, h, bd, t) {
    if (bd === 'citadel_lounge') {
      // Warm Observatory Briefing Room overlooking drifting stars + glowing holo-table
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#070c22'); gr.addColorStop(1, '#18142e');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // Tall arched viewport windows showing stars & faint aurora
      for (let x = 26; x < w - 30; x += 112) {
        g.fillStyle = '#040716'; g.fillRect(x, 14, 86, 128);
        g.strokeStyle = '#38589a'; g.lineWidth = 2; g.strokeRect(x, 14, 86, 128);
      }
      g.fillStyle = 'rgba(255,255,255,0.6)';
      for (let k = 0; k < 34; k++) g.fillRect((k * 47 + t * 12) % w, 18 + (k * 23) % 116, 2, 2);
      // Floor & Central Warm Holo-Table
      g.fillStyle = '#121830'; g.fillRect(0, h - 58, w, 58);
      g.fillStyle = '#1e2c52'; g.fillRect(120, h - 52, w - 240, 14);
      g.fillStyle = 'rgba(0,255,221,0.18)';
      g.beginPath(); g.moveTo(180, h - 52); g.lineTo(w - 180, h - 52); g.lineTo(w - 150, h - 108); g.lineTo(150, h - 108); g.closePath(); g.fill();
      // Rotating wireframe planet hologram
      g.strokeStyle = '#00ffdd'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(w / 2, h - 82 + Math.sin(t * 3) * 3, 22, 0, 6.283); g.stroke();
      g.beginPath(); g.ellipse(w / 2, h - 82 + Math.sin(t * 3) * 3, 22, 8, 0, 0, 6.283); g.stroke();
    } else if (bd === 'campfire_core') {
      // Deep Underground Cavern Campfire Moment (All 5 Heroes around warm drill lantern!)
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#0a0714'); gr.addColorStop(1, '#1c1026');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // Glowing crystal formations in dark cave walls
      const cCols = ['#00ffdd', '#a855ff', '#ff44ee'];
      for (let k = 0; k < 8; k++) {
        const cx = 24 + k * 62, cy = 22 + (k % 3) * 18;
        g.fillStyle = cCols[k % 3]; g.globalAlpha = 0.45 + 0.25 * Math.sin(t * 3 + k);
        g.beginPath(); g.moveTo(cx, cy - 12); g.lineTo(cx + 8, cy + 4); g.lineTo(cx - 8, cy + 4); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#181224'; g.fillRect(0, h - 46, w, 46);
      // Warm flickering amber lantern / campfire glow in center!
      const rad = 68 + Math.sin(t * 14) * 6;
      const cg = g.createRadialGradient(w / 2, h - 48, 4, w / 2, h - 48, rad);
      cg.addColorStop(0, 'rgba(255,220,90,0.9)'); cg.addColorStop(0.4, 'rgba(255,110,30,0.45)'); cg.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = cg; g.beginPath(); g.arc(w / 2, h - 48, rad, 0, 6.283); g.fill();
      // Rising cozy embers
      g.fillStyle = '#ffd447';
      for (let k = 0; k < 14; k++) {
        const ey = h - 48 - ((t * 38 + k * 19) % 120);
        const ex = w / 2 + Math.sin(t * 2.5 + k * 1.7) * 28;
        g.fillRect(ex, ey, 2.5, 2.5);
      }
    } else if (bd === 'hangar_bay') {
      // X2 Fighter Prototype Hangar Bay with welding sparks & spotlights!
      g.fillStyle = '#0c1020'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#243054'; g.lineWidth = 3;
      for (let x = 30; x < w; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h - 44); g.stroke(); }
      // Overhead hangar spotlights
      g.fillStyle = 'rgba(56,232,255,0.10)';
      g.beginPath(); g.moveTo(140, 0); g.lineTo(70, h - 44); g.lineTo(220, h - 44); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(340, 0); g.lineTo(260, h - 44); g.lineTo(410, h - 44); g.closePath(); g.fill();
      // Hangar deck + caution stripes
      g.fillStyle = '#1b2238'; g.fillRect(0, h - 44, w, 44);
      g.fillStyle = '#ffd447'; for (let x = 0; x < w; x += 32) g.fillRect(x, h - 44, 16, 5);
      // X2 Fighter Prototype gleaming on center pad!
      const x2 = SPR.getSprite('ships/omega'); g.imageSmoothingEnabled = false;
      g.drawImage(x2, w / 2 - 44, h - 120 + Math.sin(t * 2.4) * 3, 88, 76);
      // Repair sparks
      g.fillStyle = '#ffe44d';
      for (let k = 0; k < 8; k++) {
        const sp = (t * 2.2 + k * 0.37) % 1;
        g.fillRect(w / 2 + 24 + sp * (k % 2 ? 32 : -32), h - 82 + sp * sp * 36, 2.5, 2.5);
      }
    } else if (bd === 'metro_burning') {
      // Burning Neon City Skyline under Static Illusion Beams!
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#1a0616'); gr.addColorStop(1, '#3a1018');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // Sky beams projecting nostalgic illusions
      g.fillStyle = 'rgba(255,68,238,0.16)';
      for (let k = 0; k < 3; k++) { const bx = 80 + k * 155 + Math.sin(t + k) * 18; g.fillRect(bx, 0, 28, h); }
      // City silhouettes
      g.fillStyle = '#0e0818';
      const blds = [[10,90,48],[64,62,42],[112,108,56],[174,74,46],[228,54,58],[292,92,48],[346,66,52],[404,88,66]];
      for (const [bx, by, bw] of blds) {
        g.fillRect(bx, by, bw, h - by);
        g.fillStyle = '#ff9922'; g.fillRect(bx + 8, by + 12, 6, 6); g.fillRect(bx + 22, by + 26, 6, 6);
        g.fillStyle = '#0e0818';
      }
      // Rising embers
      g.fillStyle = '#ff6622';
      for (let k = 0; k < 18; k++) g.fillRect((k * 53 + t * 22) % w, h - ((t * 50 + k * 27) % h), 3, 3);
    } else if (bd === 'neon_highway') {
      // Retro Synthwave Expressways under an OutRun Sunset!
      g.fillStyle = '#0d0420'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff2a6d'; g.beginPath(); g.arc(w / 2, 92, 44, Math.PI, 0); g.fill();
      g.fillStyle = '#ffd447'; g.beginPath(); g.arc(w / 2, 92, 34, Math.PI, 0); g.fill();
      g.fillStyle = '#140c2c'; g.beginPath(); g.moveTo(w / 2 - 46, 94); g.lineTo(w / 2 + 46, 94); g.lineTo(w - 10, h); g.lineTo(10, h); g.closePath(); g.fill();
      g.strokeStyle = '#ff00cc'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(w / 2 - 46, 94); g.lineTo(10, h); g.moveTo(w / 2 + 46, 94); g.lineTo(w - 10, h); g.stroke();
      g.strokeStyle = '#00ffdd'; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const p = (t * 1.4 + i / 6) % 1, y = 94 + p * p * (h - 94), hw = 46 + p * p * (w / 2 - 56);
        g.beginPath(); g.moveTo(w / 2 - hw * 0.33, y); g.lineTo(w / 2 - hw * 0.33, y + 7 * p);
        g.moveTo(w / 2 + hw * 0.33, y); g.lineTo(w / 2 + hw * 0.33, y + 7 * p); g.stroke();
      }
    } else if (bd === 'mainframe_grid') {
      // Digital Synthwave Matrix Rain + Neon Maze Nodes!
      g.fillStyle = '#040616'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(43,122,255,0.28)'; g.lineWidth = 1.5;
      for (let x = 20; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = (t * 28) % 32; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      // Falling green/gold matrix code drops
      g.fillStyle = '#00ffdd'; g.font = 'bold 10px monospace';
      for (let k = 0; k < 16; k++) g.fillText((k + Math.floor(t * 6)) % 2 === 0 ? '01' : '10', 14 + k * 30, ((t * 80 + k * 41) % h));
    } else if (bd === 'dawn_tomorrow') {
      // VIBRANT GOLDEN SUNRISE OVER LIBERATED EARTH (EPILOGUE!)
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#142a5c'); gr.addColorStop(0.55, '#c44b6c'); gr.addColorStop(1, '#ffd466');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // Rising Golden Sun
      const sy = h - 42 - Math.min(28, t * 4);
      g.fillStyle = '#fff5b8'; g.beginPath(); g.arc(w / 2, sy, 48, 0, 6.283); g.fill();
      // Drifting sunlit clouds
      g.fillStyle = 'rgba(255,245,220,0.45)';
      for (let k = 0; k < 5; k++) {
        const cx = ((k * 115 + t * 14) % (w + 100)) - 50, cy = 44 + (k % 3) * 32;
        g.beginPath(); g.ellipse(cx, cy, 46, 12, 0, 0, 6.283); g.fill();
      }
      // Peaceful horizon hills + silhouette of all 5 heroes celebrating!
      g.fillStyle = '#18243c';
      g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - 38); g.quadraticCurveTo(w / 2, h - 68, w, h - 36); g.lineTo(w, h); g.closePath(); g.fill();
    } else {
      // Default High-Speed Static Orbit / Starfield Backdrop
      g.fillStyle = meta.bg || '#050816'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.48)';
      for (let k = 0; k < 32; k++) g.fillRect((k * 73 + t * (60 + (k % 3) * 38)) % w, (k * 37) % h, 2 + (k % 2), 2);
      // Subtle static glitch scanlines when theme is nostalgic static
      if (bd === 'orbit_static' || bd === 'eclipse_climax') {
        g.fillStyle = 'rgba(255,68,238,0.12)';
        g.fillRect(0, (t * 95) % h, w, 4);
      }
    }
  }

  function tick(dt) {
    if (!active) return;
    animT += dt; lineT += dt;
    const ln = lines[idx];
    if (ln && charIdx < ln.text.length) {
      typeTimer += dt;
      while (typeTimer >= 0.020 && charIdx < ln.text.length) {
        typeTimer -= 0.020;
        charIdx++;
        textEl.textContent = ln.text.slice(0, charIdx);
        if (charIdx % 4 === 0) AUDIO.playSfx('cutscene_blip', 0.24);
      }
    }

    // 1. Render Active Speaker Character Portrait beside the Dialogue Box!
    if (portCv && ln) {
      const pg = portCv.getContext('2d');
      pg.clearRect(0, 0, portCv.width, portCv.height);
      const talking = charIdx < ln.text.length;
      const pImg = SPR.getSprite(faceKey(ln.portrait || detectSpeakerPortrait(ln.speaker), ln, talking));
      const bob = talking ? Math.sin(animT * 14) * 2 : 0;
      pg.imageSmoothingEnabled = false;
      const nw = pImg.naturalWidth || pImg.width || 64, nh = pImg.naturalHeight || pImg.height || 64;
      const sc = Math.min(116 / nw, 116 / nh);
      pg.drawImage(pImg, (portCv.width - nw * sc) / 2, (portCv.height - nh * sc) / 2 + bob, nw * sc, nh * sc);
      portCv.style.borderColor = ln.color || '#38e8ff';
    }

    // 2. Render Main Cinema Stage Canvas!
    const g = stageCv.getContext('2d'), w = 480, h = 340;
    if (stageCv.width !== 960) { stageCv.width = 960; stageCv.height = 680; portCv.width = 128; portCv.height = 128; }
    g.setTransform(2, 0, 0, 2, 0, 0); g.globalAlpha = 1;
    const bd = (ln && ln.backdrop) || meta.backdrop || 'orbit_static';

    if (meta.mode === 'convergence_teaser') {
      drawBackdrop(g, w, h, 'orbit_static', animT);
      const nodes = [
        { x: 76, y: 108, col: '#ff3355', lbl: 'ORBITAL', spr: 'ships/omega' },
        { x: 186, y: 108, col: '#00ffdd', lbl: 'ROVER', spr: 'rovers/rov_pathfinder' },
        { x: 296, y: 108, col: '#ffe038', lbl: 'LABYRINTH', spr: 'labyrinth/boss_architect' },
        { x: 406, y: 108, col: '#ff9922', lbl: 'SUBTERRA', spr: 'items/subterra_drill' }
      ];
      for (let i = 0; i < nodes.length - 1; i++) {
        g.strokeStyle = 'rgba(0,255,221,0.45)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(nodes[i].x + 28, nodes[i].y); g.lineTo(nodes[i + 1].x - 28, nodes[i + 1].y); g.stroke();
        const prog = ((animT * 0.9 + i * 0.25) % 1);
        g.fillStyle = '#ffd447'; g.beginPath(); g.arc(nodes[i].x + 28 + prog * (nodes[i + 1].x - nodes[i].x - 56), nodes[i].y, 4.5, 0, 6.283); g.fill();
      }
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i], ap = (Math.floor(animT * 1.4) % 4 === i);
        g.fillStyle = '#0b122b'; g.strokeStyle = nd.col; g.lineWidth = ap ? 3.5 : 2;
        g.beginPath(); g.arc(nd.x, nd.y, 28, 0, 6.283); g.fill(); g.stroke();
        g.imageSmoothingEnabled = false; g.drawImage(SPR.getSprite(nd.spr), nd.x - 18, nd.y - 16, 36, 32);
        g.fillStyle = nd.col; g.font = 'bold 9.5px monospace'; g.textAlign = 'center'; g.fillText(nd.lbl, nd.x, nd.y + 44);
      }
      return;
    }

    if (meta.mode === 'subterra_teaser') {
      g.fillStyle = '#0e0a18'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2d1c16'; g.fillRect(0, 26, w, 52); g.fillStyle = '#26142e'; g.fillRect(0, 78, w, 66); g.fillStyle = '#140c24'; g.fillRect(0, 144, w, 76);
      const digX = ((animT * 75) % (w - 80)) + 40;
      g.fillStyle = '#05040a'; g.fillRect(24, 92, digX + 16, 44);
      const gCols = ['#00ffdd', '#ff44ee', '#ffd447', '#7dff2b'];
      for (let k = 0; k < 6; k++) { const gx = 90 + k * 66, gy = (k % 2 === 0 ? 54 : 172); g.fillStyle = gCols[k % 4]; g.fillRect(gx - 5, gy - 5, 10, 10); }
      const sr = (animT * 60) % 72; g.strokeStyle = `rgba(0,255,221,${1 - sr / 72})`; g.lineWidth = 2; g.beginPath(); g.arc(digX, 114, sr, -0.8, 0.8); g.stroke();
      g.imageSmoothingEnabled = false; g.drawImage(SPR.getSprite('enemies/acid_hulk'), Math.max(26, digX - 88), 98, 30, 26);
      g.save(); g.translate(digX, 114); g.rotate(-Math.PI / 2); g.drawImage(SPR.getSprite('items/subterra_drill'), -20, -20, 40, 40); g.restore();
      return;
    }

    // Draw the rich illustrated story backdrop!
    g.save(); const zoom = 1.035 + 0.03 * Math.sin(animT * 0.16); // slow camera drift
    g.translate(w / 2 + Math.sin(animT * 0.22) * 5, h / 2); g.scale(zoom, zoom); g.translate(-w / 2, -h / 2);
    drawBackdrop(g, w, h, bd, animT); g.restore();
    const vg = g.createRadialGradient(w / 2, h / 2, 90, w / 2, h / 2, 330); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,8,0.62)'); g.fillStyle = vg; g.fillRect(0, 0, w, h);

    // If this is a Squad Personal Moment / Interlude, render the participating Squad Portraits on stage!
    if (meta.cast && meta.cast.length > 0) {
      const n = meta.cast.length, spacing = Math.min(96, (w - 40) / n);
      const startX = w / 2 - ((n - 1) * spacing) / 2;
      const activeKey = ln ? (ln.portrait || detectSpeakerPortrait(ln.speaker)) : '';
      meta.cast.forEach((cid, ci) => {
        const key = 'portraits/' + cid;
        const isSpk = key === activeKey || (activeKey === 'portraits/squad');
        const px = startX + ci * spacing;
        const py = h - 92 + (isSpk ? -8 + Math.sin(animT * 10) * 2.5 : 0);
        g.save();
        g.globalAlpha = isSpk ? 1.0 : 0.52;
        g.imageSmoothingEnabled = false;
        const sz = isSpk ? 92 : 68;
        const enter = 1 - Math.pow(1 - Math.min(1, Math.max(0, (animT - ci * 0.12) / 0.45)), 3);
        g.translate(0, (1 - enter) * 110); if (isSpk) { g.shadowColor = (ln && ln.color) || '#fff'; g.shadowBlur = 22; }
        g.drawImage(SPR.getSprite(isSpk && ln ? faceKey(key, ln, charIdx < ln.text.length) : key + ((animT + ci * 0.7) % 3.4 > 3.26 ? '_blink' : '')), px - sz / 2, py - sz / 2, sz, sz);
        g.restore();
      });
    } else if (meta.sprite) {
      const img = SPR.getSprite(meta.sprite);
      const isWall = meta.sprite.includes('astral_eclipse');
      const isDefeat = meta.kind === 'defeat';
      const shakeX = isDefeat ? (Math.random() - 0.5) * 9 : 0;
      const shakeY = isDefeat ? (Math.random() - 0.5) * 9 : Math.sin(animT * 3) * 5;
      const drawW = isWall ? w - 16 : 200, drawH = isWall ? 102 : 150, hero = ln ? detectSpeakerPortrait(ln.speaker) : '', heroOn = hero.startsWith('portraits/') && !isWall;
      // Two-shot: the hero steps in on the left when speaking, the boss looms on the right
      if (heroOn) { const e = 1 - Math.pow(1 - Math.min(1, lineT / 0.35), 3); g.save(); g.shadowColor = ln.color || '#fff'; g.shadowBlur = 24; g.imageSmoothingEnabled = false; g.drawImage(SPR.getSprite(faceKey(hero, ln, charIdx < ln.text.length)), 30 - (1 - e) * 170, h / 2 - 66 + Math.sin(animT * 2) * 2, 140, 140); g.restore(); }
      const nwS = img.naturalWidth || img.width || 1, nhS = img.naturalHeight || img.height || 1, fitS = Math.min(drawW / nwS, drawH / nhS), dW = isWall ? drawW : nwS * fitS, dH = isWall ? drawH : nhS * fitS, bx = isWall ? (w - dW) / 2 : w * 0.7 - dW / 2;
      g.save();
      g.globalAlpha = isDefeat ? Math.max(0.25, 1 - animT * 0.14) : (heroOn ? 0.72 : 1); g.shadowColor = '#000'; g.shadowBlur = 18;
      g.imageSmoothingEnabled = false;
      g.drawImage(img, bx + shakeX, (h - dH) / 2 + shakeY, dW, dH);
      g.restore();
      if (isDefeat) {
        for (let k = 0; k < 5; k++) {
          const ex = w * 0.45 + ((k * 97 + animT * 110) % (w * 0.5));
          const ey = h * 0.25 + ((k * 53 + animT * 70) % (h * 0.5));
          const er = ((animT * 60 + k * 14) % 28);
          g.strokeStyle = k % 2 === 0 ? '#ffe44d' : '#ff1a3c'; g.lineWidth = 2.5;
          g.beginPath(); g.arc(ex, ey, er, 0, 6.283); g.stroke();
        }
      }
    }
    if (animT < 0.5) { g.globalAlpha = 1 - animT / 0.5; g.fillStyle = '#03030b'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  }

  // Click anywhere on dialogue box or stage to advance smoothly!
  btnNext.onclick = (e) => { e.stopPropagation(); advance(); };
  btnSkip.onclick = (e) => { e.stopPropagation(); finish(); };
  if (csStageEl) csStageEl.onclick = () => advance();
  if (csDialEl)  csDialEl.onclick  = () => advance();

  return { play, advance, finish, tick, isActive: () => active };
})();
