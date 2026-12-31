// Copied from src/js/scenes.js by tools/build-docs.mjs. Edit it there.
// =====================================================================
// NV_SCENES — every painted story backdrop.
// Scenes are pixel art on a 240x170 grid: layers are painted once and cached,
// drift at different speeds for depth, and live() adds the moving parts.
// The website uses this same file, so it depends on nothing but a sprite lookup.
// =====================================================================
window.NV_SCENES = (() => {
  'use strict';
  const W = 240, H = 170, PAD = 16, LW = W + PAD * 2, TAU = 6.28318;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  let c = null, sprite = () => null; const SC = {}, cache = new Map(), glows = new Map();

  // ---------------- PAINT KIT ----------------
  const rng = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const R = (x, y, w, h, col) => { if (col) c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
  function sky(stops, y0 = 0, y1 = H) { // dithered vertical gradient
    const n = stops.length - 1, im = c.createImageData(LW, y1 - y0), st = stops.map(hex);
    for (let y = 0; y < y1 - y0; y++) for (let x = 0; x < LW; x++) {
      const f = y / (y1 - y0) * n, q = Math.min(1, Math.max(0, (Math.floor((f % 1) * 7 + BAYER[(y & 3) * 4 + (x & 3)] / 16)) / 7)), a = st[Math.min(n, f | 0)], b = st[Math.min(n, (f | 0) + 1)], o = (y * LW + x) * 4;
      for (let i = 0; i < 3; i++) im.data[o + i] = a[i] + (b[i] - a[i]) * q; im.data[o + 3] = 255;
    }
    c.putImageData(im, 0, y0);
  }
  function disc(x, y, r, col, ry = r) { c.fillStyle = col; for (let j = -Math.round(ry); j <= ry; j++) { const w = Math.round(r * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2))); if (w) c.fillRect(Math.round(x) - w, Math.round(y) + j, w * 2, 1); } }
  function ring(x, y, r, col, th = 1, ry = r, a0 = 0, a1 = TAU) { c.fillStyle = col; const n = Math.ceil((a1 - a0) * r * 1.3); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * ry), th, th); } }
  function poly(pts, col) {
    c.fillStyle = col; let lo = 1e9, hi = -1e9; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    for (let y = Math.max(-240, Math.floor(lo)); y <= Math.min(H + 80, hi); y++) {
      const xs = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], v = y + 0.5; if ((a[1] <= v) !== (b[1] <= v)) xs.push(a[0] + (v - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
      xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) { const l = Math.round(xs[i]), w = Math.round(xs[i + 1]) - l; if (w > 0) c.fillRect(l, y, w, 1); }
    }
  }
  function line(x0, y0, x1, y1, col, th = 1) { c.fillStyle = col; const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) c.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), th, th); }
  function glow(x, y, r, col, a = 1) { // dithered light, cached per size and colour
    r = Math.round(r); const k = r + col; let s = glows.get(k);
    if (!s) {
      s = document.createElement('canvas'); s.width = s.height = r * 2; const q = s.getContext('2d'), im = q.createImageData(r * 2, r * 2), p = hex(col);
      for (let j = 0; j < r * 2; j++) for (let i = 0; i < r * 2; i++) { const d = Math.max(0, 1 - Math.hypot(i - r + .5, j - r + .5) / r), v = Math.floor(d * d * 6 + BAYER[(j & 3) * 4 + (i & 3)] / 16) / 6, o = (j * r * 2 + i) * 4; im.data[o] = p[0]; im.data[o + 1] = p[1]; im.data[o + 2] = p[2]; im.data[o + 3] = v * 215; }
      q.putImageData(im, 0, 0); if (glows.size > 160) glows.clear(); glows.set(k, s);
    }
    const g0 = c.globalAlpha; c.globalAlpha = g0 * Math.min(1, Math.max(0, a)); c.drawImage(s, Math.round(x - r), Math.round(y - r)); c.globalAlpha = g0;
  }
  const alpha = (a, fn) => { const o = c.globalAlpha; c.globalAlpha = o * a; fn(); c.globalAlpha = o; };
  function stars(n, seed, y1 = H, cols = ['#ffffff', '#9fb4ff', '#ffd9a8']) { const r = rng(seed); for (let i = 0; i < n; i++) { const b = r(); c.globalAlpha = 0.25 + b * 0.75; R(r() * LW - PAD, r() * y1, b > .94 ? 2 : 1, b > .94 ? 2 : 1, cols[(r() * cols.length) | 0]); } c.globalAlpha = 1; }
  function ridge(y, amp, col, seed, lit, rough = 1) { const r = rng(seed), p = [r() * 9, r() * 9, r() * 9]; for (let x = -PAD; x < W + PAD; x++) { const h = Math.sin(x * .021 + p[0]) * .5 + Math.sin(x * .057 + p[1]) * .3 + Math.sin(x * .16 + p[2]) * .14 * rough + (r() - .5) * .08 * rough, t = y - h * amp; R(x, t, 1, H - t + 2, col); if (lit) R(x, t, 1, 1, lit); } }
  function city(base, lo, hi, col, win, seed, o = {}) {
    const r = rng(seed); let x = -PAD - r() * 10;
    while (x < W + PAD) {
      const w = 9 + r() * (o.w || 17) | 0, h = lo + r() * r() * (hi - lo), y = base - h; R(x, y, w, H - y, col); R(x, y, 1, H - y, mix(col, '#ffffff', .1)); R(x + w - 1, y, 1, H - y, mix(col, '#000000', .35));
      if (r() > .55) R(x + w / 2, y - 4 - r() * 9, 1, 14, col); if (r() > .7) R(x + 2, y - 3, w - 5, 3, col);
      if (win) for (let j = y + 3; j < base; j += 4) for (let i = x + 2; i < x + w - 2; i += 3) if (r() < (o.lit ?? .34)) R(i, j, 1, 2, win[(r() * win.length) | 0]);
      x += w + (r() > .7 ? 2 : 0);
    }
  }
  function rocks(top, col, seed, lit) { const r = rng(seed); for (let x = -PAD; x < W + PAD;) { const w = 7 + r() * 16, h = 8 + r() * r() * 46; if (top) poly([[x, -1], [x + w, -1], [x + w * .5, h]], col); else poly([[x, H + 1], [x + w, H + 1], [x + w * .55, H - h]], col); if (lit) line(x + w * (top ? .15 : .1), top ? 0 : H, x + w * .5, top ? h - 1 : H - h + 1, lit); x += w * .72; } }
  function person(x, y, h, col, o = {}) { const w = Math.max(2, h * .3), hd = Math.max(2, h * .24); R(x - hd / 2, y - h, hd, hd, o.head || col); R(x - w / 2, y - h + hd, w, h * .4, col); const lw = Math.max(1, w * .38); R(x - w / 2, y - h * .38, lw, h * .38, col); R(x + w / 2 - lw, y - h * .38, lw, h * .38, col); if (o.arm) line(x, y - h * .7, x + o.arm * h * .36, y - h * .98, col, lw); if (o.lit) R(x - w / 2, y - h + hd, 1, h * .5, o.lit); }
  function jet(x, y, s, col, lit, f = 1) { const P = (l, k) => poly(l.map(([a, b]) => [x + a * s * f, y + b * s]), k); P([[-10, 0], [-11, -5], [-7, -1.6], [2, -2.2], [6, -1], [12, .6], [6, 1.4], [-9, 1.6]], col); P([[-3, .4], [3, .4], [-5, 3.4], [-7, 3.4]], mix(col, '#000000', .3)); P([[2, -2], [4, -3], [7, -1]], lit); }
  function car(x, y, s, col, lamp, f = 1) { const P = (l, k) => poly(l.map(([a, b]) => [x + a * s * f, y + b * s]), k); P([[-10, 0], [-10, -3], [-5, -3.6], [-2, -6], [4, -6], [7, -3.4], [11, -2.4], [11, 0]], col); P([[-1.4, -3.6], [-.6, -5.3], [3.4, -5.3], [5.4, -3.6]], '#9fe8ff'); disc(x - 6 * s * f, y, 1.7 * s, '#07060f'); disc(x + 7 * s * f, y, 1.7 * s, '#07060f'); R(x + (f > 0 ? 10 : -11) * s, y - 2.2 * s, s, s, lamp || '#fff2b0'); }
  const spr = (key, x, y, w, a = 1) => { const im = sprite(key), iw = im && (im.naturalWidth || im.width); if (!iw) return; const h = w * (im.naturalHeight || im.height) / iw; alpha(a, () => { c.imageSmoothingEnabled = false; c.drawImage(im, Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h)); }); };
  // moving parts
  function motes(n, t, col, o = {}) { const { vx = 0, vy = -14, sway = 6, y0 = 0, y1 = H, s = 1, seed = 5 } = o, r = rng(seed), cols = Array.isArray(col) ? col : [col], h = y1 - y0; for (let i = 0; i < n; i++) { const k = .5 + r(), px = r() * (W + 20), py = r() * h, z = r(), x = ((px + t * vx * k + Math.sin(t * 1.3 + i) * sway) % (W + 20) + W + 20) % (W + 20) - 10, y = y0 + ((py + t * vy * k) % h + h) % h; c.globalAlpha = .35 + z * .6; R(x, y, z > .8 ? s + 1 : s, z > .8 ? s + 1 : s, cols[i % cols.length]); } c.globalAlpha = 1; }
  function rain(n, t, col, v = 210) { const r = rng(8); for (let i = 0; i < n; i++) { const x = (r() * (W + 60) - t * v * .28) % (W + 60), y = (r() * H + t * v * (.8 + r() * .4)) % H, xx = x < -10 ? x + W + 60 : x; alpha(.5, () => line(xx, y, xx - 2, y + 7, col)); } }
  function fog(y, t, col, a = .18, h = 9, v = 4) { alpha(a, () => { for (let i = 0; i < 6; i++) { const x = ((i * 61 + t * v * (1 + i % 3 * .4)) % (W + 130)) - 65; disc(x, y + (i % 3) * 5, 52, col, h * (.6 + (i % 3) * .3)); } }); }
  function beam(x, w0, w1, y0, y1, col, a) { alpha(a, () => { poly([[x - w0, y0], [x + w0, y0], [x + w1, y1], [x - w1, y1]], col); }); }
  function twinkle(n, t, seed, y1 = H) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * y1, k = Math.sin(t * (1 + r() * 2) + i * 3); if (k > .55) { R(x, y, 1, 1, '#ffffff'); if (k > .93) { alpha(.6, () => { R(x - 2, y, 5, 1); R(x, y - 2, 1, 5); }); } } } }
  function staticBars(t, a = 1) { const n = Math.floor(t * 9), r = rng(n * 77 + 5); alpha(a, () => { for (let i = 0; i < 5; i++) { if (r() > .55) { c.globalAlpha = .10 + r() * .22; R(-2, r() * H, W + 4, 1 + r() * 4, r() > .5 ? '#ff44ee' : '#00ffdd'); } } c.globalAlpha = .5; for (let i = 0; i < 26; i++) R(r() * W, r() * H, 1 + r() * 3, 1, r() > .5 ? '#ffd0fa' : '#c8fff6'); }); c.globalAlpha = 1; }
  function eye(x, y, r, t, k = 1) { // Astral Eclipse in the sky: a black sun with a watching ring
    glow(x, y, r * 2.4, '#ff44ee', .5 * k); glow(x, y, r * 1.7, '#ffd447', .55 * k); disc(x, y, r, '#05020c'); ring(x, y, r + 1, '#ffe9a8', 1); ring(x, y, r + 3, '#ff9a3a', 1, r + 3, t * .4, t * .4 + 4.4); ring(x, y, r + 6, '#ff44ee', 1, r + 6, -t * .3, -t * .3 + 3.2);
    const o = Math.abs(Math.sin(t * .37)) > .06 ? 1 : .15; disc(x, y, r * .46, '#ff44ee', r * .24 * o); disc(x + Math.sin(t * .5) * r * .13, y, r * .17, '#fff4d0', r * .2 * o);
  }
  function tunnel(cx, cy, cols, n = 9, sq = .72) { for (let i = 0; i < n; i++) { const k = 1 - i / n; disc(cx, cy, 170 * k * k + 9, cols[i % cols.length], (170 * k * k + 9) * sq); } }
  function frozen(x, y, h, t, i) { beam(x, h * .3, h * .5, 0, y + 1, '#ff66e0', .16 + .07 * Math.sin(t * 2 + i)); }

  // def(id, name, layers: [[depth, paint], ...], live)
  const def = (id, name, layers, live) => { SC[id] = { name, layers, live }; };

  // ================= PROLOGUE =================
  def('academy_day', 'Vanguard Academy, nine years ago', [
    [0, () => { sky(['#2d5fa8', '#7fb0cf', '#ffd9a0', '#ff9f6b']); glow(170, 96, 62, '#fff0b8', .9); disc(170, 96, 15, '#fff6d6'); const r = rng(4); for (let i = 0; i < 9; i++) { const x = r() * LW - 20, y = 14 + r() * 50, w = 16 + r() * 24; disc(x, y, w, '#ffe6c8', 3); disc(x + 6, y - 3, w * .5, '#fff4e2', 3); } }],
    [.35, () => { ridge(110, 12, '#8d6f8c', 7, '#c79a94'); ridge(120, 8, '#5d5474', 12, '#8a7290'); }],
    [.7, () => { R(-PAD, 126, LW, 50, '#4a4f63'); R(-PAD, 126, LW, 1, '#ffcf9a'); for (let i = -1; i < 9; i++) R(i * 34, 148, 18, 2, '#e9e2c8'); poly([[6, 126], [6, 100], [18, 90], [60, 90], [72, 100], [72, 126]], '#39415c'); poly([[14, 126], [14, 104], [64, 104], [64, 126]], '#1c2136'); R(16, 92, 46, 1, '#ffcf9a'); R(28, 95, 22, 5, '#ffd447'); R(88, 74, 1, 53, '#dfe4f2'); R(104, 80, 1, 47, '#dfe4f2'); }],
    [1, () => { jet(146, 139, 1.9, '#c8d2e6', '#38c8ff'); jet(206, 143, 2, '#e8685c', '#ffe08a'); person(174, 158, 19, '#26304e', { lit: '#ffcf9a', head: '#e8685c' }); person(187, 158, 20, '#26304e', { lit: '#ffcf9a', head: '#58b8e8', arm: 1 }); }]
  ], (t) => { for (const [x, y, k] of [[89, 74, '#ff3355'], [105, 80, '#38c8ff']]) for (let i = 0; i < 14; i++) R(x + i, y + Math.sin(t * 6 - i * .55) * 1.4 + 1, 1, 8, i % 5 === 4 ? mix(k, '#000000', .2) : k); const x = (t * 16) % 330 - 40; alpha(.8, () => line(x - 60, 26, x, 20, '#ffffff')); R(x, 19, 4, 2, '#ffffff'); for (let i = 0; i < 4; i++) { const bx = (i * 70 + t * 9) % 260 - 10, b = Math.sin(t * 8 + i) > 0 ? 1 : -1; line(bx - 2, 56 + i * 5 - b, bx, 56 + i * 5, '#3a3a58'); line(bx, 56 + i * 5, bx + 2, 56 + i * 5 - b, '#3a3a58'); } });

  def('finals_dogfight', 'The 2042 Academy Finals', [
    [0, () => { sky(['#16315e', '#3f78a8', '#e8b08a', '#c8604e']); glow(40, 120, 70, '#ffe0a0', .8); }],
    [.4, () => { const r = rng(9); for (let i = 0; i < 26; i++) { const x = r() * LW - 16, y = 100 + r() * 60; disc(x, y, 14 + r() * 26, mix('#f4c8a4', '#a86478', r()), 5 + r() * 6); } }],
    [1, () => { const r = rng(3); for (let i = 0; i < 12; i++) disc(r() * LW - 16, 158 + r() * 14, 26 + r() * 20, mix('#7c4a68', '#4a3058', r()), 9); }]
  ], (t) => { const y = 66 + Math.sin(t * 1.5) * 5; alpha(.7, () => { line(0, y + 8, 150, y, '#ffffff'); line(0, y + 48, 70, y + 38, '#bfe6ff'); }); jet(166, y, 1.8, '#e8685c', '#ffe08a'); jet(82, y + 38, 1.8, '#c8d2e6', '#38c8ff'); for (let i = 0; i < 4; i++) { const k = (t * 1.6 + i * .25) % 1; R(-10 + k * 90, y + 50 - k * 10 + i * 3, 9, 1, '#ff4a4a'); } for (let i = 0; i < 6; i++) { const k = (t * 2 + i / 6) % 1; alpha(1 - k, () => disc(60 - k * 34, y + 40 + k * 4, 2 + k * 6, k < .3 ? '#ffd447' : '#5a4a5a')); } });

  def('radio_room', 'The Pilot’s attic', [
    [0, () => { R(-PAD, 0, LW, H, '#120f22'); for (let x = -PAD; x < 260; x += 17) R(x, 0, 1, 130, '#1b1730'); poly([[-16, 0], [110, 0], [-16, 66]], '#0c0a18'); }],
    [.25, () => { c.save(); c.beginPath(); c.rect(24 + 0, 26, 76, 70); c.clip(); R(24, 26, 76, 70, '#0a1230'); stars(60, 5, 96); disc(84, 42, 7, '#e8ecff'); disc(81, 40, 6, '#0a1230'); city(100, 8, 34, '#0a0d20', ['#ffd890', '#7fb0ff'], 6, { w: 8 }); c.restore(); R(22, 24, 80, 2, '#4a3c4e'); R(22, 96, 82, 4, '#5a4858'); R(22, 24, 2, 74, '#4a3c4e'); R(100, 24, 2, 74, '#4a3c4e'); R(61, 26, 2, 70, '#4a3c4e'); R(22, 60, 80, 2, '#4a3c4e'); }],
    [.55, () => {
      glow(196, 84, 60, '#ff9a3a', .55); R(104, 118, 152, 7, '#5a3a34'); R(104, 118, 152, 1, '#9a6a4c'); R(112, 125, 5, 46, '#3a2628'); R(232, 125, 5, 46, '#3a2628'); // desk
      R(122, 74, 74, 44, '#2c3346'); R(122, 74, 74, 2, '#5a6a8a'); R(126, 80, 32, 18, '#06140f'); R(164, 80, 28, 14, '#1a2030'); for (let i = 0; i < 5; i++) disc(130 + i * 7, 107, 2, '#8a94ac'); for (let i = 0; i < 4; i++) R(168 + i * 6, 101, 3, 9, '#495674'); // transmitter
      R(204, 100, 3, 18, '#2a2030'); poly([[196, 101], [215, 101], [210, 90], [201, 90]], '#c8503a'); R(217, 104, 16, 14, '#6a4a36'); R(219, 106, 12, 10, '#ffcf9a'); person(223, 116, 8, '#c84a4a'); person(228, 116, 8, '#3a78a8');
      R(180, 20, 46, 32, '#1f1930'); R(182, 22, 42, 28, '#2c2442'); for (let i = 0; i < 4; i++) R(186, 27 + i * 5, 20 + (i * 7) % 14, 1, '#6a5a86'); R(186, 24, 10, 1, '#ff3355');
    }],
    [1, () => { poly([[128, H], [130, 142], [138, 132], [160, 132], [168, 142], [170, H]], '#0a0814'); disc(149, 122, 10, '#0a0814', 12); R(141, 112, 1, 14, '#ff9a3a'); ring(149, 121, 11, '#241c34', 2, 12, 3.3, 6.1); R(137, 118, 4, 9, '#241c34'); }]
  ], (t) => { const o = off(.55); for (let i = 0; i < 32; i++) { const k = (t * 1.2) % 1.7, a = k < 1 ? Math.sin(i * 1.7 + t * 20) * Math.sin(i / 32 * 3.14) * 7 : Math.sin(i * 3 + t * 30) * .6; R(126 + i + o, 89 + a, 1, 1, '#44ff88'); } for (const x of [171, 185]) { disc(x + o, 87, 5, '#8a94ac'); disc(x + o, 87, 2, '#1a2030'); for (let i = 0; i < 3; i++) R(x + o + Math.cos(t * 2 + i * 2.09) * 4, 87 + Math.sin(t * 2 + i * 2.09) * 4, 1, 1, '#1a2030'); } if (t % 1.2 < .6) { R(190 + o, 76, 3, 2, '#ff3344'); glow(191 + o, 77, 9, '#ff3344', .8); } glow(205 + o, 104, 22, '#ffb860', .4 + .04 * Math.sin(t * 9)); motes(14, t, '#ffcf9a', { vy: -3, sway: 9, y0: 60, y1: 130 }); });

  def('sky_tear', 'The night the sky answered', [
    [0, () => { sky(['#0a0420', '#2a0a48', '#6a1a6a', '#d04a7a']); stars(90, 3, 90); }],
    [.4, () => { city(150, 22, 66, '#1c0c34', ['#ff8ad8', '#ffd890'], 4); }],
    [.8, () => { city(168, 14, 46, '#0c0618', ['#ffd890', '#8ad8ff'], 9, { w: 22, lit: .22 }); }],
    [1, () => { R(-PAD, 160, LW, 12, '#05030c'); person(50, 161, 13, '#05030c'); person(60, 161, 12, '#05030c', { arm: 1 }); person(150, 161, 13, '#05030c'); person(157, 161, 9, '#05030c'); }]
  ], (t) => { eye(134, 44, 21, t); for (let i = 0; i < 4; i++) beam(38 + i * 56 + Math.sin(t * .7 + i) * 6, 3, 12, 0, 162, i % 2 ? '#ff44ee' : '#00ffdd', .12 + .05 * Math.sin(t * 3 + i)); staticBars(t); });

  // ================= ACT I =================
  def('orbit_static', 'High orbit over Earth', [
    [0, () => { sky(['#03040f', '#070a22', '#0c1438']); stars(170, 11); glow(60, 40, 60, '#6a2a8a', .4); glow(190, 30, 46, '#1a5a9a', .45); }],
    [.3, () => { disc(206, 34, 13, '#8a90a8'); disc(202, 31, 11, '#b8bed0'); disc(208, 38, 2, '#7a8098'); disc(199, 30, 2, '#969cb2'); }],
    [.6, () => { glow(120, 300, 178, '#58c8ff', .95); disc(120, 300, 158, '#7fe0ff'); disc(120, 302, 158, '#164a86'); const r = rng(21); for (let i = 0; i < 44; i++) { const x = r() * 250, y = 148 + Math.abs(x - 120) * .13 + r() * 24; disc(x, y, 4 + r() * 13, r() > .55 ? '#2a7a5c' : '#e6f4ff', 1 + r() * 2.4); } }]
  ], (t) => { twinkle(40, t, 6, 130); for (let i = 0; i < 3; i++) { const x = 46 + i * 70 + Math.sin(t * .5 + i) * 7; beam(x, 1, 15, 0, 152, '#ff44ee', .14 + .06 * Math.sin(t * 4 + i * 2)); if (Math.sin(t * 5 + i * 1.7) > -.4) alpha(.5, () => jet(x, 70 + i * 16, .9, '#ffb8f4', '#ffffff')); } staticBars(t, .5); });

  def('foundry_orbit', 'The Crimson Forge blockade', [
    [0, () => { sky(['#0c0208', '#2c0a10', '#7a2014', '#d0561c']); stars(80, 8, 100); glow(180, 140, 90, '#ff9a3a', .55); }],
    [.4, () => { poly([[-20, 78], [40, 64], [120, 66], [150, 76], [146, 92], [60, 98], [-20, 96]], '#2c0f16'); for (let i = 0; i < 9; i++) R(6 + i * 15, 52 + (i * 13) % 12, 5, 24, '#2c0f16'); line(-16, 78, 40, 64, '#ff7a3a'); line(40, 64, 120, 66, '#ff7a3a'); for (let i = 0; i < 16; i++) R(2 + i * 9, 80 + (i % 3) * 4, 4, 2, i % 4 ? '#ffb040' : '#ff5030'); }],
    [.9, () => { poly([[110, 172], [124, 120], [176, 104], [262, 116], [262, 172]], '#14060c'); line(124, 120, 176, 104, '#ff8a4a'); line(176, 104, 260, 116, '#ff8a4a'); for (let i = 0; i < 4; i++) { R(150 + i * 26, 130, 14, 22, '#5a1408'); R(152 + i * 26, 134, 10, 18, '#ff7a1a'); R(154 + i * 26, 140, 6, 12, '#ffe070'); } }]
  ], (t) => { const o = off(.9); for (let i = 0; i < 4; i++) glow(157 + i * 26 + o, 144, 18, '#ff8a2a', .45 + .25 * Math.sin(t * 6 + i * 2)); motes(46, t, ['#ffb040', '#ff6030', '#ffe070'], { vy: -22, vx: -8 }); });

  def('metro_burning', 'Metro Sector 4', [
    [0, () => { sky(['#140616', '#4a0f28', '#b03a24', '#ff9a3a']); glow(120, 150, 110, '#ffb040', .6); }],
    [.25, () => city(150, 30, 88, '#4a1626', ['#ff9a3a'], 5, { lit: .12 })],
    [.55, () => { city(162, 22, 70, '#260c1c', ['#ffb040', '#ff6030'], 14, { lit: .26, w: 20 }); R(-PAD, 112, LW, 4, '#160812'); for (let i = -1; i < 7; i++) R(i * 44 + 8, 116, 4, 60, '#160812'); }],
    [1, () => { R(-PAD, 158, LW, 14, '#0c0510'); const r = rng(6); for (let i = 0; i < 22; i++) { const x = r() * LW - 16; poly([[x, 160], [x + 8, 160], [x + 3 + r() * 4, 148 + r() * 8]], '#0c0510'); } }]
  ], (t) => { const x = 250 - (t * 34) % 380, o = off(.55); for (let i = 0; i < 4; i++) { R(x + i * 25 + o, 102, 23, 10, '#3a1a2c'); for (let j = 0; j < 4; j++) R(x + i * 25 + 3 + j * 5 + o, 105, 3, 3, '#ffe6a0'); } for (let i = 0; i < 6; i++) { const fx = 14 + i * 42; glow(fx, 158, 22 + 3 * Math.sin(t * 8 + i), '#ff7a1a', .5); } for (let i = 0; i < 9; i++) alpha(.3, () => disc(((i * 41 + t * 6) % 280) - 20, 30 + (i * 17) % 34, 22, '#1a0a14', 7)); beam(66 + Math.sin(t * .6) * 8, 3, 17, 0, 158, '#ff44ee', .16); beam(184 - Math.sin(t * .5) * 8, 3, 17, 0, 158, '#ff44ee', .16); motes(50, t, ['#ffb040', '#ff6030'], { vy: -26 }); });

  def('metro_frozen', 'Founders’ Plaza, 8:42 forever', [
    [0, () => { sky(['#1a0a34', '#4a1a5a', '#a84a7a']); stars(40, 9, 60); }],
    [.3, () => { city(140, 26, 74, '#2a1244', ['#ffb8f0'], 12, { lit: .16 }); }],
    [.55, () => { R(108, 38, 26, 104, '#1c0e30'); poly([[104, 40], [121, 18], [138, 40]], '#140a24'); disc(121, 54, 10, '#ffe9c0'); ring(121, 54, 10, '#8a5a7a', 1); line(121, 54, 113, 57, '#1c0e30'); line(121, 54, 116, 55, '#1c0e30', 2); R(-PAD, 138, LW, 34, '#3a2350'); for (let i = 0; i < 8; i++) R(-PAD, 141 + i * i * .55, LW, 1, '#4c3066'); }],
    [1, () => { [[24, 156, 24], [42, 150, 20], [76, 160, 27], [90, 160, 16], [158, 152, 21], [182, 161, 27], [206, 152, 21], [226, 160, 26]].forEach(([x, y, h], i) => { person(x, y, h, '#7a4a8a', { lit: '#ffc8f6', head: '#c88ab8', arm: i === 5 ? -1 : 0 }); }); R(178, 160, 9, 1, '#2a1a3c'); }]
  ], (t) => { const o = off(1); [[24, 156, 24], [42, 150, 20], [76, 160, 27], [90, 160, 16], [158, 152, 21], [182, 161, 27], [206, 152, 21], [226, 160, 26]].forEach(([x, y, h], i) => frozen(x + o, y, h, t, i)); motes(34, t, ['#ffb8f4', '#ffffff'], { vy: -9, sway: 2 }); staticBars(t, .6); });

  def('frozen_town', 'Harrow, under the ice', [
    [0, () => { sky(['#04101e', '#0a2c44', '#1a6078']); glow(120, 96, 100, '#58d8ff', .4); }],
    [.3, () => { rocks(true, '#0c2a40', 7, '#2a7090'); ridge(122, 10, '#0e3248', 3, '#3a90a8'); }],
    [.6, () => { const house = (x, y, w, h, col) => { R(x, y - h, w, h, col); poly([[x - 3, y - h], [x + w / 2, y - h - w * .55], [x + w + 3, y - h]], mix(col, '#c8f4ff', .5)); R(x + w * .2, y - h * .65, 4, 5, '#0a2030'); R(x + w * .65, y - h * .65, 4, 5, '#0a2030'); }; house(14, 142, 28, 20, '#285a70'); house(48, 144, 22, 16, '#1f4c62'); house(178, 143, 30, 21, '#285a70'); house(214, 145, 24, 17, '#1f4c62'); R(112, 76, 20, 68, '#2e6880'); poly([[108, 77], [122, 54], [136, 77]], '#a8e8f4'); R(116, 82, 12, 15, '#071824'); poly([[118, 94], [120, 85], [124, 85], [126, 94]], '#e0b050'); R(121, 94, 2, 2, '#fff0b0'); }],
    [1, () => { ridge(150, 5, '#bfeeff', 9, '#ffffff', .4); ridge(158, 5, '#5aa8c4', 5, '#bfeeff', .4); person(88, 156, 21, '#1a1420', { head: '#ffd447' }); }]
  ], (t) => { const o = off(1); glow(94 + o, 142, 30 + Math.sin(t * 7) * 1.4, '#ffc060', .75); R(93 + o, 141, 3, 4, '#fff4c0'); motes(48, t, '#ffffff', { vy: 9, sway: 10 }); fog(140, t, '#bfeeff', .12); });

  def('borer_tunnel', 'The bedrock chase', [
    [0, () => { R(-PAD, 0, LW, H, '#0c0610'); tunnel(120, 78, ['#38202a', '#2c1822', '#22121c', '#180c16'], 10); }],
    [.5, () => { const r = rng(12); for (let i = 0; i < 40; i++) { const a = r() * TAU, d = 74 + r() * 80; disc(120 + Math.cos(a) * d, 78 + Math.sin(a) * d * .7, 2 + r() * 5, r() > .5 ? '#4c2c34' : '#5e3a3c', 2 + r() * 3); } for (let i = 0; i < 14; i++) { const a = r() * TAU, d = 90 + r() * 50, x = 120 + Math.cos(a) * d, y = 78 + Math.sin(a) * d * .7; poly([[x, y - 4], [x + 3, y], [x, y + 4], [x - 3, y]], ['#00ffdd', '#ff44ee', '#ffd447'][i % 3]); } }],
    [1, () => { rocks(true, '#07040a', 4); rocks(false, '#07040a', 8); }]
  ], (t) => { const s = 13 + 2.5 * Math.sin(t * .9), sx = Math.sin(t * 22) * .7; disc(120 + sx, 78, s * 1.7, '#5a5f70', s * 1.5); for (let i = 0; i < 9; i++) { const a = t * 3 + i * TAU / 9; poly([[120 + sx + Math.cos(a) * s * 1.7, 78 + Math.sin(a) * s * 1.5], [120 + sx + Math.cos(a + .4) * s * 1.7, 78 + Math.sin(a + .4) * s * 1.5], [120 + sx, 78]], i % 2 ? '#8a90a4' : '#3a3f50'); } disc(120 + sx, 78, s * .5, '#ff3a2a'); glow(120, 78, 46, '#ff4a2a', .55 + .15 * Math.sin(t * 6)); motes(40, t, ['#a87a5a', '#6a4a40'], { vy: 34, sway: 2 }); });

  def('neon_highway', 'The Neon Expressway', [
    [0, () => { sky(['#10042a', '#3a0a5a', '#b02a7a', '#ff8a5a'], 0, 98); stars(70, 13, 60); glow(120, 78, 70, '#ff6aa0', .6); disc(120, 78, 30, '#ffd86a'); for (let i = 0; i < 6; i++) R(88, 72 + i * 5, 66, 1 + i * .5, '#e0508a'); }],
    [.3, () => { ridge(94, 14, '#4a1466', 8, '#c04aa8'); city(98, 6, 26, '#2a0a48', ['#ffd890', '#00ffdd'], 17, { w: 9 }); }],
    [.55, () => { R(-PAD, 98, LW, 80, '#160830'); poly([[114, 98], [126, 98], [226, H + 2], [14, H + 2]], '#1c1430'); line(114, 98, 14, H, '#ff44ee', 2); line(126, 98, 226, H, '#ff44ee', 2); }]
  ], (t) => { for (let i = 0; i < 7; i++) { const p = ((t * .9 + i / 7) % 1) ** 2, y = 98 + p * 74; alpha(.5, () => R(-2, y, W + 4, 1, '#6a2a9a')); for (const s of [-.34, .34]) R(120 + s * (12 + p * 200), y, 1 + p * 4, 1 + p * 9, '#fff0c0'); for (const s of [-1, 1]) { const x = 120 + s * (12 + p * 150), h = 8 + p * 90; R(x, y - h, 1 + p * 2, h, '#3a1a5a'); R(x - (s > 0 ? 8 * p + 2 : 0), y - h, 3 + p * 9, 1 + p * 2, '#00ffdd'); } } });

  def('evac_tunnel', 'Tunnel 9, the way out', [
    [0, () => { R(-PAD, 0, LW, H, '#0a0c16'); for (let i = 0; i < 9; i++) { const k = (1 - i / 9) ** 1.7; poly([[120 - 170 * k - 8, H], [120 - 170 * k - 8, 84 - 60 * k], [120 - 100 * k - 6, 78 - 90 * k], [120 + 100 * k + 6, 78 - 90 * k], [120 + 170 * k + 8, 84 - 60 * k], [120 + 170 * k + 8, H]], i % 2 ? '#1a2238' : '#141a2c'); } glow(120, 84, 40, '#ffe6b0', .95); poly([[112, 92], [112, 82], [116, 78], [124, 78], [128, 82], [128, 92]], '#fff4d8'); }],
    [.5, () => { poly([[113, 92], [127, 92], [250, H + 2], [-10, H + 2]], '#22283a'); line(113, 92, -10, H, '#ffd447'); line(127, 92, 250, H, '#ffd447'); }]
  ], (t) => { for (let i = 0; i < 8; i++) { const p = ((t * .55 + i / 8) % 1) ** 2.2; for (const s of [-1, 1]) { R(120 + s * (8 + p * 124) - (s > 0 ? 0 : p * 24), 80 - p * 66, 2 + p * 24, 1 + p * 4, '#ffb860'); } alpha(p, () => glow(120, 80 - p * 66, 50, '#ff9a3a', .2)); R(119, 92 + p * 80, 1 + p * 3, 1 + p * 9, '#dfe4f2'); } for (let i = 0; i < 4; i++) { const p = 1 - ((t * .16 + i / 4) % 1), y = 92 + p * p * 62, s = 2 + p * p * 22, x = 120 + 7 + p * p * 46; R(x, y - s, s * 1.25, s, i % 2 ? '#c8d2e6' : '#ffd447'); R(x + s * .15, y - s * .8, s * .95, s * .34, '#26304e'); R(x, y - s * .22, s * .22, s * .16, '#ff3344'); R(x + s, y - s * .22, s * .22, s * .16, '#ff3344'); } });

  def('citadel_lounge', 'Nova Citadel, observation lounge', [
    [0, () => { sky(['#04061a', '#0a1238', '#142458']); stars(120, 31); glow(70, 130, 92, '#58c8ff', .8); disc(70, 156, 76, '#8ae4ff'); disc(70, 158, 76, '#1a5490'); const r = rng(8); for (let i = 0; i < 16; i++) disc(16 + r() * 108, 96 + r() * 40, 5 + r() * 11, r() > .5 ? '#2f8464' : '#e6f4ff', 1 + r() * 2); }],
    [.45, () => { for (const x of [-20, 38, 96, 154]) { R(x, 0, 5, 132, '#232a48'); R(x, 0, 1, 132, '#4a5684'); } R(-PAD, 0, LW, 13, '#1a2038'); R(-PAD, 13, LW, 1, '#4a5684'); R(-PAD, 120, LW, 52, '#2a2444'); R(-PAD, 120, LW, 2, '#6a5a94'); R(178, 14, 90, 108, '#1c1a34'); }],
    [.8, () => { R(190, 62, 32, 72, '#3a2458'); R(190, 62, 32, 8, '#ff3355'); R(193, 74, 26, 20, '#0a0a18'); poly([[188, 100], [224, 100], [228, 107], [184, 107]], '#4a3070'); R(199, 102, 2, 2, '#ff3355'); R(207, 102, 2, 2, '#ffd447'); R(213, 102, 2, 2, '#00ffdd'); R(36, 134, 92, 5, '#6a4a5a'); R(36, 134, 92, 1, '#a87a80'); R(46, 139, 4, 32, '#3c2a3a'); R(114, 139, 4, 32, '#3c2a3a'); R(62, 126, 7, 8, '#e8e0d0'); R(69, 128, 2, 4, '#e8e0d0'); R(94, 127, 7, 7, '#c84a4a'); R(76, 131, 13, 3, '#c8b890'); }]
  ], (t) => { const o = off(.8); twinkle(24, t, 9, 80); for (let i = 0; i < 5; i++) R(196 + ((i * 7 + t * 6) % 20) + o, 78 + (i * 5) % 12, 2, 2, ['#ff3355', '#44ff66', '#38e8ff'][i % 3]); R(204 + Math.sin(t * 2) * 7 + o, 90, 3, 2, '#ffffff'); glow(206 + o, 84, 30, '#a855ff', .25 + .06 * Math.sin(t * 11)); for (let i = 0; i < 4; i++) { const k = (t * .4 + i / 4) % 1; alpha((1 - k) * .5, () => R(65 + Math.sin(t * 2 + i) * 2 + o, 125 - k * 13, 1, 2, '#ffffff')); } });

  def('overpass', 'Lift Bay Overpass', [
    [0, () => { sky(['#060818', '#121a42', '#3a2a6a', '#8a3a7a']); stars(100, 41, 90); disc(188, 34, 13, '#f4ecd8'); disc(184, 32, 2, '#d8ccb8'); disc(192, 38, 3, '#d8ccb8'); glow(188, 34, 36, '#f4ecd8', .4); }],
    [.25, () => city(140, 16, 62, '#1a1640', ['#ffd890', '#8ad8ff', '#ff8ad8'], 23, { lit: .4 })],
    [.5, () => { city(152, 8, 30, '#0e0c28', ['#ffd890', '#00ffdd'], 27, { lit: .4, w: 12 }); }],
    [1, () => { R(-PAD, 138, LW, 36, '#241e3a'); R(-PAD, 138, LW, 2, '#5a4c84'); R(-PAD, 122, LW, 2, '#3c3260'); for (let i = -1; i < 20; i++) R(i * 14, 122, 2, 17, '#3c3260'); car(86, 158, 2.9, '#8a3ae0', '#fff2b0'); R(30, 58, 2, 82, '#2a2444'); R(30, 58, 16, 2, '#2a2444'); }]
  ], (t) => { const o = off(1); glow(45 + o, 64, 34, '#ffc060', .6); R(41 + o, 60, 7, 2, '#fff0c0'); glow(120 + o, 151, 20, '#fff2b0', .5); for (let i = 0; i < 9; i++) { const x = ((i * 37 + t * (12 + i % 4 * 5)) % 270) - 15; R(x, 114 + (i % 3) * 5, 2, 1, i % 2 ? '#ff4a5a' : '#fff0c0'); } twinkle(22, t, 5, 70); });

  // ================= ACT II =================
  def('crystal_field', 'The Shattered Mirror', [
    [0, () => { sky(['#060420', '#14205a', '#2a6a9a']); stars(110, 51); glow(120, 80, 100, '#9a6aff', .35); }],
    [.35, () => shards(18, 5, .7)], [.8, () => shards(11, 9, 1.35)]
  ], (t) => { const r = rng(15); for (let i = 0; i < 14; i++) { const x = r() * W, y = r() * H, k = Math.sin(t * 1.4 + i * 1.9); if (k > .5) { alpha((k - .5) * 2, () => { R(x - 4, y, 9, 1, '#ffffff'); R(x, y - 4, 1, 9, '#ffffff'); }); } } for (let i = 0; i < 3; i++) if (Math.sin(t * 3 + i * 2) > -.2) alpha(.55, () => jet(50 + i * 68, 52 + i * 27, .8, '#bfe6ff', '#ffffff', i % 2 ? -1 : 1)); staticBars(t, .5); });
  function shards(n, seed, s) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * LW - 16, y = r() * H, h = (12 + r() * 26) * s, w = h * (.24 + r() * .16), k = (r() - .5) * h * .6; poly([[x + k, y - h], [x + w, y], [x - k, y + h], [x - w, y]], mix('#3a78c8', '#1c3a80', r())); poly([[x + k, y - h], [x + w, y], [x - k, y + h]], mix('#8ad8ff', '#5a8ae8', r())); line(x + k, y - h, x - k, y + h, '#e6fbff'); } }

  def('crash_site', 'Crash site, Static Flats', [
    [0, () => { sky(['#04060f', '#0c1430', '#2a2048', '#5a2c4a']); stars(140, 61, 110); }],
    [.3, () => { ridge(116, 14, '#1c1834', 9, '#3c3258'); }],
    [.6, () => { ridge(136, 7, '#2c2038', 13, '#54405c', .3); poly([[118, 142], [148, 132], [196, 118], [204, 122], [168, 144], [140, 150]], '#5a6478'); poly([[148, 132], [156, 112], [166, 128]], '#7a869c'); poly([[196, 118], [212, 112], [204, 122]], '#c8503a'); line(118, 142, 196, 118, '#9aa8c0'); R(174, 124, 9, 4, '#38586a'); }],
    [1, () => { ridge(158, 5, '#140e20', 17, '#3a2a44', .3); }]
  ], (t) => { const o = off(.6); for (let i = 0; i < 16; i++) { const k = (t * .22 + i / 16) % 1; alpha((1 - k) * .55, () => disc(150 + k * 44 + Math.sin(i * 3 + t) * 4 + o, 130 - k * 108, 4 + k * 15, k < .12 ? '#ff8a3a' : '#2a2436')); } glow(152 + o, 136, 28 + Math.sin(t * 9) * 2, '#ff7a2a', .75); const k = Math.min(1, t * .3), x = -14 + k * 58; for (const d of [0, 9]) glow(x + d, 150, 10, '#fff2c0', .95); beam(x + 40, 26, 9, 141, 153, '#fff2c0', .12); car(x - 4, 155, 1.6, '#8a3ae0', '#fffbe0'); staticBars(t, .35); });

  def('hangar_bay', 'Hangar 7, the X2 prototype', [
    [0, () => { sky(['#0a0e1e', '#141c36', '#1e2a4a']); for (let x = -16; x < 260; x += 28) { R(x, 0, 3, 130, '#26325a'); R(x, 0, 1, 130, '#3c4c7c'); } for (let y = 16; y < 120; y += 30) R(-PAD, y, LW, 2, '#26325a'); for (let i = 0; i < 5; i++) line(i * 60 - 20, 0, i * 60 + 10, 16, '#3c4c7c'); }],
    [.4, () => { R(-PAD, 128, LW, 44, '#2a3350'); R(-PAD, 128, LW, 1, '#6a7cb0'); for (let i = -1; i < 18; i++) poly([[i * 16, 136], [i * 16 + 8, 136], [i * 16 + 4, 141], [i * 16 - 4, 141]], '#ffd447'); R(8, 86, 26, 42, '#3a2c4c'); for (let i = 0; i < 4; i++) R(10, 90 + i * 9, 22, 6, '#54406a'); R(206, 98, 34, 30, '#48506a'); R(210, 102, 12, 8, '#00ffdd'); }],
    [.75, () => { poly([[60, 134], [180, 134], [170, 128], [70, 128]], '#141a2c'); jet(118, 116, 4.7, '#dfe6f8', '#00ffdd'); R(76, 122, 6, 8, '#6a7080'); R(134, 122, 6, 8, '#6a7080'); line(66, 116, 100, 111, '#ff3355', 2); person(52, 142, 21, '#1a2036', { head: '#2f7868', lit: '#8ad8ff' }); }]
  ], (t) => { const o = off(.75); beam(76, 7, 44, 0, 130, '#a8d8ff', .09); beam(164, 7, 44, 0, 130, '#a8d8ff', .09); const sp = t % 2.4 < 1.5; if (sp) { glow(158 + o, 114, 24, '#bfe6ff', .5 + .5 * Math.random()); const r = rng(Math.floor(t * 24)); for (let i = 0; i < 12; i++) R(158 + (r() - .5) * 28 + o, 112 + r() * 22, 1, 1 + r() * 2, r() > .5 ? '#fff4b0' : '#ffb040'); } glow(72 + o, 116, 20, '#00ffdd', .35 + .25 * Math.sin(t * 2)); });

  def('hangar_siege', 'Outside Gate B', [
    [0, () => { sky(['#0c0a20', '#2c1440', '#7a2a4a', '#d8603a']); glow(200, 120, 70, '#ff8a4a', .6); stars(40, 5, 50); }],
    [.3, () => { ridge(122, 10, '#3a1c3a', 21, '#7a3a50'); const r = rng(33); for (let i = 0; i < 30; i++) { const x = 90 + r() * 170, y = 108 + r() * 16; disc(x, y, 3 + r() * 3, '#200c22', 2 + r() * 2); R(x - 2, y - 1, 1, 1, '#7dff2b'); R(x + 1, y - 1, 1, 1, '#7dff2b'); } }],
    [.65, () => { poly([[-20, H], [-20, 44], [44, 44], [60, 60], [60, H]], '#2a3350'); R(-20, 44, 64, 2, '#7a8cc0'); R(-6, 70, 48, 100, '#141a2c'); for (let i = 0; i < 6; i++) R(-6, 74 + i * 15, 48, 2, '#ffd447'); R(8, 52, 24, 10, '#ff3355'); R(12, 55, 3, 5, '#ffffff'); R(18, 55, 3, 5, '#ffffff'); }],
    [1, () => { ridge(154, 4, '#120a18', 11, '#4a2838', .3); spr('rovers/rov_pathfinder', 88, 142, 44); }]
  ], (t) => { for (let i = 0; i < 4; i++) { const k = (t * 1.5 + i * .25) % 1; alpha(1 - k * .4, () => R(108 + k * 140, 135 - k * 26 + i, 9, 2, '#ffe070')); } for (let i = 0; i < 3; i++) { const k = (t * .8 + i / 3) % 1; alpha(1 - k, () => { disc(150 + i * 34, 116, 3 + k * 13, k < .35 ? '#fff4c0' : '#ff7a2a'); }); } beam(48, 3, 30, 46, 150, '#fff4d0', .1 + .02 * Math.sin(t * 20)); motes(30, t, ['#ff8a4a', '#7dff2b'], { vx: -20, vy: -8 }); });

  def('arcade_void', 'Mainframe layer 1, the endless arcade', [
    [0, () => { sky(['#03030e', '#0a0a30', '#1c1258']); stars(60, 71, 90, ['#38e8ff', '#ff44ee']); }],
    [.3, () => cabinets(9, 30, 98, .6, 4)], [.7, () => { for (let i = 0; i < 9; i++) R(-PAD, 124 + i * i * .62, LW, 1, '#3a2a8a'); for (let i = -9; i < 10; i++) line(120 + i * 12, 122, 120 + i * 46, H, '#2a1e6a'); cabinets(5, 58, 128, 1.15, 9); }]
  ], (t) => { const o = off(.7); for (let i = 0; i < 5; i++) { const x = 4 + i * 58 + o; if (Math.sin(t * 7 + i * 5) > -.85) glow(x + 11, 100, 25, ['#38e8ff', '#ff44ee', '#ffd447', '#44ff66', '#ff7a1a'][i], .4); R(x + 5 + ((t * 9 + i * 4) % 12), 98 + (i * 3) % 6, 2, 2, '#ffffff'); } const px = 256 - (t * 24) % 290, m = Math.sin(t * 14) > 0; disc(px, 153, 6, '#ffe038'); if (m) poly([[px, 153], [px - 8, 149], [px - 8, 157]], '#140e40'); for (let i = 1; i < 5; i++) R(px - 8 - i * 9, 152, 2, 2, '#ffe9a0'); });
  function cabinets(n, gap, y, s, seed) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = 4 + i * gap - (n > 6 ? 16 : 0), k = ['#38e8ff', '#ff44ee', '#ffd447', '#44ff66', '#ff7a1a'][i % 5], w = 22 * s, h = 48 * s; R(x, y - h, w, h, mix(k, '#0a0820', .78)); R(x, y - h, w, 6 * s, mix(k, '#0a0820', .2)); R(x + 3 * s, y - h + 10 * s, w - 6 * s, 14 * s, mix(k, '#05050f', .6)); for (let j = 0; j < 7; j++) R(x + 4 * s + r() * (w - 9 * s), y - h + (11 + r() * 11) * s, s, s, k); R(x - 1, y - h + 27 * s, w + 2, 3 * s, mix(k, '#0a0820', .45)); } }

  def('web_core', 'Layer 2, the web of loops', [
    [0, () => { sky(['#05020f', '#160628', '#340a3a']); }],
    [.35, () => { for (let i = 0; i < 14; i++) { const a = i * TAU / 14; line(120, 74, 120 + Math.cos(a) * 170, 74 + Math.sin(a) * 170, '#5a1a6a'); } for (let k = 1; k < 9; k++) for (let i = 0; i < 14; i++) { const a = i * TAU / 14, b = (i + 1) * TAU / 14, r = k * k * 2 + 9; line(120 + Math.cos(a) * r, 74 + Math.sin(a) * r, 120 + Math.cos(b) * r, 74 + Math.sin(b) * r, k % 2 ? '#8a2a9a' : '#5a1a6a'); } }],
    [.8, () => { const r = rng(6); for (let i = 0; i < 9; i++) { const x = r() * 240, y = r() * 150; R(x - 6, y - 5, 13, 10, '#1a0a2c'); ring(x, y, 8, '#ff44ee', 1, 7); R(x - 4, y - 3, 9, 6, '#4a1a5a'); person(x, y + 3, 6, '#ffb8f0'); } }]
  ], (t) => { spr('labyrinth/boss_spider', 120 + Math.sin(t * .7) * 5, 74 + Math.sin(t * 1.4) * 5, 58); for (let i = 0; i < 7; i++) { const a = i * TAU / 7 + .2, k = (t * .5 + i * .3) % 1; R(120 + Math.cos(a) * k * 150, 74 + Math.sin(a) * k * 150, 2, 2, '#00ffdd'); } glow(120, 74, 60, '#ff2a8a', .25 + .1 * Math.sin(t * 3)); });

  def('clockwork', 'Layer 3, the frozen clockwork', [
    [0, () => { sky(['#040a1a', '#0c2448', '#2a5a8a']); glow(120, 70, 90, '#8ad8ff', .3); }],
    [.4, () => { disc(120, 70, 62, '#143050'); disc(120, 70, 57, '#e6f0f8'); disc(120, 70, 53, '#bcd4e8'); for (let i = 0; i < 12; i++) { const a = i * TAU / 12; R(120 + Math.cos(a) * 46 - 1, 70 + Math.sin(a) * 46 - 1, i % 3 ? 2 : 4, i % 3 ? 2 : 4, '#143050'); } }],
    [1, () => { rocks(true, '#bfe8ff', 14, '#ffffff'); rocks(false, '#2a5a80', 24, '#8ad8ff'); }]
  ], (t) => { gear(26, 126, 30, t * .5, '#2a4a70', '#4a78a8'); gear(214, 130, 36, -t * .4, '#2a4a70', '#4a78a8'); gear(206, 26, 20, t * .7, '#23405f', '#3c6690'); const j = t % 1 < .12 ? .1 : 0; line(120, 70, 120 + Math.cos(2.83 + j) * 44, 70 + Math.sin(2.83 + j) * 44, '#143050', 2); line(120, 70, 120 + Math.cos(2.98) * 26, 70 + Math.sin(2.98) * 26, '#143050', 3); disc(120, 70, 4, '#ff3355'); motes(30, t, '#ffffff', { vy: 7 }); });
  function gear(x, y, r, a, col, lit) { for (let i = 0; i < 10; i++) { const k = a + i * TAU / 10; poly([[x + Math.cos(k - .16) * r * .85, y + Math.sin(k - .16) * r * .85], [x + Math.cos(k - .1) * r * 1.16, y + Math.sin(k - .1) * r * 1.16], [x + Math.cos(k + .1) * r * 1.16, y + Math.sin(k + .1) * r * 1.16], [x + Math.cos(k + .16) * r * .85, y + Math.sin(k + .16) * r * .85]], col); } disc(x, y, r * .92, col); ring(x, y, r * .8, lit, 1); disc(x, y, r * .28, '#081424'); for (let i = 0; i < 5; i++) { const k = a + i * TAU / 5; disc(x + Math.cos(k) * r * .54, y + Math.sin(k) * r * .54, r * .13, '#081424'); } }

  def('abyss_net', 'Layer 4, the abyssal subnet', [
    [0, () => { sky(['#020208', '#0a0424', '#200a48']); }],
    [.3, () => { for (let i = 0; i < 10; i++) disc(120, 120, 150 - i * 15, mix('#2a0f58', '#020208', i / 10), 52 - i * 5); }],
    [.9, () => { const r = rng(7); for (let i = 0; i < 16; i++) { const x = r() * 262 - 10; R(x, 0, 2, 22 + r() * 50, '#1a0c3c'); } }]
  ], (t) => { const r = rng(19); for (let i = 0; i < 46; i++) { const a0 = r() * TAU, sp = .2 + r() * .4, k = 1 - ((t * .09 * (1 + r()) + r()) % 1), d = k * 140; alpha(1 - k * .4, () => R(120 + Math.cos(a0 + t * sp + (1 - k) * 5) * d, 120 + Math.sin(a0 + t * sp + (1 - k) * 5) * d * .34, 2, 1, ['#ff44ee', '#a855ff', '#8ad8ff'][i % 3])); } glow(120, 120, 34, '#a855ff', .5 + .2 * Math.sin(t * 2)); disc(120, 120, 13, '#000000', 5); const words = 6; for (let i = 0; i < words; i++) { const k = (t * .12 + i / words) % 1, x = 24 + (i * 83) % 190; alpha(Math.sin(k * 3.14) * .75, () => { for (let j = 0; j < 5; j++) R(x + j * 7, k * 116, 4 + (j * i) % 3, 1, '#e4c4ff'); }); } });

  def('server_deck', 'Citadel server deck', [
    [0, () => { sky(['#060a18', '#0c1630', '#14264a']); }],
    [.35, () => { for (let i = 0; i < 8; i++) { const x = -14 + i * 35; R(x, 18, 28, 112, '#111a30'); R(x, 18, 28, 2, '#33466f'); for (let j = 0; j < 13; j++) R(x + 3, 24 + j * 8, 22, 5, '#1a2644'); } }],
    [.7, () => { R(-PAD, 128, LW, 44, '#1c2540'); R(-PAD, 128, LW, 1, '#5a74b0'); R(134, 100, 84, 5, '#3a4468'); R(140, 105, 4, 34, '#262f4c'); R(206, 105, 4, 34, '#262f4c'); R(146, 72, 32, 24, '#0a1020'); R(182, 76, 28, 20, '#0a1020'); R(148, 74, 28, 20, '#0c3a34'); R(184, 78, 24, 16, '#3a2a0c'); R(160, 96, 4, 4, '#262f4c'); R(194, 96, 4, 4, '#262f4c'); R(214, 95, 5, 5, '#ffd447'); person(118, 142, 22, '#120c22', { head: '#6a34b0', lit: '#00ffdd' }); poly([[60, 132], [92, 132], [88, 124], [64, 124]], '#8a5a3a'); R(66, 121, 20, 4, '#ffcf6a'); }]
  ], (t) => { const o = off(.35), r = rng(3); for (let i = 0; i < 90; i++) { const x = -11 + (i % 8) * 35 + 2 + r() * 18, y = 25 + ((r() * 13) | 0) * 8; if (Math.sin(t * (2 + r() * 6) + i) > .1) R(x + o, y + 1, 2, 1, ['#00ffdd', '#44ff66', '#ffd447', '#ff3355'][i % 4]); } const o2 = off(.7); for (let i = 0; i < 6; i++) { R(150 + o2, 76 + ((i * 3 + t * 5) % 17), 6 + (i * 5) % 17, 1, '#00ffdd'); R(186 + o2, 80 + ((i * 3 + t * 3) % 13), 4 + (i * 7) % 14, 1, '#ffd447'); } glow(164 + o2, 84, 32, '#00ffdd', .3); });

  def('magma_chamber', 'The magma shafts', [
    [0, () => { sky(['#120406', '#3a0c08', '#8a2408', '#ff7a1a']); glow(120, 160, 120, '#ffb040', .6); }],
    [.35, () => { rocks(true, '#2c0c0c', 5, '#8a3018'); ridge(112, 14, '#3c1210', 16, '#a83c18'); }],
    [.7, () => { ridge(138, 8, '#1c080a', 22, '#ff7a2a'); R(-PAD, 152, LW, 20, '#ff8a1a'); R(-PAD, 152, LW, 1, '#ffe88a'); }],
    [1, () => { poly([[-20, H], [-20, 138], [54, 142], [66, 156], [60, H]], '#120507'); line(-16, 138, 54, 142, '#ff7a2a'); person(40, 142, 20, '#120507', { head: '#ffd447', lit: '#ff9a3a' }); }]
  ], (t) => { for (let i = 0; i < 16; i++) R(((i * 29 + t * 9) % 260) - 10, 155 + (i % 4) * 4, 12 + i % 9, 1, i % 2 ? '#ffe070' : '#d8480c'); for (let i = 0; i < 5; i++) { const k = (t * .7 + i * .2) % 1, x = 90 + i * 34; if (k < .8) { R(x, 154 - Math.sin(k / .8 * 3.14) * (22 + i * 5), 2, 3, '#ffe070'); } } for (const x of [84, 196]) { for (let y = 60; y < 152; y += 3) R(x + Math.sin(y * .1 + t * 2) * 1.5, y, 5, 3, (y / 3 + Math.floor(t * 10)) % 5 ? '#ff8a1a' : '#ffe070'); glow(x + 2, 110, 26, '#ff7a1a', .4); } motes(44, t, ['#ffe070', '#ff6a1a'], { vy: -24 }); });

  def('dark_cavern', 'The shadow tunnels', [
    [0, () => { sky(['#04070c', '#0a1420', '#16242e']); }],
    [.4, () => { rocks(true, '#0c161f', 15, '#2a4250'); ridge(124, 13, '#0c161f', 31, '#2a4250'); }],
    [1, () => { ridge(150, 6, '#04070a', 18, '#1a2c34'); person(62, 152, 21, '#04070a', { head: '#ffd447' }); }]
  ], (t) => { const o = off(1); poly([[67 + o, 134], [240, 96 + Math.sin(t * .8) * 16], [240, 134 + Math.sin(t * .8) * 16]], 'rgba(255,240,180,.13)'); glow(68 + o, 134, 12, '#fff2c0', .9); const k = (t * .45) % 1; alpha(1 - k, () => ring(62 + o, 140, k * 190, '#00ffdd', 1, k * 120)); const a = k > .55 && k < .95 ? 1 : .12; for (const [x, y, s] of [[176, 92, 1], [206, 118, .7], [150, 60, .5]]) alpha(a, () => { disc(x - 5 * s, y, 3 * s, '#ff3344', 2 * s); disc(x + 5 * s, y, 3 * s, '#ff3344', 2 * s); ring(x, y + 3, 17 * s, '#5a1a2a', 1, 12 * s, 0, 3.14); }); });

  def('launch_zenith', 'The X2 climbs', [
    [0, () => { sky(['#050a26', '#1a3a7a', '#58a8d8', '#ffd8a0', '#ff9a6a']); stars(60, 81, 50); glow(196, 124, 80, '#fff0c0', .85); disc(196, 126, 16, '#fffbe6'); }],
    [.35, () => { const r = rng(5); for (let i = 0; i < 34; i++) disc(r() * LW - 16, 128 + r() * 40, 16 + r() * 24, mix('#ffe2c8', '#c87a94', r()), 5 + r() * 6); }],
    [1, () => { const r = rng(15); for (let i = 0; i < 16; i++) disc(r() * LW - 16, 158 + r() * 16, 20 + r() * 26, mix('#7a4a7a', '#4a3068', r()), 8 + r() * 5); }]
  ], (t) => { const y = 66 + Math.sin(t * 1.1) * 4; for (let i = 0; i < 26; i++) { const k = i / 26; alpha(1 - k, () => disc(104 - k * 92, y + 8 + k * k * 78, 2 + k * 9, k < .15 ? '#fff4c0' : k < .4 ? '#ffb070' : '#f0d8e0')); } c.save(); c.translate(126, y); c.rotate(-.42); jet(0, 0, 2.5, '#f2f6ff', '#00ffdd'); c.restore(); glow(106, y + 8, 15, '#00ffdd', .8); for (let i = 0; i < 9; i++) { const k = (t * 1.6 + i / 9) % 1; alpha(.5, () => line(250 - k * 290, 14 + i * 13, 268 - k * 290, 8 + i * 13, '#ffffff')); } });

  def('golden_citadel', 'The Celestial Citadel', [
    [0, () => { sky(['#5a3a10', '#c8882a', '#ffdf8a', '#fff6d6']); glow(120, 66, 110, '#ffffff', .75); }],
    [.3, () => { for (const [x, h, w] of [[40, 84, 15], [72, 104, 17], [120, 142, 28], [168, 104, 17], [200, 84, 15]]) { R(x - w / 2, 150 - h, w, h, '#e8b850'); R(x - w / 2, 150 - h, 2, h, '#fff0b8'); R(x + w / 2 - 3, 150 - h, 3, h, '#b8842c'); poly([[x - w * .7, 151 - h], [x, 151 - h - w * 1.3], [x + w * .7, 151 - h]], '#fff0b8'); for (let y = 160 - h; y < 146; y += 11) R(x - 1, y, 3, 6, '#8a5c1a'); } }],
    [.8, () => { const r = rng(8); for (let i = 0; i < 26; i++) disc(r() * LW - 16, 146 + r() * 26, 18 + r() * 22, mix('#fffbe8', '#f0c878', r()), 6 + r() * 6); }]
  ], (t) => { for (let i = 0; i < 12; i++) { const a = i * TAU / 12 + t * .08; alpha(.13, () => poly([[120, 60], [120 + Math.cos(a) * 230, 60 + Math.sin(a) * 230], [120 + Math.cos(a + .14) * 230, 60 + Math.sin(a + .14) * 230]], '#ffffff')); } ring(120, 18, 17, '#ffffff', 2, 5); for (let i = 0; i < 3; i++) alpha(.45 + .3 * Math.sin(t * 2 + i), () => person(60 + i * 60, 144, 15, '#fff8dc', { arm: i % 2 ? 1 : -1 })); motes(40, t, ['#ffffff', '#ffe9a0'], { vy: -7 }); });

  def('event_horizon', 'The event horizon', [
    [0, () => { sky(['#020208', '#0c0420', '#1c0a34']); stars(150, 91); }],
    [.5, () => { }]
  ], (t) => { const x = 120, y = 72; for (let i = 0; i < 22; i++) { const r = 34 + i * 4.4; ring(x, y, r, mix('#fff0b0', i < 11 ? '#ff7a2a' : '#7a1a8a', (i % 11) / 11), 2, r * .3, t * (1.4 - i * .045) + i, t * (1.4 - i * .045) + i + 4.9); } glow(x, y, 50, '#ff9a3a', .5); disc(x, y, 27, '#000000'); ring(x, y, 28, '#fff4d0', 1); ring(x, y, 31, '#ff9a3a', 1); for (let i = 0; i < 9; i++) { const r = 34 + i * 4.4; ring(x, y, r, '#ffc060', 2, r * .3, .35, 2.8); } const r = rng(4); for (let i = 0; i < 20; i++) { const k = 1 - ((t * .13 + r()) % 1), a = r() * TAU + (1 - k) * 4; R(x + Math.cos(a) * k * 150, y + Math.sin(a) * k * 88, 1 + k * 3, 1 + k * 2, '#8a7a9a'); } });

  def('memory_vault', 'The vault of every yesterday', [
    [0, () => { sky(['#06040e', '#140c2c', '#2c1a4c']); glow(120, 62, 80, '#ffd890', .5); }],
    [.3, () => shelves(15, 7, '#241640', 71)], [.75, () => { shelves(27, 13, '#1a1030', 72, true); R(-PAD, 140, LW, 32, '#120a22'); for (let i = 0; i < 6; i++) R(-PAD, 142 + i * i, LW, 1, '#22163c'); person(120, 154, 22, '#05030c', { head: '#6a34b0', lit: '#ffd890' }); }]
  ], (t) => { const r = rng(44); for (let i = 0; i < 40; i++) { const x = r() * W, y = r() * 132; const k = Math.sin(t * (.7 + r()) + i); if (k > 0 && Math.abs(x - 120) > 26) glow(x, y, 6, ['#ffd890', '#ff8ad8', '#8ad8ff'][i % 3], k * .85); } glow(120, 58, 27, '#fff4d0', .45 + .12 * Math.sin(t * 1.5)); motes(28, t, ['#ffd890', '#ffffff'], { vy: -5 }); });
  function shelves(w, h, col, seed, near) { const r = rng(seed); for (let side = -1; side <= 1; side += 2) for (let i = 0; i < (near ? 3 : 5); i++) { const x = 120 + side * ((near ? 52 : 20) + i * w) - (side < 0 ? w : 0), top = near ? -4 : 18 - i * 5; R(x, top, w - 1, 146 - top, col); for (let y = top + 3; y < 138; y += h) { R(x + 1, y + h - 3, w - 3, 1, mix(col, '#ffffff', .16)); for (let q = 2; q < w - 4; q += near ? 6 : 4) if (r() > .3) R(x + q, y + h - (near ? 9 : 6), near ? 4 : 2, near ? 6 : 3, mix(['#ffd890', '#ff8ad8', '#8ad8ff'][(r() * 3) | 0], col, .25 + r() * .4)); } } }

  def('dead_world', 'The first world that could not let go', [
    [0, () => { sky(['#0a0810', '#2a2030', '#5a4448', '#a87a5a']); stars(60, 95, 70, ['#ffffff']); }],
    [.25, () => { city(136, 30, 96, '#3c2f38', ['#241c26'], 45, { lit: .3 }); }],
    [.6, () => { city(152, 12, 54, '#261d28', ['#16101a'], 47, { lit: .3, w: 22 }); R(-PAD, 148, LW, 24, '#1c1520'); }],
    [1, () => { for (let i = 0; i < 17; i++) person(6 + i * 14.5 + (i * 7) % 5, 163 - (i % 3) * 3, 15 + (i * 5) % 6, '#4c3f48', { head: '#5c4c54' }); }]
  ], (t) => { disc(120, 50, 24, '#050308'); glow(120, 50, 50, '#ffcf8a', .4); ring(120, 50, 25, '#ffe9c0', 1); for (let i = 0; i < 17; i++) { const x = 6 + i * 14.5 + (i * 7) % 5 + off(1), y = 163 - (i % 3) * 3 - 15 - (i * 5) % 6; alpha(.22 + .12 * Math.sin(t * 1.2 + i), () => line(x, y, 120, 60, '#ffd890')); } motes(40, t, ['#a8948a', '#d8c4b0'], { vy: 5, vx: 4, sway: 8 }); });

  def('mantle_shaft', 'The long way down', [
    [0, () => { sky(['#0c0810', '#1c1020', '#3a1824', '#8a3020']); }],
    [.3, () => { for (let i = 0; i < 9; i++) { const y = i * 20; R(-PAD, y, LW, 20, mix('#3a2a3c', '#5a1e18', i / 9)); const r = rng(i + 3); for (let k = 0; k < 14; k++) R(r() * LW - 16, y + r() * 18, 4 + r() * 12, 1 + r() * 2, mix('#5a4454', '#8a3420', i / 9)); } R(82, 0, 76, H, '#0a0610'); }],
    [.7, () => { for (const x of [78, 156]) { R(x, 0, 6, H, '#5a5468'); R(x, 0, 1, H, '#9a92b0'); for (let y = 4; y < H; y += 14) R(x + 1, y, 4, 2, '#26222e'); } const r = rng(5); for (let i = 0; i < 16; i++) { const x = r() > .5 ? r() * 60 : 174 + r() * 66, y = r() * H; poly([[x, y - 5], [x + 4, y], [x, y + 5], [x - 4, y]], ['#00ffdd', '#ff44ee', '#ffd447', '#7dff2b'][i % 4]); } }]
  ], (t) => { for (let i = 0; i < 7; i++) { const y = ((i * 30 - t * 46) % 200 + 200) % 200 - 14; R(84, y, 72, 2, '#3a3448'); R(84, y, 4, 2, '#ffd447'); R(152, y, 4, 2, '#ffd447'); } glow(120, 168, 56, '#ff6a2a', .6 + .1 * Math.sin(t * 3)); R(96, 78, 48, 32, '#c8882a'); R(96, 78, 48, 2, '#ffe08a'); R(100, 84, 40, 16, '#1a1420'); person(120, 100, 14, '#5e3b24', { head: '#ffd447' }); line(120, 0, 120, 78, '#8a86a0'); glow(120, 90, 34, '#ffd890', .45); });

  def('bedrock_gate', 'The bell of Harrow', [
    [0, () => { sky(['#060810', '#101a2a', '#24303c']); }],
    [.35, () => { rocks(true, '#161f2c', 8, '#33465a'); R(52, 26, 136, 124, '#283444'); R(52, 26, 136, 2, '#5a7086'); R(66, 40, 108, 110, '#1a2430'); const col = '#9ab0b8'; for (let i = 0; i < 150; i++) { const a = i * .115, r = 41 * (1 - i / 158), x = 120 + Math.cos(a) * r, y = 92 + Math.sin(a) * r; R(x, y, 2, 2, col); if (i % 5 === 0) line(x, y, 120 + Math.cos(a) * r * .72, 92 + Math.sin(a) * r * .72, '#5a7086'); } R(119, 40, 2, 110, '#0c141c'); for (let i = 0; i < 6; i++) { R(56, 40 + i * 18, 6, 9, '#3c4e60'); R(178, 40 + i * 18, 6, 9, '#3c4e60'); } }],
    [.9, () => { ridge(154, 4, '#0c1218', 6, '#33465a', .4); poly([[170, 156], [174, 134], [180, 126], [192, 126], [198, 134], [202, 156]], '#d8a03c'); poly([[172, 156], [176, 135], [181, 128], [184, 128], [180, 156]], '#ffe08a'); R(166, 154, 40, 4, '#b07c28'); R(184, 121, 5, 6, '#8a6020'); person(146, 157, 21, '#0a0c12', { head: '#ffd447', arm: 1, lit: '#ffd890' }); }]
  ], (t) => { const o = off(.9); glow(150 + o, 142, 38, '#ffc060', .5 + .04 * Math.sin(t * 8)); const k = (t * .5) % 1; alpha((1 - k) * .5, () => ring(186 + o, 140, 14 + k * 34, '#ffe08a', 1)); motes(24, t, ['#d8c4a0', '#8ad8ff'], { vy: 4 }); fog(156, t, '#5a7086', .14); });

  def('campfire_core', 'The drill lantern', [
    [0, () => { sky(['#06040e', '#120a20', '#241232']); }],
    [.3, () => { rocks(true, '#1c1230', 27, '#4a2e6a'); ridge(120, 12, '#1c1230', 14, '#4a2e6a'); const r = rng(12); for (let i = 0; i < 18; i++) { const x = r() * LW - 16, y = 20 + r() * 86, k = ['#00ffdd', '#a855ff', '#ff44ee'][i % 3], h = 4 + r() * 8; poly([[x, y - h], [x + 3, y], [x, y + 3], [x - 3, y]], k); poly([[x, y - h], [x + 3, y], [x, y + 3]], mix(k, '#ffffff', .4)); } }],
    [.8, () => { R(-PAD, 142, LW, 30, '#1a1020'); ridge(144, 3, '#1a1020', 9, '#5a3a4a', .4); for (const [x, w] of [[34, 22], [62, 18], [160, 18], [186, 24]]) { R(x, 146 - w * .6, w, w * .6, '#6a4630'); R(x, 146 - w * .6, w, 1, '#c88a50'); line(x, 146 - w * .6, x + w, 146, '#4a3020'); } R(112, 138, 16, 12, '#5a5468'); R(115, 130, 10, 9, '#ffe9a0'); R(113, 128, 14, 2, '#8a86a0'); }]
  ], (t) => { const o = off(.8), f = Math.sin(t * 11) * 2 + Math.sin(t * 17); glow(120 + o, 134, 74 + f, '#ff8a2a', .55); glow(120 + o, 134, 34 + f * .5, '#ffe08a', .85); motes(26, t, ['#ffd447', '#ff8a2a'], { vy: -17, y0: 20, y1: 140, sway: 9 }); });

  // ================= ACT III =================
  def('storm_highway', 'The convoy, in the rain', [
    [0, () => { sky(['#04060e', '#0c1424', '#1c2c40', '#3a4c5c']); }],
    [.3, () => { ridge(94, 12, '#101a28', 28, '#28384c'); city(100, 4, 20, '#0c1420', ['#ffd890'], 29, { w: 9, lit: .16 }); }],
    [.6, () => { R(-PAD, 98, LW, 80, '#0c1420'); poly([[112, 98], [128, 98], [240, H + 2], [0, H + 2]], '#182234'); line(112, 98, 0, H, '#5a7086'); line(128, 98, 240, H, '#5a7086'); }]
  ], (t) => { for (let i = 0; i < 5; i++) alpha(.55, () => disc(((i * 63 + t * 11) % 300) - 30, 16 + (i % 2) * 12, 44, '#0a101c', 12)); const f = t % 4.3; if (f < .12 || (f > .2 && f < .26)) { alpha(.35, () => R(-2, 0, W + 4, H, '#c8e0ff')); let x = 70 + Math.floor(t / 4.3) % 3 * 50, y = 0; const r = rng(Math.floor(t)); while (y < 92) { const nx = x + (r() - .5) * 22; line(x, y, nx, y + 13, '#ffffff', 2); x = nx; y += 13; } } for (let i = 0; i < 5; i++) { const p = ((t * .12 + i / 5) % 1), y = 100 + p * p * 58, s = 2 + p * p * 20; for (const d of [-1, 1]) { R(120 + d * s * .5 - s * .12 + 3, y, s * .24, s * .16, '#ff3344'); glow(120 + d * s * .5 + 3, y, 4 + s * .6, '#ff3344', .6); } R(120 - s * .7 + 3, y - s * .7, s * 1.4, s * .7, '#26304a'); } rain(70, t, '#8ab0d0'); });

  def('sky_bridge', 'The broken skyway', [
    [0, () => { sky(['#0c1034', '#4a2a6a', '#d85a5a', '#ffc070']); glow(178, 104, 76, '#ffe0a0', .8); disc(178, 106, 13, '#fff4d0'); }],
    [.3, () => { ridge(132, 14, '#5a2c54', 35, '#c8606a'); poly([[186, 124], [190, 92], [200, 92], [202, 80], [216, 80], [218, 92], [230, 92], [236, 126]], '#2c1638'); R(206, 68, 3, 14, '#2c1638'); }],
    [.7, () => { for (const x of [20, 74, 196, 246]) { R(x, 104, 8, 70, '#1c1230'); R(x, 104, 1, 70, '#8a4a68'); } poly([[-20, 98], [92, 96], [98, 106], [-20, 110]], '#241838'); poly([[258, 98], [170, 95], [162, 105], [258, 110]], '#241838'); line(-16, 98, 92, 96, '#ffb080'); line(170, 95, 256, 98, '#ffb080'); line(92, 97, 104, 111, '#5a4468'); line(94, 99, 101, 118, '#5a4468'); line(168, 98, 157, 112, '#5a4468'); }]
  ], (t) => { const k = (t * .3) % 1, o = off(.7), x = -30 + k * 300, y = x > 88 && x < 170 ? 92 - Math.sin((x - 88) / 82 * 3.14) * 26 : 93; if (x > 60) for (let i = 1; i < 9; i++) alpha(.6 - i * .06, () => R(x - 14 - i * 5, y - 5, 5, 3, i < 3 ? '#fff4c0' : '#00ffdd')); car(x + o, y, 1.7, '#8a3ae0', '#fffbe0'); fog(150, t, '#ffb890', .2, 12); motes(20, t, '#ffe0a0', { vy: -5 }); });

  def('core_base', 'The Core Excavation Base', [
    [0, () => { sky(['#08041a', '#24104a', '#5a1a5a', '#c83a5a']); stars(50, 17, 60); }],
    [.3, () => { ridge(124, 9, '#2c123c', 41, '#7a2a5a'); }],
    [.6, () => { poly([[60, 150], [74, 74], [166, 74], [180, 150]], '#1c1030'); poly([[74, 74], [166, 74], [162, 70], [78, 70]], '#5a3a7a'); R(104, 40, 32, 34, '#241640'); poly([[100, 42], [120, 22], [140, 42]], '#3a2460'); for (let i = 0; i < 4; i++) R(80, 86 + i * 15, 80, 2, '#ff44ee'); R(108, 112, 24, 38, '#0a0614'); for (const x of [24, 200]) { R(x, 96, 18, 60, '#1c1030'); R(x - 3, 90, 24, 7, '#3a2460'); } }],
    [1, () => { ridge(154, 5, '#0a0614', 43, '#4a2040', .5); for (let i = 0; i < 8; i++) poly([[i * 34 - 8, 160], [i * 34, 144], [i * 34 + 3, 144], [i * 34 + 10, 160]], '#1a1026'); }]
  ], (t) => { beam(120, 3, 9, 0, 40, '#ff44ee', .5 + .2 * Math.sin(t * 6)); glow(120, 40, 34, '#ff44ee', .55); for (const [x, s] of [[33, 1], [209, -1]]) { const a = -1.3 + s * .3 + Math.sin(t * .6 + s) * .5; alpha(.16, () => poly([[x, 90], [x + Math.cos(a - .1) * 170, 90 + Math.sin(a - .1) * 170], [x + Math.cos(a + .1) * 170, 90 + Math.sin(a + .1) * 170]], '#ffffff')); } for (let i = 0; i < 5; i++) { const k = (t * 1.2 + i * .2) % 1; line(-6 + k * 110, 146 - k * 48, 4 + k * 110, 142 - k * 48, '#ffd447'); if (k > .85) glow(104, 98, 16, '#ffb040', .9); } motes(30, t, ['#ff8a4a', '#ff44ee'], { vy: -15 }); });

  def('neural_core', 'Lantern Keep, rebuilt', [
    [0, () => { sky(['#04040f', '#0c0c34', '#241a5c']); stars(70, 77, H, ['#38e8ff', '#ffd447']); }],
    [.35, () => { const maze = rng(9); for (let y = 0; y < 13; y++) for (let x = -1; x < 19; x++) { const X = x * 14, Y = y * 14; if (maze() > .45) R(X, Y, 14, 1, '#2a4ab0'); if (maze() > .5) R(X, Y, 1, 14, '#2a4ab0'); } }],
    [.7, () => { poly([[84, 150], [84, 84], [92, 84], [92, 72], [102, 72], [102, 58], [138, 58], [138, 72], [148, 72], [148, 84], [156, 84], [156, 150]], '#161044'); for (const x of [84, 92, 102, 112, 122, 132, 142, 150]) R(x, x < 100 || x > 140 ? 80 : 54, 5, 5, '#161044'); R(112, 118, 16, 32, '#ffcf6a'); R(114, 120, 12, 30, '#fff4c0'); for (const [x, y] of [[96, 96], [142, 96], [108, 72], [130, 72], [119, 90]]) R(x, y, 4, 6, '#ffd890'); R(-PAD, 150, LW, 22, '#0c0a2c'); }]
  ], (t) => { const o = off(.7); glow(120 + o, 134, 40, '#ffcf6a', .6 + .05 * Math.sin(t * 7)); for (let i = 0; i < 8; i++) { const x = 40 + i * 23 + (i > 3 ? 8 : 0); alpha(.55 + .35 * Math.sin(t * 2.2 + i * 1.3), () => { person(x + o, 154, 14, ['#38e8ff', '#ff44ee', '#44ff66', '#ffd447'][i % 4]); R(x - 4 + o, 135, 9, 1, '#ffffff'); }); } for (let i = 0; i < 6; i++) { const x = 20 + i * 40, y = 34 + Math.sin(t + i * 1.4) * 5 + (i % 2) * 14; R(x, y, 5, 6, '#ffb040'); glow(x + 2, y + 3, 13, '#ffb040', .8); } staticBars(t, .35); });

  def('fleet_battle', 'The Eclipse Armada', [
    [0, () => { sky(['#04030e', '#140a30', '#3a1048']); stars(150, 87); glow(60, 50, 80, '#ff44ee', .3); }],
    [.3, () => { for (const [x, y, s] of [[50, 48, .8], [176, 36, 1], [116, 74, .6], [216, 78, .7]]) { poly([[x - 40 * s, y], [x - 24 * s, y - 9 * s], [x + 26 * s, y - 8 * s], [x + 42 * s, y + 1], [x + 20 * s, y + 9 * s], [x - 28 * s, y + 8 * s]], '#1c1030'); line(x - 24 * s, y - 9 * s, x + 26 * s, y - 8 * s, '#b04a9a'); R(x - 8 * s, y - 17 * s, 16 * s, 9 * s, '#1c1030'); for (let i = 0; i < 6; i++) R(x - 22 * s + i * 8 * s, y, 2, 1, '#ff8ad8'); } }],
    [.8, () => { glow(120, 320, 188, '#58c8ff', .7); disc(120, 320, 168, '#1a5490'); }]
  ], (t) => { const r = rng(6); for (let i = 0; i < 9; i++) { const x = r() * W, y = 24 + r() * 96, k = (t * .9 + r() * 5) % 1; if (i % 3 === 0) alpha(1 - k, () => disc(x, y, 2 + k * 10, k < .3 ? '#ffffff' : '#ff8a3a')); else line(x, y, x + (i % 2 ? 26 : -26), y + 12, i % 2 ? '#00ffdd' : '#ff3355'); } for (let i = 0; i < 3; i++) jet(96 + i * 26 + Math.sin(t + i) * 3, 128 + Math.abs(i - 1) * 7, i === 1 ? 1.5 : 1, i === 1 ? '#f2f6ff' : '#8aa0c8', '#00ffdd'); });

  def('core_chamber', 'The Memory Core', [
    [0, () => { sky(['#04040c', '#100a28', '#2a1248']); for (let i = 0; i < 12; i++) ring(120, 72, 30 + i * 13, mix('#5a2a8a', '#100a28', i / 12), 1); }],
    [.4, () => { rocks(true, '#0e0820', 37, '#3a2060'); for (const x of [-8, 26, 200, 234]) { R(x, 0, 14, 146, '#1a1036'); R(x, 0, 1, 146, '#5a3a90'); } }],
    [.9, () => { poly([[60, H], [84, 142], [156, 142], [180, H]], '#1a1036'); line(84, 142, 156, 142, '#a86aff'); person(120, 146, 23, '#05030c', { head: '#ffd447', lit: '#ff8ad8' }); }]
  ], (t) => { const y = 72 + Math.sin(t * 1.1) * 4, a = t * .6; glow(120, y, 76, '#ff44ee', .4 + .1 * Math.sin(t * 2.4)); glow(120, y, 40, '#fff0c8', .7); const s = 21, p = [0, 1, 2, 3].map(i => [120 + Math.cos(a + i * 1.5708) * s, Math.sin(a + i * 1.5708) * s * .36]); for (let i = 0; i < 4; i++) { const q = p[(i + 1) % 4], f = Math.cos(a + i * 1.5708 + .785 - 1.5708); if (f > 0) poly([[p[i][0], y - 17 + p[i][1]], [q[0], y - 17 + q[1]], [q[0], y + 15 + q[1]], [p[i][0], y + 15 + p[i][1]]], mix('#5a1a7a', '#ff8ae8', f)); } poly(p.map(q => [q[0], y - 17 + q[1]]), '#ffe0fa'); for (let i = 0; i < 8; i++) { const k = a * .7 + i * TAU / 8, x = 120 + Math.cos(k) * 62, yy = y + Math.sin(k) * 19; alpha(Math.sin(k) > 0 ? 1 : .45, () => { R(x - 6, yy - 5, 13, 10, '#e8e0d0'); R(x - 5, yy - 4, 11, 7, ['#ffb070', '#58b8e8', '#8a6ad0', '#6ac08a'][i % 4]); person(x - 1, yy + 3, 5, '#1a1420'); person(x + 3, yy + 3, 5, '#1a1420'); }); } });

  def('collapse_tunnel', 'Go, go, go', [
    [0, () => { R(-PAD, 0, LW, H, '#12060a'); tunnel(120, 74, ['#5a2018', '#481814', '#361010', '#26090c'], 9); glow(120, 74, 34, '#fff0c0', .95); }],
    [.6, () => { poly([[114, 82], [126, 82], [236, H + 2], [4, H + 2]], '#241418'); line(114, 82, 4, H, '#ff8a4a'); line(126, 82, 236, H, '#ff8a4a'); }],
    [1, () => { rocks(true, '#0c0406', 47); }]
  ], (t) => { const s = Math.sin(t * 40) * .8; for (let i = 0; i < 13; i++) { const p = ((t * .8 + i / 13) % 1) ** 2, a = i * 2.4; poly([[120 + Math.cos(a) * p * 140 + s, 74 + Math.sin(a) * p * 84 - 3 - p * 9], [120 + Math.cos(a) * p * 140 + 4 + p * 11, 74 + Math.sin(a) * p * 84], [120 + Math.cos(a) * p * 140, 74 + Math.sin(a) * p * 84 + 3 + p * 10], [120 + Math.cos(a) * p * 140 - 3 - p * 9, 74 + Math.sin(a) * p * 84]], i % 2 ? '#7a4438' : '#4a2620'); } for (let i = 0; i < 6; i++) { const p = ((t * 1.1 + i / 6) % 1) ** 2; R(119, 82 + p * 90, 1 + p * 4, 2 + p * 12, '#ffe6b0'); } glow(120, 176, 80, '#ff5a1a', .55 + .2 * Math.sin(t * 13)); motes(46, t, ['#ff8a4a', '#a8806a'], { vy: 46, sway: 2 }); });

  def('surface_breakout', 'Daylight', [
    [0, () => { sky(['#58a8e0', '#a8dcf0', '#fff0c8', '#ffd08a']); glow(168, 66, 90, '#ffffff', .9); disc(168, 66, 15, '#fffbe8'); const r = rng(6); for (let i = 0; i < 9; i++) disc(r() * LW - 16, 18 + r() * 48, 14 + r() * 20, '#ffffff', 4 + r() * 3); }],
    [.35, () => { ridge(118, 12, '#7ab0a0', 51, '#d8f0c0'); ridge(130, 8, '#4a8a78', 53, '#a8d8a0'); }],
    [.8, () => { poly([[-20, H], [-20, 100], [44, 116], [74, 138], [84, H]], '#4a3034'); line(-16, 100, 44, 116, '#ffcf9a'); line(44, 116, 74, 138, '#ffcf9a'); poly([[258, H], [258, 118], [214, 130], [190, 148], [184, H]], '#4a3034'); R(-PAD, 158, LW, 14, '#6a4a44'); }]
  ], (t) => { const k = Math.min(1, t * .5), x = 40 + k * 84, y = 142 - Math.sin(k * 2.2) * 54; for (let i = 0; i < 9; i++) alpha(.5, () => disc(x - 20 - i * 7, y + 4 + i * 6, 4 + i * 1.6, '#e8d0b8')); c.save(); c.translate(x, y); c.rotate(-.3 + k * .3); car(0, 0, 2.7, '#8a3ae0', '#fffbe0'); c.restore(); for (let i = 0; i < 12; i++) { const q = (t * .6 + i / 12) % 1; R(x - 16 - i * 4, y + 10 + q * 44, 2, 2, '#5a3a34'); } for (let i = 0; i < 5; i++) { const bx = (i * 53 + t * 14) % 270 - 10, b = Math.sin(t * 9 + i) > 0 ? 1 : -1; line(bx - 3, 34 + i * 7 - b, bx, 34 + i * 7, '#3a5a68'); line(bx, 34 + i * 7, bx + 3, 34 + i * 7 - b, '#3a5a68'); } });

  def('eclipse_climax', 'Astral Eclipse', [
    [0, () => { sky(['#0c0210', '#34083a', '#8a1a5a', '#ff7a4a']); stars(120, 99, 120); }],
    [.4, () => { const r = rng(8); for (let i = 0; i < 26; i++) { const x = r() * LW - 16, y = r() * 150, s = 2 + r() * 8; if (Math.hypot(x - 120, y - 70) > 60) poly([[x - s, y], [x, y - s * .7], [x + s, y - 1], [x + s * .3, y + s * .7]], r() > .5 ? '#2c0c30' : '#4a1440'); } }],
    [.9, () => { glow(120, 330, 200, '#58c8ff', .7); disc(120, 330, 180, '#7fe0ff'); disc(120, 332, 180, '#16407a'); }]
  ], (t) => { eye(120, 66, 38, t, 1.15); for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + t * .15; alpha(.2, () => line(120 + Math.cos(a) * 46, 66 + Math.sin(a) * 46, 120 + Math.cos(a) * 200, 66 + Math.sin(a) * 200, '#ffd447', 2)); } jet(66 + Math.sin(t) * 5, 132 + Math.sin(t * 1.6) * 3, 1.4, '#f2f6ff', '#00ffdd'); staticBars(t, .7); });

  def('static_breaks', 'The static breaks', [
    [0, () => { sky(['#0a1a4a', '#3a6ab0', '#a8dcf0', '#fff4d8']); stars(70, 97, 60); }],
    [.6, () => { glow(120, 316, 186, '#a8ecff', .95); disc(120, 316, 166, '#ccf4ff'); disc(120, 318, 166, '#2a7ab8'); const r = rng(21); for (let i = 0; i < 40; i++) { const x = r() * 250; disc(x, 156 + Math.abs(x - 120) * .12 + r() * 18, 4 + r() * 13, r() > .5 ? '#3a9a70' : '#ffffff', 1 + r() * 2.4); } }]
  ], (t) => { glow(120, 62, 84, '#ffffff', Math.max(.35, 1 - t * .12)); const r = rng(5); for (let i = 0; i < 80; i++) { const a = r() * TAU, v = 10 + r() * 34, d = 12 + (t * v) % 150; alpha(Math.max(0, 1 - d / 160), () => { const x = 120 + Math.cos(a) * d, y = 62 + Math.sin(a) * d * .7 + d * .22; R(x, y, 2, 2, ['#ffd890', '#ff8ad8', '#8ad8ff', '#ffffff'][i % 4]); }); } });

  def('dawn_tomorrow', 'The first new morning', [
    [0, () => { sky(['#1a3470', '#6a5a9a', '#f08a7a', '#ffd08a', '#fff0c0']); stars(40, 3, 40); }],
    [.3, () => { ridge(122, 10, '#8a5a80', 57, '#ffb890'); city(128, 3, 18, '#5a3c68', ['#ffe0a0'], 58, { lit: .22, w: 11 }); }],
    [.8, () => { ridge(134, 6, '#2a3a44', 59, '#c8b070', .4); [[64, 38, 0], [90, 40, 0], [118, 33, 1], [146, 38, 0], [172, 36, 0]].forEach(([x, h, arm]) => person(x, 138, h, '#141a26', { lit: '#ffd890', arm })); }]
  ], (t) => { const y = 116 - Math.min(26, t * 3); alpha(1, () => { glow(120, y, 78, '#fff0b8', .75); }); c.save(); c.beginPath(); c.rect(-2, 0, W + 4, 112); c.clip(); disc(120, y, 21, '#fffbe0'); c.restore(); for (let i = 0; i < 6; i++) alpha(.5, () => disc(((i * 57 + t * 4) % 300) - 30, 24 + (i % 3) * 16, 28, '#ffd8c0', 3)); for (let i = 0; i < 6; i++) { const bx = (i * 44 + t * 11) % 270 - 10, b = Math.sin(t * 8 + i) > 0 ? 1 : -1; line(bx - 2, 58 + i * 4 - b, bx, 58 + i * 4, '#3a3050'); line(bx, 58 + i * 4, bx + 2, 58 + i * 4 - b, '#3a3050'); } motes(20, t, '#fff0c0', { vy: -4 }); });

  def('diner', 'Mel’s, open again', [
    [0, () => { sky(['#6ab8e0', '#c8ecf4', '#fff0d0']); city(116, 20, 60, '#9ab8c8', ['#ffffff'], 61, { lit: .3 }); }],
    [.4, () => { R(-PAD, 0, LW, 16, '#c83a4a'); R(-PAD, 16, LW, 3, '#fff4e0'); for (const x of [-18, 58, 134, 210]) { R(x, 18, 6, 98, '#e8e0d0'); R(x, 18, 1, 98, '#ffffff'); } R(-PAD, 112, LW, 60, '#48c0b0'); R(-PAD, 112, LW, 3, '#fff4e0'); for (let i = 0; i < 24; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) R(i * 12 - 16, 148 + j * 6, 12, 6, '#1a2030'); else R(i * 12 - 16, 148 + j * 6, 12, 6, '#fff4e0'); }],
    [.8, () => { R(34, 122, 172, 7, '#fff4e0'); R(34, 128, 172, 2, '#b8b0a8'); R(114, 130, 12, 32, '#8a94ac'); for (const [x, k] of [[52, '#e8504a'], [90, '#48a868'], [154, '#ffd447'], [186, '#8a5ad0']]) { R(x, 113, 6, 9, k); R(x + 3, 107, 1, 7, '#ffffff'); } disc(121, 119, 15, '#c8863c', 3); disc(121, 118, 13, '#ffcf5a', 2); for (let i = 0; i < 6; i++) R(111 + i * 4, 117 + (i % 2), 2, 1, '#d83a2a'); }]
  ], (t) => { const o = off(.4), on = Math.sin(t * 23) > -.93; if (on) { ['111101101101111', '111101111100100', '111100110100111', '101111111111101'].forEach((g3, n) => { for (let i = 0; i < 15; i++) if (g3[i] === '1') R(80 + n * 10 + (i % 3) * 2.5 + o, 30 + ((i / 3) | 0) * 3, 2, 3, '#ff3a8a'); }); glow(98 + o, 38, 30, '#ff3a8a', .35); } for (let i = 0; i < 5; i++) { const k = (t * .4 + i / 5) % 1; alpha((1 - k) * .55, () => R(112 + i * 4 + Math.sin(t * 2 + i) * 2, 113 - k * 17, 1, 3, '#ffffff')); } const x = 270 - (t * 22) % 320; car(x, 111, 1.5, '#ff7a3a', '#ffffff', -1); });

  def('open_channel', 'The attic, windows open', [
    [0, () => { sky(['#0a1038', '#1c2a6a', '#5a4a9a', '#f0987a']); stars(190, 63, 110); alpha(.35, () => { for (let i = 0; i < 40; i++) disc(i * 7 - 16, 80 - i * 1.4 + Math.sin(i) * 4, 14, '#6a7ad8', 6); }); }],
    [.3, () => { city(152, 8, 38, '#1a1840', ['#ffd890', '#ffe9b0', '#8ad8ff'], 64, { lit: .6 }); }],
    [.9, () => { poly([[-20, H], [-20, 134], [80, 112], [180, 134], [258, 150], [258, H]], '#120f26'); line(-16, 134, 80, 112, '#6a5a9a'); line(80, 112, 180, 134, '#6a5a9a'); R(150, 52, 2, 80, '#8a94ac'); for (let i = 0; i < 5; i++) R(151 - 13 + i * 2, 58 + i * 9, 26 - i * 4, 1, '#8a94ac'); R(98, 102, 22, 14, '#2c3346'); R(98, 102, 22, 1, '#8a9ac0'); for (const [x, y] of [[36, 126], [50, 122], [64, 119], [80, 115], [130, 124]]) person(x, y, 17, '#0a0814', { lit: '#f0b890' }); }]
  ], (t) => { const o = off(.9); twinkle(60, t, 17, 100); const k = (t * .5) % 1; for (let i = 0; i < 3; i++) { const q = (k + i / 3) % 1; alpha((1 - q) * .8, () => ring(151 + o, 52, 5 + q * 110, '#ffd890', 1, 5 + q * 110, 3.3, 6.1)); } R(116 + o, 104, 2, 2, t % 1.2 < .6 ? '#44ff66' : '#1a4a2a'); glow(151 + o, 52, 9, '#ffd890', .8); });

  // ---------------- RENDER ----------------
  let now = 0; const off = (d) => Math.round(Math.sin(now * .25) * d * 7 * 2) / 2;
  function paint(id) {
    let e = cache.get(id); if (e) { cache.delete(id); cache.set(id, e); return e; }
    e = SC[id].layers.map(([d, fn]) => { const cv = document.createElement('canvas'); cv.width = LW; cv.height = H; const keep = c; c = cv.getContext('2d'); c.translate(PAD, 0); fn(); c = keep; return [d, cv]; });
    if (cache.size >= 6) cache.delete(cache.keys().next().value); cache.set(id, e); return e;
  }
  // Paints scene `id` at time t over the w x h area of g
  function draw(g, w, h, id, t, a = 1) {
    if (!SC[id]) id = 'orbit_static'; const L = paint(id); g.save(); g.scale(w / W, h / H); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.imageSmoothingEnabled = false; g.globalAlpha = a; now = t; c = g;
    for (const [d, cv] of L) g.drawImage(cv, off(d) - PAD, 0); SC[id].live(t); g.restore(); c = null;
  }
  return { draw, has: (id) => !!SC[id], list: () => Object.keys(SC), name: (id) => (SC[id] ? SC[id].name : ''), setSprites: (fn) => { sprite = fn; }, W, H };
})();
