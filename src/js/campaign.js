window.NV_CAMPAIGN = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const CS    = window.NV_CUTSCENES;
  const SPR   = window.NV_SPRITES;
  const FX    = window.NV_FX;
  const DIR   = window.NV_DIRECTOR;
  const STAGE = window.NV_STAGE, SCENES = window.NV_SCENES;

  let curTab = 'map'; // 'map' | 'story' | 'missions' | 'effort' | 'squad' | 'villains'
  let selId = null, mapNodes = [], mapT = 0, mapH = 0, lastGrade = null;
  let unlockAllBeta = false;
  let activeCampaignLevel = null;

  let launchHooks = { orbital: null, rover: null, labyrinth: null, subterra: null, drift: null, showScreen: null, hideOverlay: null, syncCredits: null };

  function getCampaign() {
    return CFG.CAMPAIGN_ECHOES || { title: 'ECHOES OF THE PAST', acts: [], squad: [], villains: [], interludes: [], levels: [] };
  }

  function isCleared(lvId) {
    const d = STORE.get();
    return Array.isArray(d.campaignEchoesDone) && d.campaignEchoesDone.includes(lvId);
  }

  function markCleared(lv, grade) {
    const d = STORE.get();
    if (!d.campGrades) d.campGrades = {};
    if (grade) { // keep the best of every star, rank and time across replays
      const s = DIR.starsFor(grade), o = d.campGrades[lv.id] || {};
      d.campGrades[lv.id] = { tough: !!(o.tough || s.tough), style: !!(o.style || s.style), rankI: Math.max(o.rankI || 0, grade.rankI), time: o.time ? Math.min(o.time, grade.time) : grade.time, hard: !!(o.hard || d.campDiff === 'hardcore') };
    }
    if (!Array.isArray(d.campaignEchoesDone)) d.campaignEchoesDone = [];
    const first = !d.campaignEchoesDone.includes(lv.id);
    if (first) {
      d.campaignEchoesDone.push(lv.id);
      const pay = Math.round((lv.reward || 300) * (hasEffort('route') ? 1.1 : 1) * DIR.diff().pay);
      STORE.addCredits(pay);
      STORE.save();
      return pay;
    }
    STORE.save(); return 0;
  }
  const RANK = ['D', 'C', 'B', 'A', 'S', 'SS'], RANK_COL = ['#7c8fb8', '#38a8ff', '#44ff66', '#ffd447', '#ff7a1a', '#ff44ee'];
  function starCount(id) { const q = (STORE.get().campGrades || {})[id]; return isCleared(id) ? 1 + (q && q.tough ? 1 : 0) + (q && q.style ? 1 : 0) : 0; }
  const totalStars = () => (getCampaign().levels || []).reduce((n, l) => n + starCount(l.id), 0);

  // WAR EFFORT: clearing key beats permanently changes later missions in other modes.
  function hasEffort(id) {
    const e = (getCampaign().warEffort || []).find(x => x.id === id);
    return !!e && isCleared(e.after);
  }

  function isUnlocked(lvIdx) {
    if (unlockAllBeta || lvIdx === 0) return true;
    const lvs = getCampaign().levels;
    return isCleared(lvs[lvIdx - 1].id);
  }

  function getRoleMeta(roleId) {
    return (getCampaign().squad || []).find(s => s.id === roleId) || { name: roleId.toUpperCase(), color: '#38e8ff', icon: '✦' };
  }

  function getNextUnclearedLevel() {
    const lvs = getCampaign().levels || [];
    for (let i = 0; i < lvs.length; i++) if (!isCleared(lvs[i].id)) return lvs[i];
    return lvs[lvs.length - 1] || null;
  }

  function makePortraitSwatch(key, borderCol) {
    const sw = document.createElement('div'); sw.className = 'item-swatch'; sw.style.borderColor = borderCol;
    const cv = document.createElement('canvas'); cv.width = 42; cv.height = 42;
    const g = cv.getContext('2d'), img = SPR.getSprite(key); g.imageSmoothingEnabled = false;
    const nw = img.naturalWidth || img.width || 42, nh = img.naturalHeight || img.height || 42;
    const sc = Math.min(38 / nw, 38 / nh);
    g.drawImage(img, (42 - nw * sc) / 2, (42 - nh * sc) / 2, nw * sc, nh * sc);
    sw.appendChild(cv);
    return sw;
  }

  function playInterlude(inter, onDone) {
    if (!inter) { if (onDone) onDone(); return; }
    if (launchHooks.hideOverlay) launchHooks.hideOverlay();
    AUDIO.playSfx('nexus_chime', 0.75);
    CS.play({
      title: inter.title,
      accent: inter.color || '#ffd447',
      backdrop: inter.backdrop || 'citadel_lounge',
      cast: inter.cast || [],
      bgm: 'bgm_interlude',
      force: true,
      lines: inter.lines || []
    }, () => { if (onDone) onDone(); });
  }

  // ---------------- STORY: every scene and mission as one continuous film ----------------
  const chapterOpen = (c) => { if (unlockAllBeta) return true; const i = getCampaign().levels.findIndex(l => l.id === c.level); return c.before ? isUnlocked(i) : isCleared(c.level); };
  function playChapters(list, i) {
    const c = list[i], stop = () => { AUDIO.playBgm('bgm_menu', 0.8); if (launchHooks.showScreen) launchHooks.showScreen('campaign'); }; if (!c) { stop(); return; }
    if (launchHooks.hideOverlay) launchHooks.hideOverlay(); const lv = c.kind === 'mission' ? getCampaign().levels.find(l => l.id === c.id) : null;
    CS.play({ title: c.title, accent: c.color, backdrop: c.backdrop, cast: c.cast, sprite: lv ? levelSprite(lv) : null, bgm: lv ? 'bgm_cutscene' : 'bgm_interlude', force: true, lines: c.lines, onExit: stop }, () => playChapters(list, i + 1));
  }
  function buildStory(list) {
    const camp = getCampaign(), all = (list.scrollTop = 0, STAGE.chapters(camp)), open = all.filter(chapterOpen); let act = 0; const thumbs = [];
    const w = document.createElement('button'); w.className = 'item-btn btn-claim story-watch'; w.textContent = open.length >= all.length ? '▶ WATCH THE WHOLE STORY' : `▶ WATCH THE STORY SO FAR (${open.length} OF ${all.length} CHAPTERS)`; w.onclick = () => playChapters(open, 0); list.appendChild(w);
    for (const c of all) {
      if (c.act !== act) { act = c.act; const A = camp.acts.find(a => a.id === act), h = document.createElement('div'); h.className = 'story-banner'; h.style.borderColor = A.color; h.innerHTML = `<b style="color:${A.color}">${A.name}</b><br>${A.summary}`; list.appendChild(h); }
      const ok = chapterOpen(c), row = document.createElement('div'); row.className = 'story-row' + (ok ? '' : ' locked'); row.style.setProperty('--c', c.color);
      const cv = document.createElement('canvas'); cv.width = 208; cv.height = 148; row.appendChild(cv); if (ok) thumbs.push([cv, c.backdrop]);
      const body = document.createElement('div'); body.innerHTML = ok ? `<b>${c.title}</b><span>${c.sub}</span>` : `<b>${c.kind === 'mission' ? c.title : '???'}</b><span>${c.kind === 'mission' ? 'Clear this mission to add it to the story.' : 'A scene you have not reached yet.'}</span>`; row.appendChild(body);
      const b = document.createElement('button'); b.className = ok ? 'item-btn btn-claim' : 'item-btn btn-locked'; b.disabled = !ok; b.textContent = ok ? '▶ WATCH' : '🔒'; b.onclick = () => playChapters(open, open.indexOf(c)); row.appendChild(b); list.appendChild(row);
    }
    const next = () => { const x = thumbs.shift(); if (!x || !x[0].isConnected) return; SCENES.draw(x[0].getContext('2d'), 208, 148, x[1], 2.2); setTimeout(next, 0); }; next(); // paint one thumbnail at a time so the list opens instantly
  }

  function renderHub() {
    const camp = getCampaign();
    const lvs = camp.levels || [];
    const doneCnt = lvs.filter(l => isCleared(l.id)).length;
    if (launchHooks.syncCredits) launchHooks.syncCredits();

    const progEl = document.getElementById('camp-progress-txt');
    if (progEl) progEl.textContent = `${doneCnt}/${lvs.length} MISSIONS  •  ★ ${totalStars()}/${lvs.length * 3}`;

    const chk = document.getElementById('chk-camp-unlock-all');
    if (chk) {
      chk.checked = unlockAllBeta;
      chk.onchange = () => { unlockAllBeta = chk.checked; AUDIO.playSfx('coin', 0.5); renderHub(); };
    }

    const contBtn = document.getElementById('btn-camp-continue');
    if (contBtn) {
      const nextLv = getNextUnclearedLevel();
      if (nextLv) {
        const rm = getRoleMeta(nextLv.role);
        contBtn.textContent = doneCnt >= lvs.length
          ? `★ CAMPAIGN COMPLETE! REPLAY FINALE: ${nextLv.title}`
          : `▶ CONTINUE (${rm.icon} ${rm.name}): ${nextLv.title}`;
        contBtn.onclick = () => startCampaignLevel(nextLv, false);
      }
    }

    document.querySelectorAll('#camp-diff button').forEach(b => { const D = DIR.DIFF[b.dataset.diff], on = STORE.get().campDiff === b.dataset.diff; b.classList.toggle('on', on); b.style.setProperty('--c', D.color); b.title = D.desc; b.onclick = () => { STORE.get().campDiff = b.dataset.diff; STORE.save(); AUDIO.playSfx('coin', 0.6); FX.banner(D.name, D.desc, D.color, 2); renderHub(); }; });
    document.getElementById('camp-detail').style.display = curTab === 'map' ? '' : 'none';
    document.querySelectorAll('#camp-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ctab === curTab));
    const list = document.getElementById('camp-list');
    if (!list) return;
    list.innerHTML = '';

    if (curTab === 'map') { buildMap(list); return; }

    if (curTab === 'story') { buildStory(list); return; }

    if (curTab === 'squad') {
      const box = document.createElement('div'); box.className = 'story-banner'; box.textContent = camp.theme || ''; list.appendChild(box);
      for (const s of (camp.squad || [])) {
        const row = document.createElement('div'); row.className = 'loadout-row' + (s.status === 'PLAYABLE' ? ' equipped' : ' ready');
        row.appendChild(makePortraitSwatch('portraits/' + s.id, s.color));
        const body = document.createElement('div'); body.className = 'loadout-body';
        body.innerHTML = `<div class="loadout-title" style="color:${s.color}">${s.name} <span class="loadout-tag">${s.role}</span> <span class="loadout-tag" style="color:${s.status==='PLAYABLE'?'#44ff66':'#ffd447'}">${s.status}</span></div><div class="loadout-meta">${s.bio}</div>`;
        row.appendChild(body); list.appendChild(row);
      }
      return;
    }

    if (curTab === 'effort') {
      const hdr = document.createElement('div'); hdr.className = 'story-banner'; hdr.style.borderColor = '#00ffdd';
      hdr.innerHTML = '<b style="color:#00ffdd">🛰 WAR EFFORT</b><br>Victories on one front change the war on the others. Each effect stays active for the rest of the campaign.';
      list.appendChild(hdr);
      for (const e of (camp.warEffort || [])) {
        const on = isCleared(e.after), src = lvs.find(l => l.id === e.after);
        const row = document.createElement('div'); row.className = 'loadout-row' + (on ? ' equipped' : ''); if (!on) row.style.opacity = '0.55';
        row.innerHTML = `<div class="item-swatch" style="font-size:19px;">${e.icon}</div><div class="loadout-body"><div class="loadout-title" style="color:${on ? '#44ff66' : '#8fa4ce'}">${e.name} <span class="loadout-tag">${on ? 'ACTIVE' : 'LOCKED'}</span></div><div class="loadout-meta">${e.desc}${on ? '' : `<br>Clear ${src ? src.title : e.after} to activate.`}</div></div>`;
        list.appendChild(row);
      }
      return;
    }

    if (curTab === 'villains') {
      for (const v of (camp.villains || [])) {
        const row = document.createElement('div'); row.className = 'loadout-row';
        row.appendChild(makePortraitSwatch(v.sprite, v.color));
        const body = document.createElement('div'); body.className = 'loadout-body';
        body.innerHTML = `<div class="loadout-title" style="color:${v.color}">${v.name} <span class="loadout-tag">${v.title}</span></div><div class="loadout-meta">${v.profile}</div>`;
        row.appendChild(body); list.appendChild(row);
      }
      return;
    }

    let headAct = 0;
    lvs.forEach((lv, globalIdx) => {
      if (lv.act !== headAct) {
        headAct = lv.act; const am = (camp.acts || []).find(a => a.id === headAct);
        if (am) { const hdr = document.createElement('div'); hdr.className = 'story-banner'; hdr.style.borderColor = am.color; hdr.innerHTML = `<b style="color:${am.color}">${am.name} (${am.beats})</b><br>${am.summary}`; list.appendChild(hdr); }
      }
      const done = isCleared(lv.id), unlk = isUnlocked(globalIdx), rm = getRoleMeta(lv.role);
      const row = document.createElement('div');
      row.className = 'loadout-row' + (done ? ' equipped' : (unlk ? ' ready' : ''));
      if (!unlk) row.style.opacity = '0.50';

      const x2Tag = lv.x2Fighter ? ' • X2 JET' : '';
      const modeBadge = { ORBITAL: `🚀 ORBITAL${x2Tag}`, ROVER: '🛞 ROVER', LABYRINTH: '🟡 LABYRINTH', SUBTERRA: '⛏ SUBTERRA', DRIFT: '🏎 DRIFT' }[lv.mode] || lv.mode;

      row.appendChild(makePortraitSwatch('portraits/' + lv.role, rm.color));
      const body = document.createElement('div'); body.className = 'loadout-body';
      body.innerHTML = `<div class="loadout-title" style="color:${rm.color}">${lv.title} ${starHtml(lv.id)} <span class="loadout-tag">${modeBadge}</span></div><div class="loadout-meta"><b>${lv.beatTitle} • Boss #${lv.bossNum}: ${lv.bossName}</b><br>${lv.objective}</div>`;
      const act = document.createElement('div'); act.className = 'loadout-act';
      const btn = document.createElement('button');
      if (!unlk) { btn.className = 'item-btn btn-locked'; btn.textContent = '🔒 LOCKED'; btn.disabled = true; }
      else {
        btn.className = done ? 'item-btn' : 'item-btn btn-claim';
        btn.textContent = done ? '↻ REPLAY' : '▶ PLAY';
        btn.onclick = () => startCampaignLevel(lv, false);
      }
      act.appendChild(btn); row.appendChild(body); row.appendChild(act); list.appendChild(row);
    });
  }

  function starHtml(id) { const n = starCount(id), q = (STORE.get().campGrades || {})[id] || {}; return n ? `<span style="color:${q.hard ? '#ff4466' : '#ffd447'};letter-spacing:1px;">${'★'.repeat(n)}<span style="opacity:.28">${'★'.repeat(3 - n)}</span></span>` : ''; }

  // ---------------- THE WAR MAP ----------------
  function buildMap(list) {
    const lvs = getCampaign().levels, next = getNextUnclearedLevel(); if (!selId || !lvs.find(l => l.id === selId)) selId = next && next.id;
    mapNodes = []; let y = 6, act = 0, row = 0, col = 0;
    lvs.forEach((lv, i) => {
      if (lv.act !== act) { if (act) y += 88; act = lv.act; mapNodes.push({ act, y }); y += 92; row = 0; col = 0; } else if (++col === 4) { col = 0; row++; y += 88; }
      mapNodes.push({ lv, i, x: 74 + (row % 2 ? 3 - col : col) * 118, y });
    });
    mapH = y + 62;
    const cv = document.createElement('canvas'); cv.id = 'camp-map'; cv.width = 1000; cv.height = mapH * 2; cv.style.cssText = 'display:block;width:100%;border-radius:9px;cursor:pointer;'; list.appendChild(cv);
    const at = (e) => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * 500 / r.width, yy = (e.clientY - r.top) * mapH / r.height; return mapNodes.find(n => n.lv && Math.hypot(n.x - x, n.y - yy) < 34); };
    cv.onclick = (e) => { const n = at(e); if (!n) return; if (selId === n.lv.id && isUnlocked(n.i)) startCampaignLevel(n.lv, false); else { selId = n.lv.id; AUDIO.playSfx('coin', 0.5); renderDetail(); } };
    renderDetail(); drawMap();
    const cur = mapNodes.find(n => n.lv && n.lv.id === selId); if (cur) list.scrollTop = Math.max(0, (cur.y / mapH) * cv.getBoundingClientRect().height - list.clientHeight / 2);
  }
  function renderDetail() {
    const box = document.getElementById('camp-detail'), lvs = getCampaign().levels, i = lvs.findIndex(l => l.id === selId), lv = lvs[i]; if (!lv) { box.innerHTML = ''; return; }
    const rm = getRoleMeta(lv.role), open = isUnlocked(i), q = (STORE.get().campGrades || {})[lv.id], cn = Object.values(CFG.CONDITIONS).flat().find(c => c.id === lv.condition); box.innerHTML = ''; box.style.setProperty('--c', rm.color);
    box.appendChild(makePortraitSwatch(open ? levelSprite(lv) : 'portraits/' + lv.role, rm.color));
    const body = document.createElement('div'); body.className = 'loadout-body';
    body.innerHTML = `<div class="loadout-title" style="color:${rm.color}">${lv.title} ${starHtml(lv.id)}</div><div class="loadout-meta"><b>${rm.name}</b> vs <b>${open ? lv.bossName : '???'}</b>${q ? ` • Best <b style="color:${RANK_COL[q.rankI]}">${RANK[q.rankI]}</b> ${fmt(q.time)}` : ''}<br>${lv.objective}</div>${cn ? `<span class="cond-chip" style="--c:${cn.color}">${cn.icon} ${cn.name}</span>` : ''}`;
    const act = document.createElement('div'); act.className = 'loadout-act'; const b = document.createElement('button'); b.className = open ? 'item-btn btn-claim' : 'item-btn btn-locked'; b.textContent = open ? (isCleared(lv.id) ? '↻ REPLAY' : '▶ PLAY') : '🔒 LOCKED'; b.disabled = !open; b.onclick = () => startCampaignLevel(lv, false);
    act.appendChild(b); box.appendChild(body); box.appendChild(act);
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function drawMap() {
    const cv = document.getElementById('camp-map'); if (!cv) return; const g = cv.getContext('2d'), acts = getCampaign().acts, next = getNextUnclearedLevel(); g.setTransform(2, 0, 0, 2, 0, 0);
    const heads = mapNodes.filter(n => n.act);
    heads.forEach((h, i) => {
      const y1 = i + 1 < heads.length ? heads[i + 1].y : mapH, A = acts[i]; const gr = g.createLinearGradient(0, h.y, 0, y1); const tint = [['#07152e', '#0b2a44'], ['#1a0730', '#35104c'], ['#2c1408', '#5a2c1c']][i]; gr.addColorStop(0, tint[0]); gr.addColorStop(1, tint[1]); g.fillStyle = gr; g.fillRect(0, h.y - 6, 500, y1 - h.y + 6);
      g.fillStyle = 'rgba(255,255,255,0.32)'; for (let k = 0; k < 34; k++) { const a = 0.25 + 0.3 * Math.sin(mapT * 2 + k); g.globalAlpha = Math.max(0.05, a); g.fillRect((k * 97 + i * 31) % 500, h.y + (k * 61) % (y1 - h.y), 2, 2); } g.globalAlpha = 1;
    });
    const N = mapNodes.filter(n => n.lv);
    for (let i = 0; i + 1 < N.length; i++) { const a = N[i], b = N[i + 1], done = isCleared(a.lv.id); g.strokeStyle = done ? getRoleMeta(b.lv.role).color : 'rgba(140,160,210,0.28)'; g.lineWidth = done ? 4 : 2.5; g.setLineDash(done ? [] : [5, 7]); g.beginPath(); g.moveTo(a.x, a.y); const my = (a.y + b.y) / 2; g.bezierCurveTo(a.x, a.y === b.y ? a.y : my, b.x, a.y === b.y ? b.y : my, b.x, b.y); g.stroke(); g.setLineDash([]); if (done && a.y === b.y) { const k = (mapT * 0.55 + i * 0.13) % 1; g.fillStyle = '#fff'; g.beginPath(); g.arc(a.x + (b.x - a.x) * k, a.y, 2.6, 0, 6.283); g.fill(); } }
    heads.forEach((h, i) => { g.fillStyle = 'rgba(3,5,16,0.88)'; g.fillRect(0, h.y + 6, 500, 34); g.fillStyle = acts[i].color; g.fillRect(0, h.y + 6, 5, 34); g.textAlign = 'left'; g.font = '900 13px Menlo, monospace'; g.fillText(acts[i].name, 16, h.y + 28); });
    for (const n of N) {
      const rm = getRoleMeta(n.lv.role), done = isCleared(n.lv.id), open = isUnlocked(n.i), cur = next && next.id === n.lv.id && !done, sel = n.lv.id === selId, fin = n.i === N.length - 1, R = fin ? 31 : 25;
      if (cur) { const k = (mapT * 0.8) % 1; g.strokeStyle = rm.color; g.globalAlpha = 1 - k; g.lineWidth = 3; g.beginPath(); g.arc(n.x, n.y, R + k * 20, 0, 6.283); g.stroke(); g.globalAlpha = 1; }
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(n.x, n.y + 4, R, 0, 6.283); g.fill(); g.fillStyle = open ? '#0c1430' : '#0a0d1c'; g.beginPath(); g.arc(n.x, n.y, R, 0, 6.283); g.fill(); g.strokeStyle = sel ? '#ffffff' : (open ? rm.color : '#2c3658'); g.lineWidth = sel ? 4 : (done ? 3.5 : 2); g.stroke();
      const im = SPR.getSprite(open ? levelSprite(n.lv) : 'portraits/' + n.lv.role), w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, s = Math.min(R * 1.45 / w, R * 1.3 / h); g.imageSmoothingEnabled = false; g.globalAlpha = open ? 1 : 0.22; g.drawImage(im, n.x - w * s / 2, n.y - h * s / 2, w * s, h * s); g.globalAlpha = 1;
      g.textAlign = 'center'; g.font = '900 9px Menlo, monospace'; g.fillStyle = open ? '#dfe8ff' : '#56638c'; g.fillText(n.lv.id.slice(1), n.x - R - 7, n.y - R + 11);
      if (done) { const st = starCount(n.lv.id), hard = ((STORE.get().campGrades || {})[n.lv.id] || {}).hard; g.font = '900 12px Menlo, monospace'; for (let k = 0; k < 3; k++) { g.fillStyle = k < st ? (hard ? '#ff4466' : '#ffd447') : 'rgba(255,255,255,0.2)'; g.fillText('★', n.x - 12 + k * 12, n.y + R + 14); } }
      if (cur) { const y = n.y - R - 27 + Math.abs(Math.sin(mapT * 3.2)) * -7; g.drawImage(SPR.getSprite('portraits/' + n.lv.role + '_happy'), n.x - 17, y - 17, 34, 34); }
    }
  }
  function tickMap(dt) { const scr = document.getElementById('screen-campaign'); if (curTab !== 'map' || !scr.classList.contains('active')) return; mapT += dt; if ((mapT * 30 | 0) !== ((mapT - dt) * 30 | 0)) drawMap(); }

  function startCampaignLevel(lv, skipIntro = false) {
    const opener = !skipIntro && !isCleared(lv.id) && (getCampaign().interludes || []).find(x => x.beforeLevel === lv.id);
    if (opener) { selId = lv.id; playInterlude(opener, () => openLevel(lv, skipIntro)); } else openLevel(lv, skipIntro);
  }
  function openLevel(lv, skipIntro) {
    selId = lv.id; const first = getCampaign().levels.find(l => l.act === lv.act).id === lv.id, A = getCampaign().acts.find(a => a.id === lv.act);
    if (first && !skipIntro && A) { const [tag, title] = A.name.split(': '); if (launchHooks.hideOverlay) launchHooks.hideOverlay(); AUDIO.playBgm('bgm_cutscene', 0.8); FX.chapterCard({ tag, title: title || A.name, sub: A.beats.toUpperCase(), color: A.color }, () => beginLevel(lv, skipIntro)); return; }
    beginLevel(lv, skipIntro);
  }
  function beginLevel(lv, skipIntro) {
    activeCampaignLevel = lv;
    AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.85);

    const launchActual = () => {
      const hook = launchHooks[String(lv.mode).toLowerCase()];
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      if (hook) hook(lv);
    };

    if (!skipIntro && lv.intro && lv.intro.length > 0) {
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      const rm = getRoleMeta(lv.role);
      CS.play({
        title: lv.title,
        accent: rm.color,
        backdrop: lv.backdrop || 'orbit_static',
        sprite: levelSprite(lv),
        bgm: 'bgm_cutscene',
        force: true,
        lines: lv.intro
      }, launchActual);
    } else launchActual();
  }

  function levelSprite(lv) {
    if (lv.bossSprite) return lv.bossSprite;
    if (lv.mode === 'ORBITAL') return CFG.BOSSES[lv.orbitalBossIdx || 0]?.sprite || 'bosses/biomass';
    if (lv.mode === 'ROVER') return 'rovers/surface_boss';
    const labs = (CFG.LABYRINTH && CFG.LABYRINTH.bosses) || [];
    return (labs[((lv.labFloor || 1) - 1) % Math.max(1, labs.length)] || {}).sprite || 'labyrinth/boss_warden';
  }

  const QUIPS = {
    pilot: ['That one’s for tomorrow’s scoreboard.', 'Didn’t look back once.', 'You’d have loved that one, Rook.'], soldier: ['Perimeter holds. Because we hold it together.', 'Not in the old manual. Works better.', 'Good shooting, squad.'],
    hacker: ['Loop broken. Feels weird. Good weird.', 'They patched yesterday. I shipped today.', 'Okay, having backup is kind of nice.'], miner: ['The deeper I dig, the lighter I feel.', 'Some things should stay buried.', 'Rock doesn’t hold grudges. Neither do I.'],
    driver: ['Eyes forward. Always.', 'Who needs a mirror?', 'Buckle up, there’s more road.']
  };
  function renderGrade(lv, grade) {
    const box = document.getElementById('cv-grade'); if (!grade) { box.innerHTML = ''; return; }
    const s = DIR.starsFor(grade), hard = STORE.get().campDiff === 'hardcore', q = QUIPS[lv.role] || QUIPS.pilot;
    box.innerHTML = `<div class="grade-row"><canvas id="cv-hero" width="96" height="96"></canvas><div class="grade-mid"><div class="grade-stars${hard ? ' hard' : ''}">${[true, s.tough, s.style].map((on, i) => `<span class="${on ? 'on' : ''}" style="animation-delay:${0.25 + i * 0.28}s">★</span>`).join('')}</div><div class="grade-quip">“${q[lv.bossNum % q.length]}”</div></div><div class="grade-rank" style="color:${grade.color}">${grade.rank}</div></div><div class="grade-goals"><span class="ok">Mission cleared</span><span class="${s.tough ? 'ok' : ''}">4 hits or fewer (${grade.hits})</span><span class="${s.style ? 'ok' : ''}">Style rank A or higher</span><span class="ok">Time ${fmt(grade.time)}</span></div>`;
    const g = document.getElementById('cv-hero').getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(SPR.getSprite(`portraits/${lv.role}_happy`), 0, 0, 96, 96);
    [true, s.tough, s.style].forEach((on, i) => { if (on) setTimeout(() => AUDIO.playSfx('star_get', 0.4 + i * 0.15), 250 + i * 280); }); FX.confetti(270, 170, grade.color, 40);
  }
  function showVictoryHandoff(lv, reward) {
    const lvs = getCampaign().levels || [];
    const idx = lvs.findIndex(x => x.id === lv.id);
    const nextLv = (idx >= 0 && idx + 1 < lvs.length) ? lvs[idx + 1] : null;
    curTab = 'map'; if (nextLv) selId = nextLv.id;

    const isFinale = !nextLv;
    document.getElementById('cv-title').textContent = isFinale ? '★ ECHOES SHATTERED — TO TOMORROW! ★' : '★ CAMPAIGN BEAT CLEARED! ★';
    document.getElementById('cv-title').style.color = isFinale ? '#ffd447' : '#44ff66';
    document.getElementById('cv-sub').textContent = `${lv.title} • Defeated ${lv.bossName}${reward ? ` (+${reward} ✦)` : ' (Replay)'}`;

    const nextBox = document.getElementById('cv-next-box'), nextBtn = document.getElementById('btn-cv-next');
    if (nextLv) {
      const nrm = getRoleMeta(nextLv.role);
      nextBox.innerHTML = `<div style="color:${nrm.color};font-weight:900;font-size:12px;">NEXT UP: ${nrm.icon} ${nextLv.title}</div><div style="color:#cfe0ff;font-size:10.5px;margin-top:3px;"><b>${nextLv.beatTitle}</b> • Boss #${nextLv.bossNum}: ${nextLv.bossName}<br>${nextLv.objective}</div>`;
      nextBtn.style.display = 'block';
      nextBtn.textContent = `▶ LAUNCH NEXT: ${nextLv.title}`;
      nextBtn.onclick = () => startCampaignLevel(nextLv, false);
    } else {
      nextBox.innerHTML = `<div style="color:#ffd447;font-weight:900;font-size:13px;">🌌 ALL 20 BEATS / 38 MISSIONS COMPLETED!</div><div style="color:#cfe0ff;font-size:11px;margin-top:4px;">The static is gone, and it is finally tomorrow. Watch the credits to the end, or replay the whole film from the Story tab.</div>`;
      nextBtn.style.display = 'block'; nextBtn.textContent = '🎬 ROLL CREDITS';
      nextBtn.onclick = () => playCredits();
    }
    const eff = reward ? (getCampaign().warEffort || []).find(e => e.after === lv.id) : null;
    if (eff) nextBox.insertAdjacentHTML('afterbegin', `<div style="border:1px solid #00ffdd;border-radius:6px;padding:6px 8px;margin-bottom:8px;"><div style="color:#00ffdd;font-weight:900;font-size:11.5px;">${eff.icon} WAR EFFORT UNLOCKED: ${eff.name}</div><div style="color:#cfe0ff;font-size:10.5px;margin-top:2px;">${eff.desc}</div></div>`);
    document.getElementById('btn-cv-hub').onclick = () => { AUDIO.playSfx('coin', 0.55); if (launchHooks.showScreen) launchHooks.showScreen('campaign'); };
    if (launchHooks.showScreen) launchHooks.showScreen('campvictory');
    renderGrade(lv, lastGrade);
  }

  // Scrolling end credits with this save's campaign stats
  let creditY = 0, creditLines = null;
  function playCredits() {
    const d = STORE.get(), s = d.stats, n = (v) => (v || 0).toLocaleString();
    creditLines = [
      ['h', 'NOVA VANGUARD'], ['s', 'ECHOES OF THE PAST'], ['', ''],
      ['c', 'THE PILOT', '#38e8ff'], ['t', 'who stopped flying for yesterday’s high score'], ['c', 'THE SOLDIER', '#44ff66'], ['t', 'who learned to trust a new platoon'],
      ['c', 'THE HACKER', '#ffe038'], ['t', 'who stepped out of the loop'], ['c', 'THE MINER', '#ff9922'], ['t', 'who put down the box of old memories'], ['c', 'THE DRIVER', '#e4c4ff'], ['t', 'who never replaced the mirror'], ['', ''],
      ['s', 'YOUR WAR'], ['t', `Missions cleared  ${(d.campaignEchoesDone || []).length} / ${getCampaign().levels.length}`], ['t', `Enemies defeated  ${n(s.totalKills)}`], ['t', `Bosses shattered  ${n((s.totalBossKills || 0) + (s.labBossesSlain || 0))}`],
      ['t', `Ghosts eaten  ${n(s.ghostsEaten)}`], ['t', `Gems unearthed  ${n(s.gemsDug)}`], ['t', `Vehicles wrecked  ${n(s.carsWrecked)}`], ['t', `Starlight earned  ${n(d.lifetimeCredits)} ✦`], ['', ''],
      ['s', 'TO TOMORROW!'], ['', ''], ['t', 'Thank you for playing.']
    ];
    creditY = 300; AUDIO.playBgm('bgm_credits', 1.0);
    if (launchHooks.showScreen) launchHooks.showScreen('credits');
  }
  function tickCredits(dt) {
    const scr = document.getElementById('screen-credits'); if (!creditLines || !scr || !scr.classList.contains('active')) return;
    const cv = document.getElementById('credits-canvas'), g = cv.getContext('2d'), w = cv.width, h = cv.height; creditY -= dt * 34;
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#132a5c'); gr.addColorStop(0.6, '#b8567c'); gr.addColorStop(1, '#ffc46b'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(w / 2, h - 40, 86, 0, 6.283); g.fill();
    g.fillStyle = '#1a1030'; for (let i = 0; i < 16; i++) { const bh = 40 + (i * 37) % 62; g.fillRect(i * 32, h - bh, 28, bh); }
    ['pilot', 'soldier', 'hacker', 'miner', 'driver'].forEach((id, i) => { g.imageSmoothingEnabled = false; g.drawImage(SPR.getSprite('portraits/' + id), w / 2 - 125 + i * 51, h - 48, 44, 44); });
    let y = creditY; g.textAlign = 'center'; g.shadowColor = 'rgba(10,4,30,0.9)'; g.shadowBlur = 5;
    for (const [k, txt, col] of creditLines) {
      g.font = k === 'h' ? 'bold 30px monospace' : (k === 's' ? 'bold 19px monospace' : (k === 'c' ? 'bold 15px monospace' : '13px monospace')); g.fillStyle = col || (k === 's' ? '#ffd447' : '#fff');
      if (y > -20 && y < h - 66) g.fillText(txt, w / 2, y); y += k === 'h' ? 34 : (k === 'c' ? 20 : 27);
    }
    g.shadowBlur = 0; if (y < 60) { creditLines = null; playInterlude((getCampaign().interludes || []).find(x => x.id === 'signal'), () => { AUDIO.playBgm('bgm_menu', 0.8); launchHooks.showScreen('campaign'); }); }
  }

  function handleCampaignVictory(lv, grade) {
    if (!lv) return;
    lastGrade = grade || null; const reward = markCleared(lv, grade);
    activeCampaignLevel = null;

    // Check if a Personal Moment Interlude triggers right after this Beat!
    const inter = (getCampaign().interludes || []).find(x => x.afterLevel === lv.id && x.id !== 'signal') || null;
    const afterOutro = () => {
      if (inter) playInterlude(inter, () => showVictoryHandoff(lv, reward));
      else showVictoryHandoff(lv, reward);
    };

    if (lv.outro && lv.outro.length > 0) {
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      CS.play({
        title: `MISSION COMPLETE // ${lv.title}${reward ? ` (+${reward} ✦)` : ''}`,
        accent: '#44ff66',
        backdrop: lv.backdrop || 'orbit_static',
        sprite: lv.id === 'e38' ? null : levelSprite(lv),
        kind: 'defeat',
        bgm: 'bgm_cutscene',
        sfx: 'victory',
        force: true,
        lines: lv.outro
      }, afterOutro);
    } else afterOutro();
  }

  function init(hooks) {
    launchHooks = hooks;
    document.querySelectorAll('#camp-tabs .tab-btn').forEach(b => {
      b.onclick = () => { curTab = b.dataset.ctab; AUDIO.playSfx('coin', 0.55); renderHub(); };
    });
  }

  return {
    init, renderHub, startCampaignLevel, handleCampaignVictory, playInterlude, playCredits, tickCredits, tickMap, hasEffort, totalStars, getNext: getNextUnclearedLevel, getRoleMeta, setTab: (x) => { curTab = x; },
    getActiveLevel: () => activeCampaignLevel,
    clearActiveLevel: () => { activeCampaignLevel = null; }
  };
})();
