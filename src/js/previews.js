window.NV_PREVIEWS = (() => {
  const active = [], LAB = window.NV_POWERLAB, CFG = window.NV_CONFIG; LAB.setSprites((k) => window.NV_SPRITES.getSprite(k));
  let defs = null;
  const defOf = (id) => { if (!defs) { defs = new Map(); for (const [list, category] of [[CFG.POWERUPS], [CFG.LABYRINTH.powerups, 'LABYRINTH'], [CFG.SUBTERRA.powerups, 'SUBTERRA'], [CFG.DRIFT.powerups, 'DRIFT'], [CFG.CROSSING.powerups, 'CROSSING']]) for (const p of list) defs.set(p.id, category ? { ...p, category } : p); } return defs.get(id); };
  // A draft card shows a live battle when the pick is a power-up, and an emblem for relics and synergies
  function card(canvas, c) { const P = c.kind !== 'relic' && c.kind !== 'synergy' && defOf(c.id); canvas.width = P ? 208 : 52; canvas.height = P ? 130 : 52; canvas.className = 'mini-demo' + (P ? ' live' : ''); if (P) active.push({ canvas, demo: LAB.create(canvas, P) }); else register(canvas, c.kind, c.id, c.color, c.icon); }
  let t = 0, accum = 0;

  function clearAll() {
    for (let i = 0; i < active.length; i++) {
      // Explicitly release GPU backing store in WebKit to prevent any canvas memory crash!
      active[i].canvas.width = 0;
      active[i].canvas.height = 0;
    }
    active.length = 0;
  }

  function register(canvas, kind, id, color = '#38e8ff', icon = '✦') {
    const g = canvas.getContext('2d');
    const entry = { canvas, g, kind, id, color, icon, w: canvas.width, h: canvas.height };
    active.push(entry);
    drawOne(entry, t);
  }

  function drawShip(g, x, y, col = '#38e8ff') {
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y + 5); g.lineTo(x, y + 2); g.lineTo(x - 6, y + 5); g.closePath(); g.fill();
    g.fillStyle = col; g.fillRect(x - 1.5, y - 2, 3, 4);
  }
  function drawFoe(g, x, y, col = '#ff3b5c', ring = '') {
    g.fillStyle = col; g.fillRect(x - 5, y - 4, 10, 7);
    g.fillStyle = '#fff'; g.fillRect(x - 3, y - 2, 2, 2); g.fillRect(x + 1, y - 2, 2, 2);
    if (ring) { g.strokeStyle = ring; g.lineWidth = 1.4; g.strokeRect(x - 6.5, y - 5.5, 13, 10); }
  }

  function drawOne(e, time) {
    const { g, kind, id, color, icon, w, h } = e;
    if (w <= 0 || h <= 0) return;
    const cx = w * 0.5, cy = h * 0.5, p = (time * 1.15) % 1, p2 = (time * 1.8) % 1;
    g.fillStyle = '#040814'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(56,232,255,0.08)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.moveTo(cx, 0); g.lineTo(cx, h); g.stroke();

    if (kind === 'weapon' || id === 'chain_gun' || id === 'necro_orb') {
      drawShip(g, cx, h - 10, color);
      if (id === 'pulse') {
        for (let k = 0; k < 3; k++) { const yy = h - 14 - ((p * 1.4 + k * 0.33) % 1) * (h - 14); g.fillStyle = '#38e8ff'; g.fillRect(cx - 7, yy, 3, 8); g.fillRect(cx + 4, yy, 3, 8); }
      } else if (id === 'shotgun') {
        for (let k = -2; k <= 2; k++) { const a = k * 0.24, d = p2 * (h - 16); g.fillStyle = '#ff9922'; g.fillRect(cx + Math.sin(a) * d - 2, h - 14 - Math.cos(a) * d - 2, 4, 4); }
      } else if (id === 'railgun') {
        drawFoe(g, cx, 14); drawFoe(g, cx, 28);
        g.fillStyle = '#ff44ee'; g.fillRect(cx - 3.5, 4, 7, h - 18); g.fillStyle = '#fff'; g.fillRect(cx - 1.5, 4, 3, h - 18);
      } else if (id === 'missiles') {
        drawFoe(g, w - 13, 14);
        const mx = cx + p * p * (w - 13 - cx) - Math.sin(p * Math.PI) * 16, my = h - 14 - p * (h - 28);
        g.fillStyle = '#44ff66'; g.fillRect(mx - 2.5, my - 2.5, 5, 5);
      } else if (id === 'tesla') {
        drawFoe(g, 13, 16); drawFoe(g, cx, 14); drawFoe(g, w - 13, 20);
        g.strokeStyle = '#ffe44d'; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(cx, h - 14); g.lineTo(cx, 14); g.lineTo(13, 16); g.moveTo(cx, 14); g.lineTo(w - 13, 20); g.stroke();
      } else if (id === 'chain_gun') {
        drawFoe(g, 14, 20, '#ff3b5c', '#ff9944'); drawFoe(g, w - 14, 18, '#ff3b5c', '#ff9944'); drawFoe(g, cx, 12, '#ff3b5c', '#ff9944');
        g.strokeStyle = '#ff9944'; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(14, 20); g.lineTo(cx, 12); g.lineTo(w - 14, 18); g.stroke();
      } else if (id === 'necro_orb') {
        drawFoe(g, cx, 14);
        const gx = cx + Math.sin(time * 5) * 14, gy = cy - p * 12;
        g.fillStyle = '#7dffaa'; g.beginPath(); g.arc(gx, gy, 4.5, 0, 6.283); g.fill();
        g.fillStyle = '#fff'; g.fillRect(gx - 2, gy - 1, 1.5, 1.5); g.fillRect(gx + 0.5, gy - 1, 1.5, 1.5);
      } else if (id === 'sawblade' || id === 'orbital_saws') {
        const a = time * 5;
        const sx = id === 'orbital_saws' ? cx + Math.cos(a) * 18 : cx + Math.sin(p * 6.283) * 10;
        const sy = id === 'orbital_saws' ? h - 16 + Math.sin(a) * 10 : h - 14 - Math.sin(p * Math.PI) * (h - 24);
        g.strokeStyle = color; g.lineWidth = 2.4; g.beginPath(); g.arc(sx, sy, 7, time * 12, time * 12 + 4.8); g.stroke();
      } else if (id === 'cryo' || id === 'acid') {
        drawFoe(g, cx, 15, '#ff3b5c', color);
        g.fillStyle = color; g.fillRect(cx - 2, h - 16 - p2 * (h - 30), 4, 9);
      } else if (id === 'napalm' || id === 'cluster') {
        g.fillStyle = 'rgba(255,85,0,0.35)'; g.beginPath(); g.arc(cx, 18, 12, 0, 6.283); g.fill();
        g.fillStyle = color; g.beginPath(); g.arc(cx, h - 15 - p2 * (h - 33), 4, 0, 6.283); g.fill();
      } else if (id === 'vortex') {
        g.strokeStyle = '#a855ff'; g.lineWidth = 2.2; g.beginPath(); g.arc(cx, 22, 12, time * 6, time * 6 + 5); g.stroke();
        drawFoe(g, cx - 16 * (1 - p), 18); drawFoe(g, cx + 16 * (1 - p), 24);
      } else if (id === 'prism_beam') {
        drawFoe(g, cx, 24);
        g.strokeStyle = '#00ffdd'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(cx, h - 14); g.lineTo(cx, 24); g.stroke();
        ['#ff44ee', '#ffe44d', '#38e8ff'].forEach((c, idx) => { g.strokeStyle = c; g.beginPath(); g.moveTo(cx, 24); g.lineTo(cx + (idx - 1) * 20, 6); g.stroke(); });
      } else if (id === 'solar_whip') {
        const sw = Math.sin(time * 7) * 20;
        g.strokeStyle = '#ffaa22'; g.lineWidth = 3.2;
        g.beginPath(); g.moveTo(cx, h - 14); g.quadraticCurveTo(cx + sw, cy, cx - sw * 0.8, 10); g.stroke();
        g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; g.stroke();
      } else if (id === 'quant_mines') {
        const mr = 6 + p * 14;
        g.fillStyle = '#a855ff'; g.beginPath(); g.arc(cx, cy - 4, 5, 0, 6.283); g.fill();
        g.strokeStyle = `rgba(168,85,255,${1 - p})`; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy - 4, mr, 0, 6.283); g.stroke();
      } else if (id === 'grav_flail') {
        const a = time * 5.2, fx = cx + Math.cos(a) * 18, fy = cy - 2 + Math.sin(a) * 14;
        g.strokeStyle = 'rgba(56,232,255,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, h - 12); g.lineTo(fx, fy); g.stroke();
        g.fillStyle = '#38e8ff'; g.beginPath(); g.arc(fx, fy, 6, 0, 6.283); g.fill();
      } else if (id === 'cryo_mortar') {
        if (p < 0.5) { g.fillStyle = '#88f4ff'; g.beginPath(); g.arc(cx, h - 14 - (p * 2) * (h - 32), 4.5, 0, 6.283); g.fill(); }
        else { const ep = (p - 0.5) * 2; for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; g.fillStyle = '#88f4ff'; g.fillRect(cx + Math.cos(a) * ep * 20 - 1.5, 18 + Math.sin(a) * ep * 16 - 1.5, 3, 5); } }
      } else if (id === 'meteor') {
        const mx = 10 + p * (w - 20), my = 6 + p * (h - 22);
        g.fillStyle = '#ffbb44'; g.beginPath(); g.arc(mx, my, 6, 0, 6.283); g.fill();
      } else {
        // Chakram / Flak / Wingmen / Boomerang generic dynamic visual
        const ang = p * 6.283;
        g.strokeStyle = color; g.lineWidth = 2.2;
        g.beginPath(); g.arc(cx + Math.cos(ang) * 14, cy - 4 + Math.sin(ang) * 12, 6, 0, 6.283); g.stroke();
      }
    } else if (kind === 'synergy') {
      g.strokeStyle = '#ffe44d'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, 8 + p * 18, 0, 6.283); g.stroke();
      for (let k = 0; k < 6; k++) {
        const a = time * 4 + (k / 6) * 6.283;
        g.strokeStyle = k % 2 === 0 ? color : '#ffffff'; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 22, cy + Math.sin(a) * 22); g.stroke();
      }
      g.fillStyle = '#fff'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⚡', cx, cy + 1);
    } else {
      // Dynamic visual for ALL 84 Powerup Perks, 52 Relics & 24 Skill Tree Nodes!
      const rad = 11 + Math.sin(time * 5) * 3;
      g.strokeStyle = color; g.lineWidth = 2.2;
      g.beginPath(); g.arc(cx, cy, rad, 0, 6.283); g.stroke();
      g.strokeStyle = color; g.globalAlpha = 0.35; g.lineWidth = 1.4;
      g.beginPath(); g.arc(cx, cy, rad + p * 12, 0, 6.283); g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.font = 'bold 16px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(icon || '✦', cx, cy + 1);
    }
    g.textBaseline = 'alphabetic';
  }

  function tick(dt, menuVisible) {
    if (!menuVisible || active.length === 0) return;
    t += dt; accum += dt;
    if (accum < 0.033) return;
    const d = accum; accum = 0;
    for (const e of active) { if (e.demo) e.demo.step(d); else drawOne(e, t); }
  }

  return { clearAll, register, card, tick };
})();
