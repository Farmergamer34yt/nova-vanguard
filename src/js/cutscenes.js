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
  const btnNext = document.getElementById('btn-cs-next');
  const btnSkip = document.getElementById('btn-cs-skip');

  let active = false, lines = [], idx = 0, charIdx = 0, typeTimer = 0, animT = 0;
  let meta = {}, onDoneCb = null;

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
    idx = i;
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

  function tick(dt) {
    if (!active) return;
    animT += dt;
    const ln = lines[idx];
    if (ln && charIdx < ln.text.length) {
      typeTimer += dt;
      while (typeTimer >= 0.022 && charIdx < ln.text.length) {
        typeTimer -= 0.022;
        charIdx++;
        textEl.textContent = ln.text.slice(0, charIdx);
        if (charIdx % 4 === 0) AUDIO.playSfx('cutscene_blip', 0.25);
      }
    }

    // Render dramatic animated cinema visual on cs-canvas
    const g = stageCv.getContext('2d');
    const w = stageCv.width, h = stageCv.height;
    g.fillStyle = meta.bg || '#050816';
    g.fillRect(0, 0, w, h);

    // Scrolling speed-lines / stars
    g.fillStyle = 'rgba(255,255,255,0.45)';
    for (let k = 0; k < 28; k++) {
      const sx = ((k * 73 + animT * (60 + (k % 3) * 40)) % w);
      const sy = (k * 37) % h;
      g.fillRect(sx, sy, 2 + (k % 2), 2);
    }

    if (meta.mode === 'rover') {
      // NEXT UPDATE ROVER TEASER ANIMATION!
      g.fillStyle = '#181430';
      g.fillRect(0, h - 42, w, 42);
      g.strokeStyle = '#6c56a8'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, h - 42); g.lineTo(w, h - 42); g.stroke();
      // Eclipsed moon
      g.fillStyle = '#0e0a1e'; g.strokeStyle = '#ffd447'; g.lineWidth = 3;
      g.beginPath(); g.arc(w - 72, 48, 30, 0, 6.283); g.fill(); g.stroke();
      // Rolling Rover
      const rx = ((animT * 38) % (w + 90)) - 45;
      const ry = h - 70 + Math.sin(animT * 14) * 1.6;
      // Headlight cone
      g.fillStyle = 'rgba(0,255,221,0.16)';
      g.beginPath(); g.moveTo(rx + 62, ry + 20); g.lineTo(rx + 185, ry - 4); g.lineTo(rx + 185, ry + 34); g.closePath(); g.fill();
      // Radar ping rings
      const pr = (animT * 45) % 55;
      g.strokeStyle = `rgba(0,255,221,${1 - pr / 55})`; g.lineWidth = 2;
      g.beginPath(); g.arc(rx + 46, ry + 4, pr, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
      const rv = SPR.getSprite('items/rover_teaser');
      g.imageSmoothingEnabled = false;
      g.drawImage(rv, rx, ry, 72, 48);
    } else if (meta.mode === 'convergence_teaser') {
      // OVERARCHING MULTI-MODE CAMPAIGN TEASER: THE CONVERGENCE SAGA!
      g.fillStyle = '#050716'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(56,232,255,0.12)'; g.lineWidth = 1;
      for (let gx = 24; gx < w; gx += 36) { g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, h); g.stroke(); }
      for (let gy = 24; gy < h; gy += 36) { g.beginPath(); g.moveTo(0, gy); g.lineTo(w, gy); g.stroke(); }

      const nodes = [
        { x: 76,  y: 108, col: '#ff3355', lbl: 'ORBITAL',   spr: 'ships/omega' },
        { x: 186, y: 108, col: '#00ffdd', lbl: 'ROVER',     spr: 'rovers/rov_pathfinder' },
        { x: 296, y: 108, col: '#ffe038', lbl: 'LABYRINTH', spr: 'labyrinth/boss_architect' },
        { x: 406, y: 108, col: '#ff9922', lbl: 'SUBTERRA',  spr: 'items/subterra_drill' }
      ];

      // Animated pulsing supply-line packets flowing between all 4 modes!
      for (let i = 0; i < nodes.length - 1; i++) {
        g.strokeStyle = 'rgba(0,255,221,0.45)'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(nodes[i].x + 28, nodes[i].y); g.lineTo(nodes[i + 1].x - 28, nodes[i + 1].y); g.stroke();
        const prog = ((animT * 0.9 + i * 0.25) % 1);
        const px = nodes[i].x + 28 + prog * (nodes[i + 1].x - nodes[i].x - 56);
        g.fillStyle = '#ffd447'; g.beginPath(); g.arc(px, nodes[i].y, 4.5, 0, 6.283); g.fill();
      }

      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        const activePulse = (Math.floor(animT * 1.4) % 4 === i);
        g.fillStyle = '#0b122b'; g.strokeStyle = nd.col; g.lineWidth = activePulse ? 3.5 : 2;
        g.beginPath(); g.arc(nd.x, nd.y, 28, 0, 6.283); g.fill(); g.stroke();
        const img = SPR.getSprite(nd.spr); g.imageSmoothingEnabled = false;
        g.drawImage(img, nd.x - 18, nd.y - 16, 36, 32);
        g.fillStyle = nd.col; g.font = 'bold 9.5px monospace'; g.textAlign = 'center';
        g.fillText(nd.lbl, nd.x, nd.y + 44);
      }

      g.fillStyle = '#ffd447'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
      g.fillText('THE CONVERGENCE CAMPAIGN // ALL 4 MODES LINKED IN ONE WAR', w / 2, 24);
    } else if (meta.mode === 'subterra_teaser') {
      // NEXT GAME TEASER: PROJECT SUBTERRA (Deep Underground Gem Excavator!)
      g.fillStyle = '#0e0a18'; g.fillRect(0, 0, w, h);
      // Geological strata layers
      g.fillStyle = '#2d1c16'; g.fillRect(0, 26, w, 52);
      g.fillStyle = '#26142e'; g.fillRect(0, 78, w, 66);
      g.fillStyle = '#140c24'; g.fillRect(0, 144, w, 76);
      // Carved subterranean tunnel
      const digX = ((animT * 75) % (w - 80)) + 40;
      g.fillStyle = '#05040a';
      g.fillRect(24, 92, digX + 16, 44);
      // Glowing embedded gems ahead in the rock!
      const gCols = ['#00ffdd', '#ff44ee', '#ffd447', '#7dff2b'];
      for (let k = 0; k < 6; k++) {
        const gx = 90 + k * 66, gy = (k % 2 === 0 ? 54 : 172);
        g.fillStyle = gCols[k % 4];
        g.beginPath(); g.moveTo(gx, gy - 8); g.lineTo(gx + 7, gy); g.lineTo(gx, gy + 8); g.lineTo(gx - 7, gy); g.closePath(); g.fill();
      }
      // Sonar radar ring pulsing from the Drill Rig
      const sr = (animT * 60) % 72;
      g.strokeStyle = `rgba(0,255,221,${1 - sr / 72})`; g.lineWidth = 2;
      g.beginPath(); g.arc(digX, 114, sr, -0.8, 0.8); g.stroke();
      // Subterranean Monster lurking behind in tunnel!
      const mon = SPR.getSprite('enemies/acid_hulk'); g.imageSmoothingEnabled = false;
      g.drawImage(mon, Math.max(26, digX - 88), 98, 30, 26);
      // Deep-Core Excavator Drill!
      const dr = SPR.getSprite('items/subterra_drill');
      g.save(); g.translate(digX, 114); g.rotate(-Math.PI / 2);
      g.drawImage(dr, -20, -20, 40, 40);
      g.restore();
      g.fillStyle = '#ffd447'; g.font = 'bold 10.5px monospace'; g.textAlign = 'center';
      g.fillText('NEXT GAME COMING: PROJECT SUBTERRA // DEEP GEM EXCAVATOR', w / 2, h - 8);
    } else if (meta.mode === 'arcade_nexus') {
      // ANIMATED MULTI-SCENE TEASER:
      // Line 0: Rover Deep-Core Expansion | Line 1-2: Project Labyrinth (Pac-Man Roguelike) | Line 3: Retro Multiverse!
      if (idx === 0) {
        // Subterranean Rover Deep-Core Cave
        g.fillStyle = '#07141f'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#183328'; g.fillRect(0, h - 42, w, 42);
        g.fillStyle = '#7dff2b'; g.fillRect(0, h - 44, w, 4);
        for (let k = 0; k < 7; k++) {
          const sx = ((k * 80 - animT * 45) % (w + 80) + w + 80) % (w + 80) - 40;
          g.fillStyle = '#1f4f78'; g.beginPath(); g.moveTo(sx, 0); g.lineTo(sx + 26, 0); g.lineTo(sx + 13, 36 + (k % 3) * 14); g.closePath(); g.fill();
        }
        const rx = 110 + Math.sin(animT * 2.5) * 28, ry = h - 78 + Math.sin(animT * 14) * 1.5;
        g.fillStyle = '#ff8822'; g.fillRect(rx + 66, ry + 18, 120 + Math.sin(animT * 24) * 14, 7);
        g.fillStyle = '#ffffff'; g.fillRect(rx + 66, ry + 20, 120, 3);
        const dr = SPR.getSprite('rovers/rov_drillrig'); g.imageSmoothingEnabled = false;
        g.drawImage(dr, rx, ry, 72, 48);
        const ch = SPR.getSprite('rovers/chest'); g.drawImage(ch, rx + 205, h - 72, 34, 28);
      } else {
        // Glowing Neon Blue Pac-Man Roguelike Labyrinth!
        g.fillStyle = '#040514'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#2b7aff'; g.lineWidth = 3;
        g.strokeRect(18, 22, w - 36, h - 44);
        g.strokeRect(56, 56, 110, 40); g.strokeRect(198, 56, 84, 40); g.strokeRect(314, 56, 110, 40);
        g.strokeRect(56, 126, 150, 36); g.strokeRect(274, 126, 150, 36);

        // Chomp corridor at y = 111
        const cy = 111;
        const cycle = (animT * 0.24) % 1;
        const powerOn = cycle > 0.52;
        const px = powerOn ? (w - 40 - (cycle - 0.52) / 0.48 * (w - 80)) : (40 + (cycle / 0.52) * (w - 80));

        // Pellets along corridor
        for (let x = 44; x <= w - 44; x += 24) {
          if (!powerOn && x < px) continue;
          if (powerOn && x > px) continue;
          g.fillStyle = '#ffe89a'; g.fillRect(x - 2, cy - 2, 4, 4);
        }
        // Giant Pulsing Power Pellet on right
        if (!powerOn) {
          const pr = 6 + Math.sin(animT * 10) * 2;
          g.fillStyle = '#00ffdd'; g.beginPath(); g.arc(w - 40, cy, pr, 0, 6.283); g.fill();
        }
        // Chomping Yellow Cyber-Chomper!
        const mouth = 0.12 + Math.abs(Math.sin(animT * 14)) * 0.55;
        const dirA = powerOn ? Math.PI : 0;
        g.fillStyle = '#ffe038';
        g.beginPath(); g.moveTo(px, cy);
        g.arc(px, cy, 14, dirA + mouth, dirA + 6.283 - mouth); g.closePath(); g.fill();

        // 3 Chasing / Frightened Retro Ghosts!
        const gCols = ['#ff2a55', '#ff66dd', '#38e8ff'];
        for (let k = 0; k < 3; k++) {
          const gx = powerOn ? Math.max(36, px - 58 - k * 34) : Math.max(36, px - 55 - k * 34);
          const col = powerOn ? (Math.floor(animT * 10) % 2 === 0 ? '#2b55ff' : '#ffffff') : gCols[k];
          g.fillStyle = col;
          g.beginPath(); g.arc(gx, cy - 2, 11, Math.PI, 0); g.lineTo(gx + 11, cy + 11); g.lineTo(gx - 11, cy + 11); g.closePath(); g.fill();
          g.fillStyle = powerOn ? '#ff3355' : '#ffffff';
          g.fillRect(gx - 6, cy - 5, 4, 4); g.fillRect(gx + 2, cy - 5, 4, 4);
        }
        if (idx >= 2) {
          g.fillStyle = 'rgba(0,255,221,0.9)'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
          g.fillText('GALAGA  ×  CONTRA  ×  PAC-MAN  ×  [???]', w / 2, h - 8);
        }
      }
    } else if (meta.sprite) {
      const img = SPR.getSprite(meta.sprite);
      const isWall = meta.sprite.includes('astral_eclipse');
      const isDefeat = meta.kind === 'defeat';
      const shakeX = isDefeat ? (Math.random() - 0.5) * 9 : 0;
      const shakeY = isDefeat ? (Math.random() - 0.5) * 9 : Math.sin(animT * 3) * 5;
      const drawW = isWall ? w - 16 : 150;
      const drawH = isWall ? 102 : 95;

      g.save();
      g.globalAlpha = isDefeat ? Math.max(0.25, 1 - animT * 0.14) : 1;
      g.imageSmoothingEnabled = false;
      g.drawImage(img, (w - drawW) / 2 + shakeX, (h - drawH) / 2 + shakeY, drawW, drawH);
      g.restore();

      if (isDefeat) {
        for (let k = 0; k < 5; k++) {
          const ex = w * 0.25 + ((k * 97 + animT * 110) % (w * 0.5));
          const ey = h * 0.25 + ((k * 53 + animT * 70) % (h * 0.5));
          const er = ((animT * 60 + k * 14) % 28);
          g.strokeStyle = k % 2 === 0 ? '#ffe44d' : '#ff1a3c'; g.lineWidth = 2.5;
          g.beginPath(); g.arc(ex, ey, er, 0, 6.283); g.stroke();
        }
      } else {
        // Dramatic Boss Aura Scanline
        g.strokeStyle = meta.accent || '#ff1a3c'; g.globalAlpha = 0.35; g.lineWidth = 2;
        const scanY = (animT * 110) % h;
        g.beginPath(); g.moveTo(0, scanY); g.lineTo(w, scanY); g.stroke();
        g.globalAlpha = 1;
      }
    }
  }

  btnNext.onclick = () => advance();
  btnSkip.onclick = () => finish();

  return { play, advance, finish, tick, isActive: () => active };
})();
