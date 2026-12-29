window.NV_SKILLWEB = (() => {
  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;

  let canvas = null, ctx = null;
  let camX = 0, camY = 0, zoom = 0.72;
  let dragging = false, dragStartX = 0, dragStartY = 0, camStartX = 0, camStartY = 0, moved = false;
  let selectedId = 'core';
  let animT = 0, renderAccum = 0, needsDraw = true;
  let onChangeCb = null;

  function getNodes() { return (CFG.SKILL_TREE && CFG.SKILL_TREE.nodes) || []; }
  function getEdges() { return (CFG.SKILL_TREE && CFG.SKILL_TREE.edges) || []; }

  function isNodeUnlocked(node, d) {
    if (node.id === 'core') return true;
    if (!node.req || node.req.length === 0) return true;
    // Web OR-logic: unlockable if ANY connected parent/cross-link has rank > 0!
    for (const r of node.req) {
      if (r === 'core' || (d.skillNodes[r] || 0) > 0) return true;
    }
    return false;
  }

  function getNodeCost(node, rk) {
    return node.cost === 0 ? 0 : Math.round(node.cost * (1 + rk * 0.55));
  }

  function screenToWorld(sx, sy) {
    const rect = canvas.getBoundingClientRect();
    const px = (sx - rect.left) * (canvas.width / rect.width);
    const py = (sy - rect.top) * (canvas.height / rect.height);
    return {
      x: (px - canvas.width * 0.5) / zoom + camX,
      y: (py - canvas.height * 0.5) / zoom + camY
    };
  }

  function updateInspector() {
    const d = STORE.get();
    const node = getNodes().find(n => n.id === selectedId) || getNodes()[0];
    if (!node) return;
    const rk = node.id === 'core' ? 1 : (d.skillNodes[node.id] || 0);
    const maxed = rk >= node.max;
    const reqOk = isNodeUnlocked(node, d);
    const cost = getNodeCost(node, rk);
    const canBuy = !maxed && reqOk && d.credits >= cost;

    const nm = document.getElementById('web-node-name');
    const ds = document.getElementById('web-node-desc');
    const bt = document.getElementById('btn-web-buy');
    if (!nm || !ds || !bt) return;

    nm.textContent = `${node.keystone ? '★ ' : ''}${node.name} (LV.${rk}/${node.max})`;
    nm.style.color = node.keystone ? '#ffd447' : node.color;
    ds.textContent = node.desc + (reqOk ? '' : ' [Requires adjacent connected node]');

    if (maxed) { bt.textContent = '✓ MAXED'; bt.disabled = true; bt.className = 'item-btn btn-equipped'; }
    else if (!reqOk) { bt.textContent = '🔒 LOCKED'; bt.disabled = true; bt.className = 'item-btn btn-locked'; }
    else {
      bt.textContent = `UNLOCK • ${cost.toLocaleString()} ✦`;
      bt.disabled = !canBuy;
      bt.className = 'item-btn' + (canBuy ? '' : ' btn-locked');
      bt.onclick = () => {
        if (d.credits < cost) return;
        d.credits -= cost;
        d.skillNodes[node.id] = rk + 1;
        STORE.save();
        AUDIO.playSfx(node.keystone ? 'synergy' : 'buy', 1.0);
        needsDraw = true; updateInspector();
        if (onChangeCb) onChangeCb();
      };
    }
  }

  function render(dt) {
    if (!canvas || !ctx) return;
    const screenEl = document.getElementById('screen-tree');
    if (!screenEl || !screenEl.classList.contains('active')) return;
    animT += dt; renderAccum += dt; if (!needsDraw && renderAccum < 0.033) return; renderAccum = 0; needsDraw = false;

    const w = canvas.width, h = canvas.height;
    const d = STORE.get();
    const nodes = getNodes(), edges = getEdges();
    const map = {};
    for (let i = 0; i < nodes.length; i++) map[nodes[i].id] = nodes[i];

    ctx.fillStyle = '#040714';
    ctx.fillRect(0, 0, w, h);

    // Subtle polar constellation rings
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    ctx.strokeStyle = 'rgba(56, 232, 255, 0.06)';
    ctx.lineWidth = 1.5;
    for (const r of [90, 165, 240, 310, 385, 465, 550]) {
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283185); ctx.stroke();
    }

    // Branch labels at outer rim
    ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
    const bDegs = { warfare: -90, rover: -30, fortune: 30, eclipse: 90, arcane: 150, bastion: 210 };
    for (const br of (CFG.SKILL_TREE.branches || [])) {
      const a = (bDegs[br.id] || 0) * Math.PI / 180;
      ctx.fillStyle = br.color; ctx.globalAlpha = 0.78;
      ctx.fillText(br.name, Math.cos(a) * 610, Math.sin(a) * 610);
    }
    ctx.globalAlpha = 1;

    // Draw Web Edges
    for (let i = 0; i < edges.length; i++) {
      const a = map[edges[i][0]], b = map[edges[i][1]];
      if (!a || !b) continue;
      const aOwned = a.id === 'core' || (d.skillNodes[a.id] || 0) > 0;
      const bOwned = b.id === 'core' || (d.skillNodes[b.id] || 0) > 0;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      if (aOwned && bOwned) {
        ctx.strokeStyle = b.color; ctx.lineWidth = 3.2; ctx.globalAlpha = 0.92;
      } else if (aOwned || bOwned) {
        ctx.strokeStyle = b.color; ctx.lineWidth = 2.0; ctx.globalAlpha = 0.42;
      } else {
        ctx.strokeStyle = '#25345c'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.55;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Draw 61 Nodes
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const rk = nd.id === 'core' ? 1 : (d.skillNodes[nd.id] || 0);
      const reqOk = isNodeUnlocked(nd, d);
      const cost = getNodeCost(nd, rk);
      const canBuy = rk < nd.max && reqOk && d.credits >= cost;
      const rad = nd.id === 'core' ? 24 : (nd.keystone ? 20 : 14);

      if (canBuy) {
        ctx.strokeStyle = nd.color; ctx.lineWidth = 2;
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(animT * 5 + i);
        ctx.beginPath(); ctx.arc(nd.x, nd.y, rad + 6, 0, 6.283185); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (nd.id === selectedId) {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(nd.x, nd.y, rad + 5, 0, 6.283185); ctx.stroke();
      }

      ctx.fillStyle = rk > 0 ? nd.color : (reqOk ? '#132042' : '#090e1f');
      ctx.strokeStyle = rk > 0 ? '#ffffff' : (reqOk ? nd.color : '#2c3c66');
      ctx.lineWidth = nd.keystone ? 3 : 2;
      ctx.beginPath(); ctx.arc(nd.x, nd.y, rad, 0, 6.283185); ctx.fill(); ctx.stroke();

      ctx.fillStyle = rk > 0 ? '#050814' : (reqOk ? '#ffffff' : '#586b99');
      ctx.font = `bold ${nd.keystone ? 13 : 10}px monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(nd.id === 'core' ? '✦' : (nd.keystone ? '★' : `${rk}/${nd.max}`), nd.x, nd.y + 1);
    }
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  function init(canvasEl, onChange) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    onChangeCb = onChange;

    canvas.addEventListener('mousedown', e => {
      dragging = true; moved = false;
      dragStartX = e.clientX; dragStartY = e.clientY;
      camStartX = camX; camStartY = camY;
    });
    window.addEventListener('mousemove', e => {
      if (!dragging) return;
      const dx = e.clientX - dragStartX, dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      camX = Math.max(-680, Math.min(680, camStartX - dx / zoom));
      camY = Math.max(-680, Math.min(680, camStartY - dy / zoom));
    });
    window.addEventListener('mouseup', e => {
      if (!dragging) return;
      dragging = false;
      if (!moved) {
        const pt = screenToWorld(e.clientX, e.clientY);
        const nodes = getNodes();
        for (let i = 0; i < nodes.length; i++) {
          const nd = nodes[i], hitR = nd.keystone ? 26 : 20;
          if ((pt.x - nd.x) ** 2 + (pt.y - nd.y) ** 2 <= hitR * hitR) {
            selectedId = nd.id;
            AUDIO.playSfx('coin', 0.45);
            needsDraw = true; updateInspector();
            break;
          }
        }
      }
    });
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const before = screenToWorld(e.clientX, e.clientY); zoom = Math.max(0.38, Math.min(1.45, zoom * (e.deltaY > 0 ? 0.9 : 1.12))); const after = screenToWorld(e.clientX, e.clientY); camX += (before.x - after.x); camY += (before.y - after.y); needsDraw = true;
    }, { passive: false });

    const bIn = document.getElementById('btn-web-zin');
    const bOut = document.getElementById('btn-web-zout');
    const bCtr = document.getElementById('btn-web-center');
    if (bIn) bIn.onclick = () => { zoom = Math.min(1.45, zoom * 1.18); };
    if (bOut) bOut.onclick = () => { zoom = Math.max(0.38, zoom * 0.84); };
    if (bCtr) bCtr.onclick = () => { camX = 0; camY = 0; zoom = 0.72; };
  }

  function open() {
    needsDraw = true; updateInspector();
  }

  return { init, open, render, updateInspector };
})();
