// =====================================================================
// NV_TOUCH — thumbs instead of keys, for Android and phone browsers.
// Buttons and the floating stick press the same canonical keys the keyboard
// and gamepad use, so every mode works without knowing touch exists.
// Phone in portrait: game on top, controls underneath. Wide screen: controls each side.
// =====================================================================
window.NV_TOUCH = (() => {
  'use strict';
  const STORE = window.NV_STORAGE, host = window.__NATIVE_HOST__, body = document.body;
  const on = host === 'android' || /[?&]touch\b/.test(location.search) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
  const S = () => STORE.get().settings;

  // key, label, colour, size. The first button of each mode is the big one under the thumb.
  const LINK = ['r', 'LINK', '#ffd447'], MODES = {
    ORBITAL:   { stick: 'drag', fire: ' ', tip: 'Drag anywhere to fly', btn: [['e', 'SKILL', '#38e8ff'], ['b', 'NOVA', '#ff5a7a'], LINK] },
    ROVER:     { stick: 'move', fire: 'aim', tip: 'Left thumb drives. Tap the game to aim', btn: [['k', 'JUMP', '#00ffdd'], ['shift', 'DASH', '#ff9a3a'], ['e', 'STRIKE', '#38e8ff'], ['b', 'MORTAR', '#ff5a7a'], LINK] },
    LABYRINTH: { stick: 'four', tip: 'Slide your left thumb to turn', btn: [['e', 'CHOMP', '#ffe038'], ['shift', 'DASH', '#00ffdd'], LINK] },
    SUBTERRA:  { stick: 'four', tip: 'Slide your left thumb to dig', btn: [[' ', 'WAVE', '#66f0ff'], ['shift', 'DASH', '#ff7a1a'], ['e', 'SONAR', '#00ffdd'], LINK] },
    DRIFT:     { stick: 'steer', tip: 'Left thumb steers. Hold DRIFT in corners', btn: [[' ', 'DRIFT', '#ff44ee'], ['shift', 'NITRO', '#00ffdd'], ['e', 'EMP', '#38e8ff'], ['b', 'ROCKET', '#ff9a3a'], LINK] },
    CROSSING:  { stick: 'four', tip: 'Flick to hop. Hold to keep going', btn: [[' ', 'CALL', '#44ff66'], ['shift', 'DASH', '#00ffdd'], ['e', 'FLARE', '#ffb347'], LINK] }
  };
  let hooks = null, pad, zone, knob, base, pausePanel, tip, held = new Set(), mode = '', layout = '', stick = null, drag = null, aim = null, btns = [], tipT = 0, busy = false;

  const buzz = (ms) => { if (on && S().touchVibe !== false && navigator.vibrate) { try { navigator.vibrate(ms); } catch (_) {} } };
  function press(k) { if (!held.has(k)) { held.add(k); hooks.press(k); } }
  function release(k) { if (held.delete(k)) hooks.release(k); }
  function clear() { for (const k of [...held]) release(k); stick = drag = aim = null; if (base) base.classList.remove('on'); for (const b of btns) { b.el.classList.remove('down'); b.id = null; } if (hooks) hooks.stickAim(null); }

  function el(tag, cls, html = '') { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; }
  function build() {
    const wrap = document.getElementById('stage-wrap'), bezel = document.getElementById('bezel');
    pad = el('div', 'tc-pad'); zone = el('div', 'tc-zone'); base = el('div', 'tc-base'); knob = el('i', ''); base.append(knob); tip = el('div', 'tc-tip');
    zone.append(tip); pad.append(zone); wrap.append(pad, base);
    const pause = el('button', 'tc-pause', '<i></i><i></i>'); pause.setAttribute('aria-label', 'Pause'); pause.addEventListener('click', () => { tapKey('p'); buzz(12); }); pad.append(pause);
    pausePanel = el('div', 'tc-paused', '<b>PAUSED</b><button class="btn-launch" data-a="p">▶ RESUME</button><button class="btn-nav" data-a="escape">QUIT TO HOME</button>');
    pausePanel.addEventListener('click', (e) => { const a = e.target.dataset.a; if (a) tapKey(a); }); bezel.append(pausePanel);

    // Movement: any touch that is not on a button, on the control area or the game itself
    const down = (e) => {
      if (!mode || hooks.isPaused() || e.target.closest('button')) return; e.preventDefault(); const M = MODES[mode], onGame = bezel.contains(e.target);
      if (M.fire === 'aim' && onGame) { aim = { id: e.pointerId }; aimAt(e); return; }
      if (M.stick === 'drag') { if (!drag) drag = { id: e.pointerId, x: e.clientX }; return; }
      if (!stick) { stick = { id: e.pointerId, x: e.clientX, y: e.clientY, key: '' }; base.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; knob.style.transform = ''; base.classList.add('on'); }
    };
    zone.addEventListener('pointerdown', down); bezel.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', (e) => {
      if (drag && e.pointerId === drag.id) { const r = bezel.getBoundingClientRect(); hooks.drag((e.clientX - drag.x) * 540 / r.width * 1.35); drag.x = e.clientX; }
      else if (aim && e.pointerId === aim.id) aimAt(e); else if (stick && e.pointerId === stick.id) steer(e.clientX, e.clientY);
    });
    const up = (e) => {
      if (drag && e.pointerId === drag.id) drag = null; if (aim && e.pointerId === aim.id) aim = null;
      if (stick && e.pointerId === stick.id) { stick = null; base.classList.remove('on'); for (const k of ['a', 'd', 'w', 's']) release(k); }
      for (const b of btns) if (b.id === e.pointerId) { b.id = null; b.el.classList.remove('down'); release(b.key); }
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('blur', clear); window.addEventListener('resize', () => apply()); document.addEventListener('visibilitychange', () => { if (document.hidden) window.dispatchEvent(new Event('blur')); }); // leaving the app pauses the run
    document.addEventListener('contextmenu', (e) => { if (!/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) e.preventDefault(); });
    // A tap skips the act title card, which has no button of its own
    window.addEventListener('pointerdown', () => { if (window.NV_FX.isBusy()) tapKey(' '); }, true);
    // Browsers only allow sound after a touch
    window.addEventListener('pointerdown', () => window.NV_AUDIO.ensureWebAudio(), true);
  }
  const tapKey = (k) => { hooks.press(k); hooks.release(k); };
  function aimAt(e) { const r = document.getElementById('game').getBoundingClientRect(); aim.x = (e.clientX - r.left) * 540 / r.width; aim.y = (e.clientY - r.top) * 720 / r.height; }

  function steer(x, y) {
    const M = MODES[mode], R = 46; let dx = x - stick.x, dy = y - stick.y; const d = Math.hypot(dx, dy);
    if (d > R) { stick.x += dx * (1 - R / d); stick.y += dy * (1 - R / d); dx = x - stick.x; dy = y - stick.y; base.style.transform = `translate(${stick.x}px,${stick.y}px)`; } // the stick follows, so turning back is instant
    knob.style.transform = `translate(${dx}px,${dy}px)`; const want = new Set();
    if (M.stick === 'four') { // one direction at a time; the current one gets a small advantage so diagonals don't flicker
      if (d > 13) { const h = stick.key === 'a' || stick.key === 'd' ? 1.25 : 0.8; stick.key = Math.abs(dx) * h > Math.abs(dy) ? (dx > 0 ? 'd' : 'a') : (dy > 0 ? 's' : 'w'); } if (stick.key) want.add(stick.key);
    } else { const t = M.stick === 'steer' ? 9 : 12; if (dx < -t) want.add('a'); else if (dx > t) want.add('d'); if (dy > 31) want.add('s'); }
    for (const k of ['a', 'd', 'w', 's']) if (want.has(k)) press(k); else release(k);
  }

  function setMode(m) {
    clear(); mode = m; for (const b of btns) b.el.remove(); btns = []; pad.dataset.mode = m; if (!m) return;
    const list = [...MODES[m].btn]; if (MODES[m].fire && S().touchFire === false) list.splice(1, 0, [' ', 'FIRE', '#ffffff']);
    list.forEach(([key, label, color], i) => {
      const e = el('button', `tc-btn n${key === 'r' ? 'L' : i}`, `<span>${label}</span><em></em>`); e.style.setProperty('--c', color); const b = { el: e, key, id: null, cd: e.lastChild, last: '' };
      e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (b.id !== null || hooks.isPaused()) return; b.id = ev.pointerId; e.classList.add('down'); buzz(10); press(key); });
      pad.append(e); btns.push(b);
    });
    const seen = S().touchTips || (S().touchTips = []); tip.textContent = MODES[m].tip; if (seen.filter(x => x === m).length < 2) { seen.push(m); STORE.save(); tipT = 5; }
  }

  // Runs every frame. Decides the layout, then keeps the held keys in step with the thumbs.
  function poll(dt) {
    if (!on || !hooks) return; const card = window.NV_FX.isBusy(); if (card !== busy) { busy = card; body.classList.toggle('touch-card', card); }
    const ctx = hooks.context(), run = !!MODES[ctx] && !card, paused = run && hooks.isPaused(), want = run ? 'play' : 'menu';
    if (layout !== want) { layout = want; body.classList.toggle('touch-play', run); } if ((run ? ctx : '') !== mode) setMode(run ? ctx : '');
    pausePanel.classList.toggle('on', paused); if (paused && held.size) clear(); if (!run) return;
    if (tipT > 0 && !paused) tipT -= dt; tip.classList.toggle('on', tipT > 0);
    const auto = S().touchFire !== false && !paused, M = MODES[mode], cds = hooks.cooldowns() || {};
    if (M.fire === ' ') { if (auto) press(' '); }
    else if (M.fire === 'aim') { const a = aim ? hooks.aimPoint(aim.x, aim.y) : (auto ? hooks.autoAim() : null); hooks.stickAim(a); }
    for (const b of btns) { const v = b.key === 'r' ? null : cds[b.key], t = v === undefined || v === null ? '' : typeof v === 'string' ? v : (v > 0.05 ? v.toFixed(v < 10 ? 1 : 0) : ''); if (t !== b.last) { b.last = t; b.cd.textContent = t; b.el.classList.toggle('wait', typeof v === 'number' ? v > 0.05 : v === '0'); } }
    const L = btns.find(b => b.key === 'r'); if (L) L.el.classList.toggle('wait', !window.NV_DIRECTOR.linkReady());
  }

  // Android's back gesture. Returns false when the app should close.
  function back() {
    if (!hooks) return false; const ctx = hooks.context(); if (window.NV_FX.isBusy()) { tapKey(' '); return true; }
    if (ctx === 'CUTSCENE') { tapKey('escape'); return true; } if (MODES[ctx]) { tapKey('p'); return true; }
    const dbg = document.getElementById('debug-overlay'); if (dbg && dbg.classList.contains('visible')) { window.NV_UI.toggleDebug(false); return true; }
    const scr = document.querySelector('#menu-overlay .screen.active'); if (!scr || scr.id === 'screen-home' || scr.id === 'screen-boot') return false;
    const b = scr.querySelector('.btn-back[data-back], .btn-back[id$=back], .modal-header .btn-back'); if (b) b.click(); return true;
  }

  // Key names mean nothing on a phone: "[E] SONAR" becomes "SONAR", and lines that only list keys disappear
  const memo = new Map();
  function label(s) {
    if (typeof s !== 'string') return s; let v = memo.get(s); if (v !== undefined) return v;
    v = /^(WASD|A\/D|P: RESUME)/.test(s) ? '' : s.replace(/\s?\[(E|B|R|SHIFT|SPACE)\]:?\s?/g, (m) => (m[0] === ' ' && m.endsWith(' ') ? ' ' : '')); if (memo.size > 600) memo.clear(); memo.set(s, v); return v;
  }

  function settings() {
    const q = (id) => document.getElementById(id), box = q('touch-settings'); if (!box) return; if (!on) { box.style.display = 'none'; return; }
    const fire = q('chk-tfire'), vib = q('chk-tvibe'), swap = q('chk-tswap'), size = q('rng-tsize'), s = S(), save = () => { STORE.save(); apply(); };
    fire.checked = s.touchFire !== false; vib.checked = s.touchVibe !== false; swap.checked = !!s.touchSwap; size.value = s.touchSize || 100; q('lbl-tsize').textContent = size.value + '%';
    fire.onchange = () => { s.touchFire = fire.checked; save(); }; vib.onchange = () => { s.touchVibe = vib.checked; buzz(20); save(); }; swap.onchange = () => { s.touchSwap = swap.checked; save(); }; size.oninput = () => { s.touchSize = Number(size.value); q('lbl-tsize').textContent = size.value + '%'; save(); };
  }
  function apply() { if (!on) return; body.classList.toggle('touch-swap', !!S().touchSwap); body.style.setProperty('--tc', (S().touchSize || 100) / 100 * (Math.min(innerWidth, innerHeight) > 680 ? 1.4 : 1)); if (mode) setMode(mode); }

  function init(h, ctx) {
    if (!on) return; hooks = h; body.classList.add('touch'); if (host) body.classList.add('host-' + host); build(); apply(); settings(); for (const e of document.querySelectorAll('[data-touch]')) e.innerHTML = e.dataset.touch;
    const ft = ctx.fillText.bind(ctx); ctx.fillText = (s, x, y, w) => { const v = label(s); if (v !== '') w === undefined ? ft(v, x, y) : ft(v, x, y, w); };
  }
  return { init, poll, back, buzz, settings, label, on, held: () => [...held], probe: () => hooks.shipX() };
})();
