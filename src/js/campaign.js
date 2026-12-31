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

  let launchHooks = { orbital: null, rover: null, labyrinth: null, subterra: null, drift: null, showScreen: null, hideOverlay: null, syncCredits: null };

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
      const pay = Math.round((lv.reward || 300) * (hasEffort('route') ? 1.1 : 1));
      STORE.addCredits(pay);
      STORE.save();
      return pay;
    }
    return 0;
  }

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
      title: `💬 ${inter.title} // ${inter.subtitle}`,
      accent: inter.color || '#ffd447',
      backdrop: inter.backdrop || 'citadel_lounge',
      cast: inter.cast || ['pilot', 'soldier'],
      bgm: 'bgm_interlude',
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
      row.className = 'loadout-row' + (done ? ' equipped' : (unlk ? ' ready' : ''));
      if (!unlk) row.style.opacity = '0.50';

      const x2Tag = lv.x2Fighter ? ' • X2 JET' : '';
      const modeBadge = { ORBITAL: `🚀 ORBITAL${x2Tag}`, ROVER: '🛞 ROVER', LABYRINTH: '🟡 LABYRINTH', SUBTERRA: '⛏ SUBTERRA', DRIFT: '🏎 DRIFT' }[lv.mode] || lv.mode;

      row.appendChild(makePortraitSwatch('portraits/' + lv.role, rm.color));
      const body = document.createElement('div'); body.className = 'loadout-body';
      body.innerHTML = `<div class="loadout-title" style="color:${rm.color}">${lv.title} <span class="loadout-tag">${modeBadge}</span></div><div class="loadout-meta"><b>${lv.beatTitle} • Boss #${lv.bossNum}: ${lv.bossName}</b><br>${lv.objective}</div>`;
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

  function startCampaignLevel(lv, skipIntro = false) {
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
        title: `ECHOES OF THE PAST // ${lv.beatTitle.toUpperCase()}`,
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
      nextBtn.textContent = `▶ LAUNCH NEXT: ${nextLv.title}`;
      nextBtn.onclick = () => startCampaignLevel(nextLv, false);
    } else {
      nextBox.innerHTML = `<div style="color:#ffd447;font-weight:900;font-size:13px;">🌌 ALL 20 BEATS / 38 MISSIONS COMPLETED!</div><div style="color:#cfe0ff;font-size:11px;margin-top:4px;">The static nostalgia has shattered and Earth sees tomorrow's sunrise. Replay any Beat or Personal Moment Interlude anytime!</div>`;
      nextBtn.style.display = 'block'; nextBtn.textContent = '🎬 ROLL CREDITS';
      nextBtn.onclick = () => playCredits();
    }
    const eff = reward ? (getCampaign().warEffort || []).find(e => e.after === lv.id) : null;
    if (eff) nextBox.insertAdjacentHTML('afterbegin', `<div style="border:1px solid #00ffdd;border-radius:6px;padding:6px 8px;margin-bottom:8px;"><div style="color:#00ffdd;font-weight:900;font-size:11.5px;">${eff.icon} WAR EFFORT UNLOCKED: ${eff.name}</div><div style="color:#cfe0ff;font-size:10.5px;margin-top:2px;">${eff.desc}</div></div>`);
    document.getElementById('btn-cv-hub').onclick = () => { AUDIO.playSfx('coin', 0.55); if (launchHooks.showScreen) launchHooks.showScreen('campaign'); };
    if (launchHooks.showScreen) launchHooks.showScreen('campvictory');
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
    g.shadowBlur = 0; if (y < 60) creditY = h;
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
    init, renderHub, startCampaignLevel, handleCampaignVictory, playInterlude, playCredits, tickCredits, hasEffort,
    getActiveLevel: () => activeCampaignLevel,
    clearActiveLevel: () => { activeCampaignLevel = null; }
  };
})();
