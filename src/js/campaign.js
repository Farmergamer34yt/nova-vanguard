window.NV_CAMPAIGN = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const CS    = window.NV_CUTSCENES;
  const SPR   = window.NV_SPRITES;

  let curTab = 'act1'; // 'act1' | 'act2' | 'act3' | 'bonds' | 'squad' | 'villains'
  let unlockAllBeta = false;
  let activeCampaignLevel = null;
  let placeholderLevel = null;
  let phPhase = 0;

  let launchHooks = { orbital: null, rover: null, labyrinth: null, showScreen: null, hideOverlay: null, syncCredits: null };

  function getCampaign() {
    return CFG.CAMPAIGN_ECHOES || { title: 'ECHOES OF THE PAST', acts: [], squad: [], villains: [], interludes: [], levels: [] };
  }

  function isCleared(lvId) {
    const d = STORE.get();
    return Array.isArray(d.campaignEchoesDone) && d.campaignEchoesDone.includes(lvId);
  }

  function markCleared(lv) {
    const d = STORE.get();
    if (!Array.isArray(d.campaignEchoesDone)) d.campaignEchoesDone = [];
    const first = !d.campaignEchoesDone.includes(lv.id);
    if (first) {
      d.campaignEchoesDone.push(lv.id);
      STORE.addCredits(lv.reward || 300);
      STORE.save();
    }
    return first ? (lv.reward || 300) : 0;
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
      title: `💬 ${inter.title} // ${inter.subtitle}`,
      accent: inter.color || '#ffd447',
      backdrop: inter.backdrop || 'citadel_lounge',
      cast: inter.cast || ['pilot', 'soldier'],
      bgm: 'bgm_shop',
      force: true,
      lines: inter.lines || []
    }, () => { if (onDone) onDone(); });
  }

  function renderHub() {
    const camp = getCampaign();
    const lvs = camp.levels || [];
    const doneCnt = lvs.filter(l => isCleared(l.id)).length;
    if (launchHooks.syncCredits) launchHooks.syncCredits();

    const progEl = document.getElementById('camp-progress-txt');
    if (progEl) progEl.textContent = `ECHOES OF THE PAST • ${doneCnt}/${lvs.length} MISSIONS • 6 SQUAD INTERLUDES`;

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

    document.querySelectorAll('#camp-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ctab === curTab));
    const list = document.getElementById('camp-list');
    if (!list) return;
    list.innerHTML = '';

    if (curTab === 'bonds') {
      const hdr = document.createElement('div'); hdr.className = 'story-banner'; hdr.style.borderColor = '#ff44ee';
      hdr.innerHTML = '<b style="color:#ffd447">💬 SQUAD PERSONAL MOMENTS &amp; INTERLUDES</b><br>Quiet character scenes between battles — watch the squad confront their memories and bond!';
      list.appendChild(hdr);
      for (const inter of (camp.interludes || [])) {
        const unlocked = unlockAllBeta || isCleared(inter.afterLevel);
        const row = document.createElement('div');
        row.className = 'loadout-row' + (unlocked ? ' equipped' : '');
        if (!unlocked) row.style.opacity = '0.55';
        row.appendChild(makePortraitSwatch('portraits/' + (inter.cast[0] || 'squad'), inter.color));
        const body = document.createElement('div'); body.className = 'loadout-body';
        body.innerHTML = `<div class="loadout-title" style="color:${inter.color}">${inter.title} <span class="loadout-tag">ACT ${inter.act}</span></div><div class="loadout-meta">${inter.subtitle}</div>`;
        const act = document.createElement('div'); act.className = 'loadout-act';
        const btn = document.createElement('button');
        if (!unlocked) { btn.className = 'item-btn btn-locked'; btn.textContent = '🔒 LOCKED'; btn.disabled = true; }
        else {
          btn.className = 'item-btn btn-claim'; btn.textContent = '▶ WATCH';
          btn.onclick = () => playInterlude(inter, () => { if (launchHooks.showScreen) launchHooks.showScreen('campaign'); });
        }
        act.appendChild(btn); row.appendChild(body); row.appendChild(act); list.appendChild(row);
      }
      return;
    }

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

    const actNum = curTab === 'act1' ? 1 : (curTab === 'act2' ? 2 : 3);
    const actMeta = (camp.acts || []).find(a => a.id === actNum);
    if (actMeta) {
      const hdr = document.createElement('div'); hdr.className = 'story-banner'; hdr.style.borderColor = actMeta.color;
      hdr.innerHTML = `<b style="color:${actMeta.color}">${actMeta.name} (${actMeta.beats})</b><br>${actMeta.summary}`;
      list.appendChild(hdr);
    }

    lvs.forEach((lv, globalIdx) => {
      if (lv.act !== actNum) return;
      const done = isCleared(lv.id), unlk = isUnlocked(globalIdx), rm = getRoleMeta(lv.role);
      const row = document.createElement('div');
      row.className = 'loadout-row' + (done ? ' equipped' : (unlk ? (lv.isPlaceholder ? ' keystone' : ' ready') : ''));
      if (!unlk) row.style.opacity = '0.50';

      const x2Tag = lv.x2Fighter ? ' • X2 JET' : '';
      const modeBadge = lv.isPlaceholder
        ? (lv.mode === 'PLACEHOLDER_MINER' ? '⛏ DIG PREVIEW' : '🏎 DRIFT PREVIEW')
        : (lv.mode === 'ORBITAL' ? `🚀 ORBITAL${x2Tag}` : (lv.mode === 'ROVER' ? '🛞 ROVER' : '🟡 LABYRINTH'));

      row.appendChild(makePortraitSwatch('portraits/' + lv.role, rm.color));
      const body = document.createElement('div'); body.className = 'loadout-body';
      body.innerHTML = `<div class="loadout-title" style="color:${rm.color}">${lv.title} <span class="loadout-tag">${modeBadge}</span></div><div class="loadout-meta"><b>${lv.beatTitle} • Boss #${lv.bossNum}: ${lv.bossName}</b><br>${lv.objective}</div>`;
      const act = document.createElement('div'); act.className = 'loadout-act';
      const btn = document.createElement('button');
      if (!unlk) { btn.className = 'item-btn btn-locked'; btn.textContent = '🔒 LOCKED'; btn.disabled = true; }
      else {
        btn.className = done ? 'item-btn' : 'item-btn btn-claim';
        btn.textContent = done ? '↻ REPLAY' : (lv.isPlaceholder ? '🧪 PREVIEW' : '▶ PLAY');
        btn.onclick = () => startCampaignLevel(lv, false);
      }
      act.appendChild(btn); row.appendChild(body); row.appendChild(act); list.appendChild(row);
    });
  }

  function startCampaignLevel(lv, skipIntro = false) {
    activeCampaignLevel = lv;
    AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.85);

    const launchActual = () => {
      if (lv.isPlaceholder) openPlaceholderLevel(lv);
      else if (lv.mode === 'ORBITAL') { if (launchHooks.hideOverlay) launchHooks.hideOverlay(); if (launchHooks.orbital) launchHooks.orbital(lv); }
      else if (lv.mode === 'ROVER') { if (launchHooks.hideOverlay) launchHooks.hideOverlay(); if (launchHooks.rover) launchHooks.rover(lv); }
      else if (lv.mode === 'LABYRINTH') { if (launchHooks.hideOverlay) launchHooks.hideOverlay(); if (launchHooks.labyrinth) launchHooks.labyrinth(lv); }
    };

    if (!skipIntro && lv.intro && lv.intro.length > 0) {
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      const rm = getRoleMeta(lv.role);
      CS.play({
        title: `ECHOES OF THE PAST // ${lv.beatTitle.toUpperCase()}`,
        accent: rm.color,
        backdrop: lv.backdrop || 'orbit_static',
        mode: lv.mode === 'PLACEHOLDER_MINER' ? 'subterra_teaser' : null,
        sprite: lv.isPlaceholder ? null : (lv.mode === 'ORBITAL' ? (CFG.BOSSES[lv.orbitalBossIdx || 0]?.sprite || 'bosses/biomass') : (lv.mode === 'ROVER' ? 'rovers/surface_boss' : 'labyrinth/boss_warden')),
        bgm: 'bgm_cutscene',
        force: true,
        lines: lv.intro
      }, launchActual);
    } else launchActual();
  }

  function openPlaceholderLevel(lv) {
    placeholderLevel = lv; phPhase = 0;
    const rm = getRoleMeta(lv.role);
    document.getElementById('ph-title').textContent = `${rm.icon} ${lv.title}`;
    document.getElementById('ph-title').style.color = rm.color;
    document.getElementById('ph-badge').textContent = lv.mode === 'PLACEHOLDER_MINER' ? 'MINER DIG ENGINE • COMING SOON' : 'DRIVER DRIFT ENGINE • COMING SOON';
    document.getElementById('ph-beat').textContent = `${lv.beatTitle} • Boss #${lv.bossNum}: ${lv.bossName}`;
    document.getElementById('ph-obj').textContent = lv.objective;
    document.getElementById('ph-summary').textContent = lv.summary;
    document.getElementById('ph-plan').textContent = lv.placeholderPlan;

    document.getElementById('btn-ph-back').onclick = () => { placeholderLevel = null; activeCampaignLevel = null; AUDIO.playSfx('coin', 0.55); if (launchHooks.showScreen) launchHooks.showScreen('campaign'); };
    document.getElementById('btn-ph-sim-clear').onclick = () => { const doneLv = placeholderLevel; placeholderLevel = null; AUDIO.playSfx('victory', 0.95); handleCampaignVictory(doneLv); };
    if (launchHooks.showScreen) launchHooks.showScreen('placeholder');
  }

  function showVictoryHandoff(lv, reward) {
    const lvs = getCampaign().levels || [];
    const idx = lvs.findIndex(x => x.id === lv.id);
    const nextLv = (idx >= 0 && idx + 1 < lvs.length) ? lvs[idx + 1] : null;
    if (nextLv) curTab = 'act' + nextLv.act;

    const isFinale = !nextLv;
    document.getElementById('cv-title').textContent = isFinale ? '★ ECHOES SHATTERED — TO TOMORROW! ★' : '★ CAMPAIGN BEAT CLEARED! ★';
    document.getElementById('cv-title').style.color = isFinale ? '#ffd447' : '#44ff66';
    document.getElementById('cv-sub').textContent = `${lv.title} • Defeated ${lv.bossName}${reward ? ` (+${reward} ✦)` : ' (Replay)'}`;

    const nextBox = document.getElementById('cv-next-box'), nextBtn = document.getElementById('btn-cv-next');
    if (nextLv) {
      const nrm = getRoleMeta(nextLv.role);
      nextBox.innerHTML = `<div style="color:${nrm.color};font-weight:900;font-size:12px;">NEXT UP: ${nrm.icon} ${nextLv.title}</div><div style="color:#cfe0ff;font-size:10.5px;margin-top:3px;"><b>${nextLv.beatTitle}</b> • Boss #${nextLv.bossNum}: ${nextLv.bossName}<br>${nextLv.objective}</div>`;
      nextBtn.style.display = 'block';
      nextBtn.textContent = nextLv.isPlaceholder ? `🧪 PREVIEW NEXT: ${nextLv.title}` : `▶ LAUNCH NEXT: ${nextLv.title}`;
      nextBtn.onclick = () => startCampaignLevel(nextLv, false);
    } else {
      nextBox.innerHTML = `<div style="color:#ffd447;font-weight:900;font-size:13px;">🌌 ALL 20 BEATS / 38 MISSIONS COMPLETED!</div><div style="color:#cfe0ff;font-size:11px;margin-top:4px;">The static nostalgia has shattered and Earth sees tomorrow's sunrise. Replay any Beat or Personal Moment Interlude anytime!</div>`;
      nextBtn.style.display = 'none';
    }
    document.getElementById('btn-cv-hub').onclick = () => { AUDIO.playSfx('coin', 0.55); if (launchHooks.showScreen) launchHooks.showScreen('campaign'); };
    if (launchHooks.showScreen) launchHooks.showScreen('campvictory');
  }

  function handleCampaignVictory(lv) {
    if (!lv) return;
    const reward = markCleared(lv);
    activeCampaignLevel = null;

    // Check if a Personal Moment Interlude triggers right after this Beat!
    const inter = (getCampaign().interludes || []).find(x => x.afterLevel === lv.id) || null;
    const afterOutro = () => {
      if (inter) playInterlude(inter, () => showVictoryHandoff(lv, reward));
      else showVictoryHandoff(lv, reward);
    };

    if (lv.outro && lv.outro.length > 0) {
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      CS.play({
        title: `MISSION COMPLETE // ${lv.title}${reward ? ` (+${reward} ✦)` : ''}`,
        accent: '#44ff66',
        backdrop: lv.outroBackdrop || lv.backdrop || 'orbit_static',
        mode: lv.mode === 'PLACEHOLDER_MINER' ? 'subterra_teaser' : null,
        sprite: lv.id === 'e38' ? null : (lv.mode === 'ORBITAL' ? (CFG.BOSSES[lv.orbitalBossIdx || 0]?.sprite || 'bosses/biomass') : (lv.mode === 'ROVER' ? 'rovers/surface_boss' : (lv.mode === 'LABYRINTH' ? 'labyrinth/boss_architect' : null))),
        kind: 'defeat',
        bgm: 'bgm_cutscene',
        sfx: 'victory',
        force: true,
        lines: lv.outro
      }, afterOutro);
    } else afterOutro();
  }

  function tickPlaceholder(dt) {
    if (!placeholderLevel) return;
    const scr = document.getElementById('screen-placeholder');
    if (!scr || !scr.classList.contains('active')) return;
    phPhase += dt;
    const cv = document.getElementById('ph-canvas'); if (!cv) return;
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;

    if (placeholderLevel.mode === 'PLACEHOLDER_MINER') {
      g.fillStyle = '#120b18'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#2d1c16'; g.fillRect(0, 22, w, 42);
      g.fillStyle = '#251436'; g.fillRect(0, 64, w, 46);
      g.fillStyle = '#140c28'; g.fillRect(0, 110, w, 50);
      const digX = 30 + ((phPhase * 68) % (w - 60));
      g.fillStyle = '#05040c'; g.fillRect(16, 68, digX, 34);
      const cols = ['#00ffdd', '#ff44ee', '#ffd447', '#7dff2b'];
      for (let k = 0; k < 7; k++) { g.fillStyle = cols[k % 4]; g.fillRect(50 + k * 62, (k % 2 === 0 ? 38 : 132), 8, 8); }
      const sr = (phPhase * 55) % 62;
      g.strokeStyle = `rgba(0,255,221,${1 - sr / 62})`; g.lineWidth = 2;
      g.beginPath(); g.arc(digX + 16, 85, sr, -0.8, 0.8); g.stroke();
      const dr = SPR.getSprite('items/subterra_drill'); g.imageSmoothingEnabled = false;
      g.save(); g.translate(digX + 12, 85); g.rotate(-Math.PI / 2); g.drawImage(dr, -18, -18, 36, 36); g.restore();
      g.fillStyle = '#ff9922'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
      g.fillText('MINER DIG ENGINE BLUEPRINT // COMING SOON', w / 2, 16);
    } else {
      g.fillStyle = '#0a041c'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff3366'; g.beginPath(); g.arc(w / 2, 68, 36, Math.PI, 0); g.fill();
      g.fillStyle = '#ffd447'; g.beginPath(); g.arc(w / 2, 68, 28, Math.PI, 0); g.fill();
      const hz = 70; g.fillStyle = '#14102a';
      g.beginPath(); g.moveTo(w / 2 - 42, hz); g.lineTo(w / 2 + 42, hz); g.lineTo(w - 24, h); g.lineTo(24, h); g.closePath(); g.fill();
      g.strokeStyle = '#ff00cc'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(w / 2 - 42, hz); g.lineTo(24, h); g.moveTo(w / 2 + 42, hz); g.lineTo(w - 24, h); g.stroke();
      g.strokeStyle = '#00ffdd'; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const p = ((phPhase * 1.4 + i / 6) % 1), y = hz + (p * p) * (h - hz), hw = 42 + (p * p) * (w / 2 - 66);
        g.beginPath(); g.moveTo(w / 2 - hw * 0.33, y); g.lineTo(w / 2 - hw * 0.33, y + 6 * p);
        g.moveTo(w / 2 + hw * 0.33, y); g.lineTo(w / 2 + hw * 0.33, y + 6 * p); g.stroke();
      }
      const carX = w / 2 + Math.sin(phPhase * 3.2) * 85, tilt = Math.cos(phPhase * 3.2) * 0.18;
      g.save(); g.translate(carX, h - 28); g.rotate(tilt);
      g.fillStyle = '#a855ff'; g.fillRect(-24, -12, 48, 22);
      g.fillStyle = '#00ffdd'; g.fillRect(-16, -9, 32, 8);
      g.fillStyle = '#ff1a3c'; g.fillRect(-20, 6, 10, 4); g.fillRect(10, 6, 10, 4);
      g.restore();
      g.fillStyle = '#a855ff'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
      g.fillText('DRIVER DRIFT ENGINE BLUEPRINT // COMING SOON', w / 2, 16);
    }
  }

  function init(hooks) {
    launchHooks = hooks;
    document.querySelectorAll('#camp-tabs .tab-btn').forEach(b => {
      b.onclick = () => { curTab = b.dataset.ctab; AUDIO.playSfx('coin', 0.55); renderHub(); };
    });
  }

  return {
    init, renderHub, startCampaignLevel, handleCampaignVictory, playInterlude, tickPlaceholder,
    getActiveLevel: () => activeCampaignLevel,
    clearActiveLevel: () => { activeCampaignLevel = null; }
  };
})();
