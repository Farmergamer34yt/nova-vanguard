// =====================================================================
// NV_FX — the shared presentation layer for all five modes and the menus.
// Boss cards, chapter cards, squad cut-ins, pixel wipes, slow motion, hit-stop,
// shockwaves, damage vignette and win fanfares all live here so every mode
// speaks the same visual language. Honors Screen Shake = OFF (reduced effects).
// =====================================================================
window.NV_FX = (() => {
  'use strict';
  const W = 540, H = 720, TAU = Math.PI * 2;
  const STORE = window.NV_STORAGE, SPR = window.NV_SPRITES, AUDIO = window.NV_AUDIO;

  const cv = document.getElementById('fx-canvas'), S = 2;
  cv.width = W * S; cv.height = H * S;
  const g = cv.getContext('2d');
  let dirty = false;

  let stop = 0, slow = 0, slowScale = 1, hurtT = 0, low = 0, t = 0;
  let card = null, chapter = null, cut = null, wipe = null, banner = null;
  const shocks = [], bits = [], q = [];

  const reduced = () => (STORE.get().settings.shakeMult ?? 1) <= 0;
  const clamp = (v, a = 0, b = 1) => v < a ? a : (v > b ? b : v);
  const out3 = (k) => 1 - Math.pow(1 - clamp(k), 3), in3 = (k) => Math.pow(clamp(k), 3);
  const outBack = (k) => { k = clamp(k) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; };
  // 0→1 on the way in, 1 while held, 1→0 on the way out
  const env = (a, dur, i, o) => a < i ? out3(a / i) : (a > dur - o ? 1 - in3((a - dur + o) / o) : 1);

  // Render a logical-resolution canvas at 2x so text and curves stay sharp on Retina displays.
  // Engines keep drawing in 540x720 units: setTransform is wrapped to include the scale.
  function crisp(canvas, scale = S) {
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
    canvas.width = w * scale; canvas.height = h * scale;
    const raw = ctx.setTransform.bind(ctx); let cur = scale;
    ctx.setTransform = (a, b, c, d, e, f) => raw(a * cur, b * cur, c * cur, d * cur, e * cur, f * cur);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // The performance governor can drop back to 1x on slow machines
    const setScale = (n) => { if (n === cur) return; cur = n; canvas.width = w * n; canvas.height = h * n; ctx.setTransform(1, 0, 0, 1, 0, 0); };
    return { ctx, w, h, setScale };
  }

  // ---------------- TRIGGERS ----------------
  const bossCard = (o) => { banner = null; q.length = 0; card = { ...o, a: 0, dur: 2.1 }; };
  const chapterCard = (o, done) => { chapter = { ...o, a: 0, dur: 3.4, done }; AUDIO.playSfx('boss_warn', 0.5); };
  const cutIn = (o) => { cut = { ...o, a: 0, dur: 0.95 }; stop = Math.max(stop, reduced() ? 0 : 0.22); };
  const startWipe = (col = '#00ffdd', big = false) => { wipe = { a: 0, dur: big ? 0.62 : 0.34, col, seed: (Math.random() * 99) | 0, big }; if (big) AUDIO.playSfx('wipe', 0.45); };
  const showBanner = (text, sub = '', col = '#ffd447', dur = 1.7) => { const b = { text, sub, col, a: 0, dur }; if (banner && banner.a < banner.dur - 0.3) { if (q.length < 3) q.push(b); } else banner = b; };
  const hitStop = (sec) => { if (!reduced()) stop = Math.max(stop, sec); };
  const slowMo = (scale, sec) => { if (!reduced()) { slowScale = scale; slow = sec; } };
  const shock = (x, y, col = '#ffffff', r = 150, dur = 0.45) => { if (shocks.length > 10) shocks.shift(); shocks.push({ x, y, col, r, a: 0, dur }); };
  const hurt = () => { hurtT = 0.5; hitStop(0.05); if (window.NV_TOUCH) window.NV_TOUCH.buzz(45); };
  const setLow = (v) => { low = v ? 1 : 0; };
  function bossDown(x = W / 2, y = 220, col = '#ffd447') {
    hitStop(0.12); slowMo(0.32, 0.75); shock(x, y, '#ffffff', 420, 0.7); shock(x, y, col, 280, 0.9); confetti(x, y, col, 46);
  }
  function confetti(x, y, col, n = 40) {
    if (reduced()) n = (n / 4) | 0;
    for (let i = 0; i < n; i++) { if (bits.length > 160) bits.shift(); const a = Math.random() * TAU, s = 80 + Math.random() * 360; bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, col: [col, '#ffffff', '#00ffdd', '#ffd447', '#ff44ee'][i % 5], r: Math.random() * TAU, vr: (Math.random() - 0.5) * 16, sz: 3 + Math.random() * 5, life: 0.9 + Math.random() * 0.9 }); }
  }
  const menu = () => window.NV_UI && window.NV_UI.isMenuOpen(); // announcements wait until a draft or menu closes
  function reset() { stop = 0; slow = 0; hurtT = 0; low = 0; card = null; cut = null; banner = null; q.length = 0; shocks.length = 0; bits.length = 0; }

  // ---------------- UPDATE: returns the time scale the game world should use ----------------
  function update(dt) {
    t += dt;
    for (const [o, end] of [[card, () => { card = null; }], [cut, () => { cut = null; }], [wipe, () => { wipe = null; }]]) if (o && (o.a += dt) >= o.dur) end();
    if (banner && !menu() && (banner.a += dt) >= banner.dur) banner = q.shift() || null;
    if (chapter && (chapter.a += dt) >= chapter.dur) { const d = chapter.done; chapter = null; if (d) d(); }
    if (hurtT > 0) hurtT -= dt;
    for (let i = shocks.length - 1; i >= 0; i--) if ((shocks[i].a += dt) >= shocks[i].dur) shocks.splice(i, 1);
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.vy += 520 * dt; b.vx *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; if ((b.life -= dt) <= 0) bits.splice(i, 1); }
    if (stop > 0) { stop -= dt; return 0; }
    if (slow > 0) { slow -= dt; return slowScale + (1 - slowScale) * clamp(1 - slow / 0.3); }
    return 1;
  }

  // ---------------- DRAW ----------------
  const font = (px, w = '900') => `${w} ${px}px Menlo, "SF Mono", monospace`;
  function fit(text, px, max) { g.font = font(px); while (px > 9 && g.measureText(text).width > max) g.font = font(--px); return px; }
  function slab(y, h, k, skew, col, dir = 1) { // a slanted band that sweeps in from one side
    const x = dir > 0 ? -W * 1.3 * (1 - k) : W * 1.3 * (1 - k);
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 60, y + skew); g.lineTo(x + W + 60, y - skew); g.lineTo(x + W + 60, y + h - skew); g.lineTo(x - 60, y + h + skew); g.closePath(); g.fill();
  }
  function img(key, x, y, w, h, al = 1) { const i = SPR.getSprite(key), iw = i.naturalWidth || i.width, ih = i.naturalHeight || i.height, s = Math.min(w / iw, h / ih); g.globalAlpha = al; g.imageSmoothingEnabled = false; g.drawImage(i, x - iw * s / 2, y - ih * s / 2, iw * s, ih * s); g.globalAlpha = 1; }

  function draw() {
    const live = card || chapter || cut || wipe || banner || hurtT > 0 || low || shocks.length || bits.length;
    if (!live) { if (dirty) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); dirty = false; } return; }
    dirty = true; g.setTransform(S, 0, 0, S, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic';

    if (hurtT > 0 || low) {
      const a = Math.max(hurtT > 0 ? hurtT * (reduced() ? 0.5 : 1.1) : 0, low ? 0.24 + 0.08 * Math.sin(t * 3) : 0);
      const v = g.createRadialGradient(W / 2, H / 2, 230, W / 2, H / 2, 480); v.addColorStop(0, 'rgba(255,20,50,0)'); v.addColorStop(1, `rgba(255,20,50,${a})`); g.fillStyle = v; g.fillRect(0, 0, W, H);
    }
    for (const s of shocks) { const k = s.a / s.dur; g.globalAlpha = 1 - k; g.strokeStyle = s.col; g.lineWidth = 10 * (1 - k) + 1; g.beginPath(); g.arc(s.x, s.y, s.r * out3(k), 0, TAU); g.stroke(); g.globalAlpha = 1; }
    for (const b of bits) { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.globalAlpha = clamp(b.life * 2); g.fillStyle = b.col; g.fillRect(-b.sz / 2, -b.sz / 4, b.sz, b.sz / 2); g.restore(); }

    if (banner && !menu()) {
      const k = env(banner.a, banner.dur, 0.22, 0.28), y = 214;
      g.globalAlpha = k; const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(4,6,18,0)'); gr.addColorStop(0.5, 'rgba(4,6,18,0.86)'); gr.addColorStop(1, 'rgba(4,6,18,0)');
      g.fillStyle = gr; g.fillRect(0, y - 36, W, 66); g.fillStyle = banner.col; g.fillRect(W / 2 - 170 * k, y - 37, 340 * k, 2); g.fillRect(W / 2 - 170 * k, y + 29, 340 * k, 2);
      g.textAlign = 'center'; fit(banner.text, 25, 480); g.fillStyle = banner.col; g.fillText(banner.text, W / 2 + (1 - k) * 46, y + (banner.sub ? 0 : 8)); if (banner.sub) { fit(banner.sub, 11.5, 500); g.fillStyle = '#e6eeff'; g.fillText(banner.sub, W / 2 - (1 - k) * 46, y + 19); } g.globalAlpha = 1;
    }
    if (card) {
      const k = env(card.a, card.dur, 0.28, 0.24), col = card.color || '#ff3355';
      g.fillStyle = `rgba(3,3,12,${0.5 * k})`; g.fillRect(0, 0, W, H); g.fillStyle = '#04040c'; g.fillRect(0, 0, W, 78 * k); g.fillRect(0, H - 78 * k, W, 78 * k);
      slab(250, 176, k, 26, 'rgba(8,6,22,0.96)'); slab(244, 7, k, 26, col); slab(425, 7, k, 26, col, -1);
      const s = clamp((card.a - 0.1) / 0.35); if (card.sprite) { g.save(); g.shadowColor = col; g.shadowBlur = 26; img(card.sprite, 396 + (1 - outBack(s)) * 240 - card.a * 9, 334, 210, 158, k); g.restore(); }
      g.textAlign = 'left'; g.globalAlpha = k; g.fillStyle = col; g.font = font(11); g.fillText(card.tag || '⚠ BOSS ENCOUNTER', 26 - (1 - s) * 90, 302);
      const words = card.name.split(' '), lines = []; let ln = ''; for (const wd of words) { if ((ln + ' ' + wd).trim().length > 13 && ln) { lines.push(ln); ln = wd; } else ln = (ln + ' ' + wd).trim(); } lines.push(ln);
      const px = lines.length > 2 ? 22 : 27; g.fillStyle = '#fff'; lines.slice(0, 3).forEach((l, i) => { fit(l, px, 268); g.fillText(l, 26 - (1 - clamp((card.a - 0.12 - i * 0.07) / 0.3)) * 260, 332 + i * (px + 3)); });
      if (card.sub) { g.textAlign = 'center'; fit(card.sub, 11.5, 500); g.fillStyle = '#ffe9a8'; g.fillText(card.sub, W / 2, H - 34 + (1 - k) * 60); } g.globalAlpha = 1;
    }
    if (cut) {
      const k = env(cut.a, cut.dur, 0.14, 0.2), col = cut.color; slab(452, 104, k, 16, 'rgba(6,6,20,0.94)', -1); slab(447, 5, k, 16, col, -1); slab(554, 5, k, 16, col);
      img(`portraits/${cut.hero}_angry`, 86 - (1 - k) * 220 + cut.a * 14, 504, 96, 96, k); g.textAlign = 'left'; g.fillStyle = col; g.font = font(11); g.fillText('SQUAD LINK // ' + cut.who, 150 + (1 - k) * 300, 492); g.fillStyle = '#fff'; fit(cut.name, 25, 350); g.fillText(cut.name, 150 + (1 - k) * 380, 521);
    }
    if (chapter) {
      const a = chapter.a, k = env(a, chapter.dur, 0.35, 0.5); g.globalAlpha = k; g.fillStyle = '#03030b'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 70; i++) { g.fillStyle = i % 4 ? 'rgba(255,255,255,0.5)' : chapter.color; g.fillRect((i * 83) % W, ((i * 131) % H + a * (10 + i % 5 * 9)) % H, 2, 2); }
      const l = 400 * out3((a - 0.2) / 0.7); g.fillStyle = chapter.color; g.fillRect(W / 2 - l / 2, 300, l, 3); g.fillRect(W / 2 - l / 2, 418, l, 3);
      g.textAlign = 'center'; const al = clamp((a - 0.45) / 0.4); g.globalAlpha = k * al; g.fillStyle = chapter.color; g.font = font(19); g.fillText(chapter.tag, W / 2, 338); g.fillStyle = '#fff'; fit(chapter.title, 27, 490); g.fillText(chapter.title, W / 2, 378);
      g.globalAlpha = k * clamp((a - 0.9) / 0.4); g.fillStyle = '#b9c8ee'; g.font = font(11.5, '600'); g.fillText(chapter.sub || '', W / 2, 403); ['pilot', 'soldier', 'hacker', 'miner', 'driver'].forEach((h, i) => img('portraits/' + h, W / 2 - 128 + i * 64, 474 + (1 - out3((a - 0.7 - i * 0.09) / 0.4)) * 60, 50, 50, k * clamp((a - 0.7 - i * 0.09) / 0.3))); g.globalAlpha = 1;
    }
    if (wipe) { // pixel dissolve away from the new screen
      const k = wipe.a / wipe.dur, N = wipe.big ? 45 : 60, dark = '#05060f';
      if (reduced()) { g.globalAlpha = 1 - k; g.fillStyle = dark; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
      else for (let y = 0; y < H; y += N) for (let x = 0; x < W; x += N) {
        const d = (x + y) / (W + H) * 0.62 + (((x * 7 + y * 13 + wipe.seed) / N) % 5) * 0.03, z = clamp((k - d) / 0.24); if (z >= 1) continue; const s = N * (1 - z);
        g.fillStyle = z > 0 && z < 0.5 ? wipe.col : dark; g.fillRect(x + (N - s) / 2, y + (N - s) / 2, s + 0.6, s + 0.6);
      }
    }
  }
  // Shared "only your lamp" darkness, drawn into a game canvas
  let dk = null;
  function darkness(ctx, x, y, R, a) {
    if (!dk) { dk = document.createElement('canvas'); dk.width = W / 2; dk.height = H / 2; }
    const d = dk.getContext('2d'); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W / 2, H / 2); d.fillStyle = `rgba(1,1,8,${a})`; d.fillRect(0, 0, W / 2, H / 2); d.globalCompositeOperation = 'destination-out';
    const gr = d.createRadialGradient(x / 2, y / 2, R * 0.12, x / 2, y / 2, R / 2); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.65, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gr; d.fillRect(0, 0, W / 2, H / 2);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(dk, 0, 0, W, H); ctx.imageSmoothingEnabled = false;
  }
  return { darkness, crisp, bossCard, chapterCard, cutIn, wipe: startWipe, banner: showBanner, hitStop, slowMo, shock, hurt, setLow, bossDown, confetti, reset, update, draw, reduced, isBusy: () => !!chapter, skipChapter: () => { if (chapter) chapter.a = chapter.dur; } };
})();
