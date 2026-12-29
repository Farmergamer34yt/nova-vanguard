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
