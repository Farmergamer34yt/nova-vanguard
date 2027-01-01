// =====================================================================
// GAMEPAD SUPPORT (HTML5 Gamepad API, standard mapping)
// In play, buttons become the same canonical keys the keyboard uses.
// In menus, the D-pad / stick moves a focus ring between visible controls.
// =====================================================================
window.NV_GAMEPAD = (() => {
  'use strict';
  let hooks = null, held = new Set(), prev = [], focusEl = null, repeatT = 0, lastDir = '', prevCtx = '';

  // Button index -> canonical key, per game mode. 0=A 1=B 2=X 3=Y 4=LB 5=RB 6=LT 7=RT
  const BASE = { 0: ' ', 1: 'shift', 2: ' ', 3: 'e', 4: 'shift', 5: 'b', 6: 'r', 7: ' ' };
  const MAPS = {
    ORBITAL:   { ...BASE, 1: 'b', 4: 'b' },
    ROVER:     { ...BASE, 0: 'k' },
    LABYRINTH: { ...BASE, 0: 'shift', 2: 'e', 7: 'e' },
    SUBTERRA:  BASE,
    DRIFT:     { ...BASE, 2: 'b', 7: 'shift' },
    CROSSING:  BASE
  };

  function init(h) { hooks = h; }
  function setHeld(next) {
    for (const k of held) if (!next.has(k)) hooks.release(k);
    for (const k of next) if (!held.has(k)) hooks.press(k);
    held = next;
  }

  function controls() {
    const dbg = document.getElementById('debug-overlay');
    const root = dbg && dbg.classList.contains('visible') ? dbg : document.querySelector('#menu-overlay .screen.active');
    if (!root) return [];
    return [...root.querySelectorAll('button:not([disabled]), input[type=checkbox], input[type=range], select')].filter(e => e.offsetParent !== null);
  }
  function setFocus(el) {
    if (focusEl) focusEl.classList.remove('pad-focus');
    focusEl = el; if (el) { el.classList.add('pad-focus'); el.scrollIntoView({ block: 'nearest' }); }
  }
  function move(dir) {
    const list = controls(); if (!list.length) return;
    if (!focusEl || !list.includes(focusEl)) { setFocus(list.find(e => e.classList.contains('btn-launch') || e.classList.contains('draft-card')) || list[0]); return; }
    if (focusEl.type === 'range' && (dir === 'l' || dir === 'r')) { focusEl.value = Number(focusEl.value) + (dir === 'r' ? 5 : -5); focusEl.dispatchEvent(new Event('input')); return; }
    if (focusEl.tagName === 'SELECT' && (dir === 'l' || dir === 'r')) { const n = focusEl.options.length; focusEl.selectedIndex = (focusEl.selectedIndex + (dir === 'r' ? 1 : n - 1)) % n; focusEl.dispatchEvent(new Event('change')); return; }
    const a = focusEl.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = 1e9;
    for (const e of list) {
      if (e === focusEl) continue; const b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
      const along = dir === 'l' ? -dx : dir === 'r' ? dx : dir === 'u' ? -dy : dy, across = Math.abs(dir === 'l' || dir === 'r' ? dy : dx);
      if (along > 4) { const s = along + across * 2.2; if (s < bs) { bs = s; best = e; } }
    }
    if (best) setFocus(best);
  }

  function poll(dt) {
    if (!hooks || !navigator.getGamepads) return;
    const s = window.NV_STORAGE.get().settings, gp = s.gamepadOn === false ? null : [...navigator.getGamepads()].find(p => p && p.connected);
    if (!gp) { if (held.size) setHeld(new Set()); if (focusEl) setFocus(null); prev = []; return; }
    const down = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4)), hit = (i) => down(i) && !prev[i];
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, D = 0.42;
    const l = ax < -D || down(14), r = ax > D || down(15), u = ay < -D || down(12), d = ay > D || down(13), ctx = hooks.context();
    if (ctx !== prevCtx) { setHeld(new Set()); if (ctx !== 'MENU') setFocus(null); prevCtx = ctx; prev = gp.buttons.map((_, i) => down(i)); return; }

    if (ctx === 'CUTSCENE') { if (hit(0)) { hooks.press(' '); hooks.release(' '); } if (hit(1) || hit(9)) { hooks.press('escape'); hooks.release('escape'); } }
    else if (ctx === 'MENU') {
      const dir = l ? 'l' : r ? 'r' : u ? 'u' : d ? 'd' : '';
      if (dir && (dir !== lastDir || (repeatT -= dt) <= 0)) { move(dir); repeatT = dir !== lastDir ? 0.38 : 0.12; } lastDir = dir;
      if (hit(0)) { if (focusEl && controls().includes(focusEl)) focusEl.click(); else move('d'); }
      if (hit(1)) { const back = controls().find(e => e.classList.contains('btn-back')); if (back) back.click(); }
    } else {
      const next = new Set(), map = MAPS[ctx] || BASE;
      for (const i in map) if (down(i)) next.add(map[i]);
      if (l) next.add('a'); if (r) next.add('d'); if (d) next.add('s');
      if (u && ctx !== 'DRIFT') next.add(ctx === 'ROVER' ? 'i' : 'w'); // the stick aims the rover; A jumps
      setHeld(next);
      if (ctx === 'ROVER') { const x = gp.axes[2] || 0, y = gp.axes[3] || 0; hooks.stickAim(Math.hypot(x, y) > 0.45 ? Math.atan2(y, x) : null); }
      if (hit(9)) { hooks.press('p'); hooks.release('p'); }
      if (hit(8) && hooks.isPaused()) { hooks.press('escape'); hooks.release('escape'); }
    }
    prev = gp.buttons.map((_, i) => down(i));
  }
  return { init, poll };
})();
