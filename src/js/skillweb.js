window.NV_SKILLWEB = (() => {
  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;

  let canvas = null, ctx = null;
  let activeTree = 'orbital'; // 'orbital' | 'rover' | 'labyrinth'
  let camX = 0, camY = 0, zoom = 0.72;
  let dragging = false, dragStartX = 0, dragStartY = 0, camStartX = 0, camStartY = 0, moved = false;
  let selectedId = 'core_orb';
  let animT = 0, onChangeCb = null;

  function getTreeObj() {
    const st = CFG.SKILL_TREE || {};
    return st[activeTree] || st.orbital || { coreId: 'core_orb', branches: [], nodes: [], edges: [] };
  }
  function getNodes() { return getTreeObj().nodes || []; }
  function getEdges() { return getTreeObj().edges || []; }

  function setTree(treeKey) {
    activeTree = treeKey;
    const t = getTreeObj();
    selectedId = t.coreId || (t.nodes[0] ? t.nodes[0].id : 'core_orb');
    camX = 0; camY = 0; zoom = 0.72;
    document.querySelectorAll('#skillweb-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.stree === activeTree));
    updateInspector();
  }

  function isNodeUnlocked(node, d) {
    if (node.id.startsWith('core_')) return true;
    if (!node.req || node.req.length === 0) return true;
    for (const r of node.req) if (r.startsWith('core_') || (d.skillNodes[r] || 0) > 0) return true;
    return false;
  }
  function getNodeCost(node, rk) { return node.cost === 0 ? 0 : Math.round(node.cost * (1 + rk * 0.55)); }

  function screenToWorld(sx, sy) {
    const rect = canvas.getBoundingClientRect();
    const cxp = (sx - rect.left) * (canvas.width / rect.width);
    const cyp = (sy - rect.top) * (canvas.height / rect.height);
    const k = zoom * px(); return { x: (cxp - canvas.width * 0.5) / k + camX, y: (cyp - canvas.height * 0.5) / k + camY };
  }

  function updateInspector() {
    const d = STORE.get(), nodes = getNodes();
    const node = nodes.find(n => n.id === selectedId) || nodes[0];
    if (!node) return;
    const isCore = node.id.startsWith('core_');
    const rk = isCore ? 1 : (d.skillNodes[node.id] || 0);
    const maxed = rk >= node.max, reqOk = isNodeUnlocked(node, d);
    const cost = getNodeCost(node, rk), canBuy = !maxed && reqOk && d.credits >= cost;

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
      bt.disabled = !canBuy; bt.className = 'item-btn' + (canBuy ? '' : ' btn-locked');
      bt.onclick = () => {
        if (d.credits < cost) return;
        d.credits -= cost; d.skillNodes[node.id] = rk + 1; STORE.save();
        AUDIO.playSfx(node.keystone ? 'synergy' : 'buy', 1.0);
        updateInspector(); if (onChangeCb) onChangeCb();
      };
    }
  }

  function render(dt) {
    if (!canvas || !ctx) return;
    const screenEl = document.getElementById('screen-tree');
    if (!screenEl || !screenEl.classList.contains('active')) return;
    animT += dt;

    fit(); const w = canvas.width, h = canvas.height, d = STORE.get();
    const tree = getTreeObj(), nodes = tree.nodes || [], edges = tree.edges || [];
    const map = {}; for (let i = 0; i < nodes.length; i++) map[nodes[i].id] = nodes[i];

    ctx.fillStyle = { rover: '#070f0c', labyrinth: '#06071a', subterra: '#0f0a06', drift: '#0d0418', crossing: '#06120e' }[activeTree] || '#040714';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.5, h * 0.5); ctx.scale(zoom * px(), zoom * px()); ctx.translate(-camX, -camY);

    ctx.strokeStyle = 'rgba(56,232,255,0.07)'; ctx.lineWidth = 1.5;
    for (const r of [92, 172, 250, 330, 412, 500]) { ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283185); ctx.stroke(); }

    ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center';
    for (const br of (tree.branches || [])) {
      const a = (br.deg || 0) * Math.PI / 180;
      ctx.fillStyle = br.color; ctx.globalAlpha = 0.85;
      ctx.fillText(br.name, Math.cos(a) * 565, Math.sin(a) * 565);
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < edges.length; i++) {
      const a = map[edges[i][0]], b = map[edges[i][1]]; if (!a || !b) continue;
      const aO = a.id.startsWith('core_') || (d.skillNodes[a.id] || 0) > 0;
      const bO = b.id.startsWith('core_') || (d.skillNodes[b.id] || 0) > 0;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = (aO && bO) ? b.color : ((aO || bO) ? b.color : '#25345c');
      ctx.lineWidth = (aO && bO) ? 3.2 : 1.8;
      ctx.globalAlpha = (aO && bO) ? 0.92 : ((aO || bO) ? 0.42 : 0.55);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i], isCore = nd.id.startsWith('core_');
      const rk = isCore ? 1 : (d.skillNodes[nd.id] || 0);
      const reqOk = isNodeUnlocked(nd, d), canBuy = rk < nd.max && reqOk && d.credits >= getNodeCost(nd, rk);
      const rad = isCore ? 24 : (nd.keystone ? 20 : 14);

      if (canBuy) {
        ctx.strokeStyle = nd.color; ctx.lineWidth = 2; ctx.globalAlpha = 0.35 + 0.35 * Math.sin(animT * 5 + i);
        ctx.beginPath(); ctx.arc(nd.x, nd.y, rad + 6, 0, 6.283185); ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (nd.id === selectedId) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(nd.x, nd.y, rad + 5, 0, 6.283185); ctx.stroke(); }

      ctx.fillStyle = rk > 0 ? nd.color : (reqOk ? '#132042' : '#090e1f');
      ctx.strokeStyle = rk > 0 ? '#fff' : (reqOk ? nd.color : '#2c3c66');
      ctx.lineWidth = nd.keystone ? 3 : 2;
      ctx.beginPath(); ctx.arc(nd.x, nd.y, rad, 0, 6.283185); ctx.fill(); ctx.stroke();

      ctx.fillStyle = rk > 0 ? '#050814' : (reqOk ? '#fff' : '#586b99');
      ctx.font = `bold ${nd.keystone ? 13 : 10}px monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(isCore ? '✦' : (nd.keystone ? '★' : `${rk}/${nd.max}`), nd.x, nd.y + 1);
    }
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }

  function init(canvasEl, onChange) {
    canvas = canvasEl; ctx = canvas.getContext('2d'); onChangeCb = onChange;
    canvas.style.touchAction = 'none'; const fingers = new Map(); let pinch = 0;
    canvas.addEventListener('pointerdown', e => { fingers.set(e.pointerId, e); if (fingers.size > 1) { dragging = false; pinch = 0; return; } dragging = true; moved = false; dragStartX = e.clientX; dragStartY = e.clientY; camStartX = camX; camStartY = camY; });
    window.addEventListener('pointermove', e => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) zoom = Math.max(0.40, Math.min(1.45, zoom * d / pinch)); pinch = d; return; }
      if (!dragging) return;
      const dx = e.clientX - dragStartX, dy = e.clientY - dragStartY;
      if (Math.hypot(dx, dy) > 4) moved = true;
      camX = Math.max(-640, Math.min(640, camStartX - dx / zoom));
      camY = Math.max(-640, Math.min(640, camStartY - dy / zoom));
    });
    window.addEventListener('pointercancel', e => { fingers.delete(e.pointerId); dragging = false; });
    window.addEventListener('pointerup', e => {
      fingers.delete(e.pointerId);
      if (!dragging) return; dragging = false;
      if (!moved) {
        const pt = screenToWorld(e.clientX, e.clientY);
        for (const nd of getNodes()) {
          const r = nd.keystone ? 26 : 20;
          if ((pt.x - nd.x) ** 2 + (pt.y - nd.y) ** 2 <= r * r) { selectedId = nd.id; AUDIO.playSfx('coin', 0.45); updateInspector(); break; }
        }
      }
    });
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.40, Math.min(1.45, zoom * (e.deltaY > 0 ? 0.9 : 1.12))); }, { passive: false });

    document.querySelectorAll('#skillweb-tabs .tab-btn').forEach(b => {
      b.onclick = () => { AUDIO.playSfx('coin', 0.55); setTree(b.dataset.stree); };
    });
    const bIn = document.getElementById('btn-web-zin'), bOut = document.getElementById('btn-web-zout'), bCtr = document.getElementById('btn-web-center');
    if (bIn) bIn.onclick = () => { zoom = Math.min(1.45, zoom * 1.18); };
    if (bOut) bOut.onclick = () => { zoom = Math.max(0.40, zoom * 0.84); };
    if (bCtr) bCtr.onclick = () => { camX = 0; camY = 0; zoom = 0.72; };
  }

  // Match the canvas to its box so the web is never stretched
  const px = () => canvas.width / Math.max(1, canvas.clientWidth);
  function fit() { const w = canvas.clientWidth, h = canvas.clientHeight, k = Math.min(2, window.devicePixelRatio || 1); if (w > 40 && h > 40 && (Math.abs(canvas.width - w * k) > 2 || Math.abs(canvas.height - h * k) > 2)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); } }

  function open(preferredTree = null) {
    if (preferredTree) setTree(preferredTree);
    else updateInspector();
  }

  return { init, open, setTree, render, updateInspector };
})();
