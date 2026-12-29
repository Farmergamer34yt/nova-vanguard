window.NV_CAMPAIGN = (() => {
  'use strict';

  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const CS    = window.NV_CUTSCENES;
  const SPR   = window.NV_SPRITES;

  let curTab = 'act1'; // 'act1' | 'act2' | 'act3' | 'squad' | 'villains'
  let unlockAllBeta = false;
  let activeCampaignLevel = null;
  let placeholderLevel = null;
  let phPhase = 0;

  let launchHooks = { orbital: null, rover: null, labyrinth: null, showScreen: null, hideOverlay: null, syncCredits: null };

  function getCampaign() {
    return CFG.CAMPAIGN_ECHOES || { title: 'ECHOES OF THE PAST', acts: [], squad: [], villains: [], levels: [] };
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

  function renderHub() {
    const camp = getCampaign();
    const lvs = camp.levels || [];
    const doneCnt = lvs.filter(l => isCleared(l.id)).length;
    if (launchHooks.syncCredits) launchHooks.syncCredits();

    const progEl = document.getElementById('camp-progress-txt');
    if (progEl) progEl.textContent = `CAMPAIGN BETA • ${doneCnt}/${lvs.length} LEVELS CLEARED • BRANCH: campaign-beta`;

    const chk = document.getElementById('chk-camp-unlock-all');
    if (chk) {
      chk.checked = unlockAllBeta;
      chk.onchange = () => { unlockAllBeta = chk.checked; AUDIO.playSfx('coin', 0.5); renderHub(); };
    }

    document.querySelectorAll('#camp-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ctab === curTab));
    const list = document.getElementById('camp-list');
    if (!list) return;
    list.innerHTML = '';

    if (curTab === 'squad') {
      const box = document.createElement('div');
      box.className = 'story-banner';
      box.textContent = camp.theme || '';
      list.appendChild(box);
      for (const s of (camp.squad || [])) {
        const row = document.createElement('div');
        row.className = 'loadout-row' + (s.status === 'PLAYABLE' ? ' equipped' : ' ready');
        row.innerHTML = `
          <div class="item-swatch" style="border-color:${s.color};font-size:20px;">${s.icon}</div>
          <div class="loadout-body">
            <div class="loadout-title" style="color:${s.color}">${s.name} <span class="loadout-tag">${s.role}</span> <span class="loadout-tag" style="color:${s.status==='PLAYABLE'?'#44ff66':'#ffd447'}">${s.status}</span></div>
            <div class="loadout-meta">${s.bio}</div>
          </div>`;
        list.appendChild(row);
      }
      return;
    }

    if (curTab === 'villains') {
      for (const v of (camp.villains || [])) {
        const row = document.createElement('div');
        row.className = 'loadout-row';
        const sw = document.createElement('div'); sw.className = 'item-swatch'; sw.style.borderColor = v.color;
        const cv = document.createElement('canvas'); cv.width = 40; cv.height = 40;
        const g = cv.getContext('2d'), img = SPR.getSprite(v.sprite);
        g.imageSmoothingEnabled = false;
        const nw = img.naturalWidth || img.width || 40, nh = img.naturalHeight || img.height || 40;
        const sc = Math.min(36 / nw, 36 / nh);
        g.drawImage(img, (40 - nw * sc) / 2, (40 - nh * sc) / 2, nw * sc, nh * sc);
        sw.appendChild(cv);
        const body = document.createElement('div'); body.className = 'loadout-body';
        body.innerHTML = `<div class="loadout-title" style="color:${v.color}">${v.name} <span class="loadout-tag">${v.title}</span></div><div class="loadout-meta">${v.profile}</div>`;
        row.appendChild(sw); row.appendChild(body); list.appendChild(row);
      }
      return;
    }

    // Act I / Act II / Act III Levels
    const actNum = curTab === 'act1' ? 1 : (curTab === 'act2' ? 2 : 3);
    const actMeta = (camp.acts || []).find(a => a.id === actNum);
    if (actMeta) {
      const hdr = document.createElement('div');
      hdr.className = 'story-banner';
      hdr.style.borderColor = actMeta.color;
      hdr.innerHTML = `<b style="color:${actMeta.color}">${actMeta.name} (${actMeta.beats})</b><br>${actMeta.summary}`;
      list.appendChild(hdr);
    }

    lvs.forEach((lv, globalIdx) => {
      if (lv.act !== actNum) return;
      const done = isCleared(lv.id);
      const unlk = isUnlocked(globalIdx);
      const rm = getRoleMeta(lv.role);
      const row = document.createElement('div');
      row.className = 'loadout-row' + (done ? ' equipped' : (unlk ? (lv.isPlaceholder ? ' keystone' : ' ready') : ''));
      if (!unlk) row.style.opacity = '0.50';

      const modeBadge = lv.isPlaceholder
        ? (lv.mode === 'PLACEHOLDER_MINER' ? '⛏ PLACEHOLDER: DIG' : '🏎 PLACEHOLDER: DRIFT')
        : (lv.mode === 'ORBITAL' ? '🚀 PLAYABLE: ORBITAL' : (lv.mode === 'ROVER' ? '🛞 PLAYABLE: ROVER' : '🟡 PLAYABLE: LABYRINTH'));

      row.innerHTML = `
        <div class="item-swatch" style="border-color:${rm.color};font-size:19px;">${rm.icon}</div>
        <div class="loadout-body">
          <div class="loadout-title" style="color:${rm.color}">${lv.title} <span class="loadout-tag">${modeBadge}</span></div>
          <div class="loadout-meta"><b>${lv.beatTitle} • Boss #${lv.bossNum}: ${lv.bossName}</b><br>${lv.objective}</div>
        </div>
        <div class="loadout-act"></div>
      `;
      const btn = document.createElement('button');
      if (!unlk) {
        btn.className = 'item-btn btn-locked'; btn.textContent = '🔒 LOCKED'; btn.disabled = true;
      } else {
        btn.className = done ? 'item-btn' : 'item-btn btn-claim';
        btn.textContent = done ? '↻ REPLAY' : (lv.isPlaceholder ? '🧪 PREVIEW' : `▶ PLAY`);
        btn.onclick = () => startCampaignLevel(lv);
      }
      row.querySelector('.loadout-act').appendChild(btn);
      list.appendChild(row);
    });
  }

  function startCampaignLevel(lv) {
    activeCampaignLevel = lv;
    AUDIO.ensureWebAudio();
    AUDIO.playSfx('stage_start', 0.85);

    const launchActual = () => {
      if (lv.isPlaceholder) {
        openPlaceholderLevel(lv);
      } else if (lv.mode === 'ORBITAL') {
        if (launchHooks.hideOverlay) launchHooks.hideOverlay();
        if (launchHooks.orbital) launchHooks.orbital(lv);
      } else if (lv.mode === 'ROVER') {
        if (launchHooks.hideOverlay) launchHooks.hideOverlay();
        if (launchHooks.rover) launchHooks.rover(lv);
      } else if (lv.mode === 'LABYRINTH') {
        if (launchHooks.hideOverlay) launchHooks.hideOverlay();
        if (launchHooks.labyrinth) launchHooks.labyrinth(lv);
      }
    };

    if (lv.intro && lv.intro.length > 0) {
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      const rm = getRoleMeta(lv.role);
      CS.play({
        title: `ECHOES OF THE PAST // ${lv.beatTitle.toUpperCase()}`,
        accent: rm.color,
        mode: lv.mode === 'PLACEHOLDER_MINER' ? 'subterra_teaser' : (lv.mode === 'PLACEHOLDER_DRIVER' ? 'convergence_teaser' : null),
        sprite: lv.isPlaceholder ? null : (lv.mode === 'ORBITAL' ? (CFG.BOSSES[lv.orbitalBossIdx || 0]?.sprite || 'bosses/biomass') : (lv.mode === 'ROVER' ? 'rovers/surface_boss' : 'labyrinth/boss_warden')),
        bgm: 'bgm_cutscene',
        force: true,
        lines: lv.intro
      }, launchActual);
    } else {
      launchActual();
    }
  }

  function openPlaceholderLevel(lv) {
    placeholderLevel = lv; phPhase = 0;
    const rm = getRoleMeta(lv.role);
    document.getElementById('ph-title').textContent = `${rm.icon} ${lv.title}`;
    document.getElementById('ph-title').style.color = rm.color;
    document.getElementById('ph-badge').textContent = lv.mode === 'PLACEHOLDER_MINER' ? 'MINER DIG ENGINE • IN DEV' : 'DRIVER DRIFT ENGINE • IN DEV';
    document.getElementById('ph-beat').textContent = `${lv.beatTitle} • Boss #${lv.bossNum}: ${lv.bossName}`;
    document.getElementById('ph-obj').textContent = lv.objective;
    document.getElementById('ph-summary').textContent = lv.summary;
    document.getElementById('ph-plan').textContent = lv.placeholderPlan;

    document.getElementById('btn-ph-back').onclick = () => {
      placeholderLevel = null; activeCampaignLevel = null;
      AUDIO.playSfx('coin', 0.55);
      if (launchHooks.showScreen) launchHooks.showScreen('campaign');
    };
    document.getElementById('btn-ph-sim-clear').onclick = () => {
      const doneLv = placeholderLevel;
      placeholderLevel = null;
      AUDIO.playSfx('victory', 0.95);
      handleCampaignVictory(doneLv);
    };

    if (launchHooks.showScreen) launchHooks.showScreen('placeholder');
  }

  function handleCampaignVictory(lv) {
    if (!lv) return;
    const reward = markCleared(lv);
    activeCampaignLevel = null;

    const finishToHub = () => {
      // Automatically switch hub tab to the act of the next level!
      const lvs = getCampaign().levels;
      const idx = lvs.findIndex(x => x.id === lv.id);
      if (idx >= 0 && idx + 1 < lvs.length) curTab = 'act' + lvs[idx + 1].act;
      if (launchHooks.showScreen) launchHooks.showScreen('campaign');
    };

    if (lv.outro && lv.outro.length > 0) {
      if (launchHooks.hideOverlay) launchHooks.hideOverlay();
      CS.play({
        title: `MISSION COMPLETE // ${lv.title}${reward ? ` (+${reward} ✦)` : ''}`,
        accent: '#44ff66',
        mode: lv.id === 'e38' ? 'convergence_teaser' : (lv.mode === 'PLACEHOLDER_MINER' ? 'subterra_teaser' : null),
        sprite: lv.id === 'e38' ? null : (lv.mode === 'ORBITAL' ? (CFG.BOSSES[lv.orbitalBossIdx || 0]?.sprite || 'bosses/biomass') : (lv.mode === 'ROVER' ? 'rovers/surface_boss' : (lv.mode === 'LABYRINTH' ? 'labyrinth/boss_architect' : null))),
        kind: 'defeat',
        bgm: 'bgm_cutscene',
        sfx: 'victory',
        force: true,
        lines: lv.outro
      }, finishToHub);
    } else {
      finishToHub();
    }
  }

  // Animated Blueprint Mockup Renderer for Placeholder Miner & Driver Screens!
  function tickPlaceholder(dt) {
    if (!placeholderLevel) return;
    const scr = document.getElementById('screen-placeholder');
    if (!scr || !scr.classList.contains('active')) return;
    phPhase += dt;

    const cv = document.getElementById('ph-canvas');
    if (!cv) return;
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;

    if (placeholderLevel.mode === 'PLACEHOLDER_MINER') {
      // Animated Subterra Digging Strata Blueprint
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
      g.fillText('PLACEHOLDER BLUEPRINT // MINER DIG ENGINE (COMING SOON)', w / 2, 16);
    } else {
      // Animated Retro OutRun Synthwave Drift Highway Blueprint!
      g.fillStyle = '#0a041c'; g.fillRect(0, 0, w, h);
      // Retro Synthwave Sun
      g.fillStyle = '#ff3366'; g.beginPath(); g.arc(w / 2, 68, 36, Math.PI, 0); g.fill();
      g.fillStyle = '#ffd447'; g.beginPath(); g.arc(w / 2, 68, 28, Math.PI, 0); g.fill();
      // Perspective Road
      const hz = 70;
      g.fillStyle = '#14102a';
      g.beginPath(); g.moveTo(w / 2 - 42, hz); g.lineTo(w / 2 + 42, hz); g.lineTo(w - 24, h); g.lineTo(24, h); g.closePath(); g.fill();
      g.strokeStyle = '#ff00cc'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(w / 2 - 42, hz); g.lineTo(24, h); g.moveTo(w / 2 + 42, hz); g.lineTo(w - 24, h); g.stroke();
      // Scrolling perspective road dashes
      g.strokeStyle = '#00ffdd'; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const p = ((phPhase * 1.4 + i / 6) % 1);
        const y = hz + (p * p) * (h - hz);
        const hw = 42 + (p * p) * (w / 2 - 66);
        g.beginPath(); g.moveTo(w / 2 - hw * 0.33, y); g.lineTo(w / 2 - hw * 0.33, y + 6 * p);
        g.moveTo(w / 2 + hw * 0.33, y); g.lineTo(w / 2 + hw * 0.33, y + 6 * p); g.stroke();
      }
      // Drifting Cyber-Car!
      const carX = w / 2 + Math.sin(phPhase * 3.2) * 85;
      const tilt = Math.cos(phPhase * 3.2) * 0.18;
      g.save(); g.translate(carX, h - 28); g.rotate(tilt);
      g.fillStyle = '#a855ff'; g.fillRect(-24, -12, 48, 22);
      g.fillStyle = '#00ffdd'; g.fillRect(-16, -9, 32, 8);
      g.fillStyle = '#ff1a3c'; g.fillRect(-20, 6, 10, 4); g.fillRect(10, 6, 10, 4);
      g.restore();
      g.fillStyle = '#a855ff'; g.font = 'bold 11px monospace'; g.textAlign = 'center';
      g.fillText('PLACEHOLDER BLUEPRINT // DRIVER DRIFT ENGINE (COMING SOON)', w / 2, 16);
    }
  }

  function init(hooks) {
    launchHooks = hooks;
    document.querySelectorAll('#camp-tabs .tab-btn').forEach(b => {
      b.onclick = () => { curTab = b.dataset.ctab; AUDIO.playSfx('coin', 0.55); renderHub(); };
    });
  }

  return {
    init, renderHub, startCampaignLevel, handleCampaignVictory, tickPlaceholder,
    getActiveLevel: () => activeCampaignLevel,
    clearActiveLevel: () => { activeCampaignLevel = null; }
  };
})();
