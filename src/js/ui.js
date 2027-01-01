window.NV_UI = (() => {
  const CFG     = window.NV_CONFIG;
  const STORE   = window.NV_STORAGE;
  const AUDIO   = window.NV_AUDIO;
  const UPDATER = window.NV_UPDATER;
  const SPR     = window.NV_SPRITES;
  const PREV    = window.NV_PREVIEWS;
  const WEB     = window.NV_SKILLWEB;
  const ROGUE   = window.NV_ROGUELIKE;
  const CS      = window.NV_CUTSCENES;
  const CAMP    = window.NV_CAMPAIGN;
  const FX      = window.NV_FX;
  const DIR     = window.NV_DIRECTOR;

  const overlay = document.getElementById('menu-overlay');
  const dbgOverlay = document.getElementById('debug-overlay');
  const screens = {
    boot:     document.getElementById('screen-boot'),
    home:     document.getElementById('screen-home'),
    play:     document.getElementById('screen-play'),
    rover:    document.getElementById('screen-rover'),
    story:    document.getElementById('screen-story'),
    hangar:   document.getElementById('screen-hangar'),
    tree:     document.getElementById('screen-tree'),
    missions: document.getElementById('screen-missions'),
    codex:    document.getElementById('screen-codex'),
    settings: document.getElementById('screen-settings'),
    draft:    document.getElementById('screen-draft'),
    event:    document.getElementById('screen-event'),
    gameover: document.getElementById('screen-gameover'),
    bug:      document.getElementById('screen-bug'),
    updater:  document.getElementById('screen-updater'),
    nexus:    document.getElementById('screen-nexus'),
    campaign: document.getElementById('screen-campaign'),
    subterra: document.getElementById('screen-subterra'),
    drift:    document.getElementById('screen-drift'),
    crossing: document.getElementById('screen-crossing'),
    credits:  document.getElementById('screen-credits'),
    link:     document.getElementById('screen-link'),
    controls: document.getElementById('screen-controls'),
    mods:     document.getElementById('screen-mods'),
    savecode: document.getElementById('screen-savecode'),
    campvictory: document.getElementById('screen-camp-victory')
  };

  let curHTab = 'classes', curMTab = 'bounties', curCTab = 'treasures';
  let onLaunchOrbitalCb = null, onLaunchRoverCb = null, onLaunchLabCb = null, onLaunchStoryCb = null, onSettingsChangedCb = null, debugApi = null;
  let launch = {}, capturing = null;
  let lastLaunchMode = 'orbital', lastStoryObj = null, lastCampObj = null, bugReturnToRun = false;
  let draftChoices = [], onDraftPickCb = null, onDraftRerollCb = null, onDraftBanishCb = null, banishArmed = false;
  let previewPhase = 0, resetArmed = false;

  function showScreen(name) {
    PREV.clearAll(); banishArmed = false; resetArmed = false;
    if (!screens[name].classList.contains('active') || !overlay.classList.contains('visible')) FX.wipe(name === 'campaign' || name === 'campvictory' ? '#ffd447' : '#2b55c8');
    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === name);
    if (name === 'home') { AUDIO.playBgm('bgm_menu', 1.2); renderHome(); }
    else if (name === 'play') renderPlay();
    else if (name === 'rover') renderRoverLaunch();
    else if (name === 'story') renderStory();
    else if (name === 'hangar') renderHangar();
    else if (name === 'tree') { syncCredits(); WEB.open(); }
    else if (name === 'missions') renderMissions();
    else if (name === 'codex') renderCodex();
    else if (name === 'settings') renderSettings();
    else if (name === 'bug') renderBugReporter();
    else if (name === 'updater') renderUpdater();
    else if (name === 'campaign') CAMP.renderHub();
    else if (name === 'subterra') renderGarage('subterra');
    else if (name === 'drift' || name === 'crossing') renderGarage(name);
    else if (name === 'link') renderLink();
    else if (name === 'controls') renderControls();
    else if (name === 'mods') renderMods();
    else if (name === 'savecode') renderSaveCode();
    if (name !== 'controls') capturing = null;
  }

  function hideOverlay() { PREV.clearAll(); overlay.classList.remove('visible'); }

  function syncCredits() {
    const c = STORE.get().credits;
    document.getElementById('home-credits').textContent = c.toLocaleString();
    document.querySelectorAll('.js-credits').forEach(el => { el.textContent = c.toLocaleString(); });
  }

  function getActiveClass() { const d = STORE.get(); return CFG.CLASSES.find(c => c.id === d.equippedClass) || CFG.CLASSES[0]; }
  function getActiveVehicle() { const d = STORE.get(); return CFG.VEHICLES.find(v => v.id === d.equippedVehicle) || CFG.VEHICLES[0]; }
  function getActiveRover() { const d = STORE.get(); return CFG.ROVERS.find(r => r.id === d.equippedRover) || CFG.ROVERS[0]; }

  function runBootSequence() {
    const bar = document.getElementById('boot-bar'), st = document.getElementById('boot-status');
    const steps = [
      [25, 'Warming Orbital, Rover, Labyrinth, Subterra, Drift & Crossing engines...'],
      [55, 'Mapping 6 Skill Webs & 204 Power-Ups...'],
      [82, 'Linking the squad across 38 missions...'],
      [100, 'NOVA VANGUARD v9.9 ONLINE!']
    ];
    let idx = 0;
    function step() {
      const pct = Math.min(100, Math.max(steps[idx][0], Math.round(SPR.getLoadProgress() * 100)));
      bar.style.width = pct + '%'; st.textContent = steps[idx][1]; idx++;
      if (idx < steps.length) setTimeout(step, 220);
      else {
        setTimeout(() => {
          showScreen('home');
          // Silent background update check on launch!
          UPDATER.checkForUpdates().then(info => {
            if (info && info.hasUpdate) document.getElementById('badge-update').classList.add('show');
          });
        }, 200);
      }
    }
    setTimeout(step, 100);
  }

  function renderHome() {
    const d = STORE.get(); syncCredits();
    const rInfo = STORE.getRankInfo();
    document.getElementById('home-rank').textContent = `RANK ${rInfo.rankNum} • ${rInfo.name}`;
    document.getElementById('home-xp-fill').style.width = `${rInfo.pct.toFixed(1)}%`;

    const cls = getActiveClass(), veh = getActiveVehicle(), rov = getActiveRover(), mast = STORE.getClassMastery(cls.id);
    document.getElementById('home-ship-name').textContent = `${cls.name.toUpperCase()} • ${veh.name.toUpperCase()}`;
    document.getElementById('home-loadout-sub').textContent = `Rover: ${rov ? rov.name : 'MK-I Pathfinder'} • Class Mastery Lv.${mast.lv}`;
    document.getElementById('home-cos-sub').textContent = `★ ${CAMP.totalStars()}/114 campaign stars`;
    renderHomeHero();
    document.getElementById('home-story-prog').textContent = `${d.completedStory.length}/${CFG.STORY_MISSIONS.length}`;
    const cTot = ((CFG.CAMPAIGN_ECHOES && CFG.CAMPAIGN_ECHOES.levels) || []).length;
    const cDone = (d.campaignEchoesDone || []).length;
    const cpEl = document.getElementById('home-camp-prog'); if (cpEl) cpEl.textContent = `${cDone}/${cTot}`;

    const claimCount = STORE.getClaimableCount();
    const mBadge = document.getElementById('badge-missions');
    mBadge.textContent = claimCount; mBadge.classList.toggle('show', claimCount > 0);

    const canBuyH = CFG.CLASSES.some(c => !d.ownedClasses.includes(c.id) && d.credits >= c.cost)
                 || CFG.VEHICLES.some(v => !d.ownedVehicles.includes(v.id) && d.credits >= v.cost)
                 || CFG.ROVERS.some(r => !d.ownedRovers.includes(r.id) && d.credits >= r.cost);
    document.getElementById('badge-hangar').classList.toggle('show', canBuyH);

    const webNodes = Object.values(CFG.SKILL_TREE || {}).flatMap(tr => tr.nodes || []);
    const canBuyTree = webNodes.some(nd => {
      const rk = nd.id.startsWith('core_') ? 1 : (d.skillNodes[nd.id] || 0);
      const reqOk = !nd.req || nd.req.some(r => r.startsWith('core_') || (d.skillNodes[r] || 0) > 0);
      return rk < nd.max && reqOk && d.credits >= Math.round(nd.cost * (1 + rk * 0.55));
    });
    document.getElementById('badge-tree').classList.toggle('show', canBuyTree);

    document.getElementById('home-best').textContent = d.highScore.toLocaleString();
    document.getElementById('home-tr').textContent = `${(d.ownedTreasures || []).length}/${CFG.TREASURES.length}`;
    document.getElementById('home-br').textContent = `${d.unlockedBossRelics.length}/${CFG.BOSS_RELICS.length}`;
  }

  function renderPlay() {
    const d = STORE.get(); syncCredits();
    const mGrid = document.getElementById('mode-grid'); mGrid.innerHTML = '';
    for (const m of CFG.MODES) {
      const b = document.createElement('button'); b.className = 'pick-btn' + (d.mode === m.id ? ' active' : '');
      b.innerHTML = `<span class="p-name">${m.name}</span><span class="p-sub">${m.sub}</span>`;
      b.onclick = () => { d.mode = m.id; STORE.save(); AUDIO.playSfx('coin', 0.6); renderPlay(); };
      mGrid.appendChild(b);
    }
    document.getElementById('mode-desc').textContent = (CFG.MODES.find(x => x.id === d.mode) || CFG.MODES[0]).desc;

    d.ascension = Math.max(0, Math.min(d.maxAscension, d.ascension || 0));
    const curAsc = CFG.ASCENSIONS[d.ascension] || CFG.ASCENSIONS[0];
    document.getElementById('asc-name').textContent = `ASCENSION ${curAsc.lv} • ${curAsc.name} (MAX: ${d.maxAscension})`;
    document.getElementById('asc-desc').textContent = curAsc.desc;
    document.getElementById('btn-asc-prev').onclick = () => { if (d.ascension > 0) { d.ascension--; STORE.save(); AUDIO.playSfx('coin', 0.55); renderPlay(); } };
    document.getElementById('btn-asc-next').onclick = () => { if (d.ascension < d.maxAscension) { d.ascension++; STORE.save(); AUDIO.playSfx('coin', 0.55); renderPlay(); } };

    const gGrid = document.getElementById('galaxy-grid'); gGrid.innerHTML = '';
    for (const g of CFG.GALAXIES) {
      const b = document.createElement('button'); b.className = 'pick-btn' + (d.startGalaxy === g.id ? ' active' : '');
      b.style.borderColor = d.startGalaxy === g.id ? g.accent : '';
      b.innerHTML = `<span class="p-name" style="color:${g.accent}">${g.name}</span><span class="p-sub">${g.subtitle}</span>`;
      b.onclick = () => { d.startGalaxy = g.id; STORE.save(); AUDIO.playSfx('coin', 0.6); renderPlay(); };
      gGrid.appendChild(b);
    }

    const dGrid = document.getElementById('diff-grid'); dGrid.innerHTML = '';
    for (const key of Object.keys(CFG.DIFFICULTIES)) {
      const df = CFG.DIFFICULTIES[key], b = document.createElement('button');
      b.className = 'pick-btn' + (d.difficulty === key ? ' active' : '');
      b.innerHTML = `<span class="p-name">${df.label}</span><span class="p-sub">${df.creditMult}x ✦</span>`;
      b.onclick = () => { d.difficulty = key; STORE.save(); AUDIO.playSfx('coin', 0.6); renderPlay(); };
      dGrid.appendChild(b);
    }
    document.getElementById('diff-desc').textContent = (CFG.DIFFICULTIES[d.difficulty] || Object.values(CFG.DIFFICULTIES)[0]).desc;

    const mut = CFG.getDailyMutator();
    document.getElementById('daily-mut-name').textContent = mut.name;
    document.getElementById('daily-mut-desc').textContent = mut.desc;
    const chk = document.getElementById('chk-daily-mutator');
    chk.checked = !!d.dailyMutator; chk.onchange = () => { d.dailyMutator = chk.checked; STORE.save(); AUDIO.playSfx('coin', 0.6); };
  }

  function renderRoverLaunch() {
    const d = STORE.get(); syncCredits();
    const gGrid = document.getElementById('rover-galaxy-grid'); gGrid.innerHTML = '';
    for (const g of CFG.GALAXIES) {
      const b = document.createElement('button'); b.className = 'pick-btn' + (d.roverGalaxy === g.id ? ' active' : '');
      b.style.borderColor = d.roverGalaxy === g.id ? g.accent : '';
      b.innerHTML = `<span class="p-name" style="color:${g.accent}">${g.name}</span><span class="p-sub">${g.subtitle}</span>`;
      b.onclick = () => { d.roverGalaxy = g.id; STORE.save(); AUDIO.playSfx('coin', 0.6); renderRoverLaunch(); };
      gGrid.appendChild(b);
    }
    const rList = document.getElementById('rover-pick-list'); rList.innerHTML = '';
    for (const r of CFG.ROVERS) {
      const owned = d.ownedRovers.includes(r.id), eq = d.equippedRover === r.id;
      const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
      const sw = document.createElement('div'); sw.className = 'item-swatch';
      const cv = document.createElement('canvas'); cv.width = 42; cv.height = 36;
      const g = cv.getContext('2d'), img = SPR.getSprite(r.sprite); g.imageSmoothingEnabled = false;
      g.drawImage(img, 2, 4, 38, 26); sw.appendChild(cv);
      const inf = document.createElement('div'); inf.className = 'loadout-body';
      inf.innerHTML = `<div class="loadout-title" style="color:${r.color}">${r.name} <span class="loadout-tag">HP:${r.hp} WEP:[${r.startWep}]</span></div><div class="loadout-meta">${r.trait}</div>`;
      const act = document.createElement('div'); act.className = 'loadout-act';
      const btn = document.createElement('button');
      if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ READY'; btn.disabled = true; }
      else if (owned) { btn.className = 'item-btn'; btn.textContent = 'SELECT'; btn.onclick = () => { d.equippedRover = r.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderRoverLaunch(); }; }
      else { btn.className = 'item-btn' + (d.credits >= r.cost ? '' : ' btn-locked'); btn.textContent = `${r.cost} ✦`; btn.disabled = d.credits < r.cost; btn.onclick = () => { d.credits -= r.cost; d.ownedRovers.push(r.id); d.equippedRover = r.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderRoverLaunch(); }; }
      act.appendChild(btn); row.appendChild(sw); row.appendChild(inf); row.appendChild(act); rList.appendChild(row);
    }
  }

  function renderStory() {
    const d = STORE.get(); syncCredits();
    const list = document.getElementById('story-list'); list.innerHTML = '';
    const doneCount = d.completedStory.length;
    document.getElementById('story-banner').textContent = `CAMPAIGN PROGRESS: ${doneCount}/${CFG.STORY_MISSIONS.length} CHAPTERS LIBERATED — Alternate Orbital & Rover Missions!`;

    for (const m of CFG.STORY_MISSIONS) {
      const done = d.completedStory.includes(m.id);
      const unlocked = m.num === 1 || d.completedStory.includes(CFG.STORY_MISSIONS[m.num - 2].id) || done;
      const isRover = m.mode === 'ROVER';
      const row = document.createElement('div');
      row.className = 'loadout-row' + (done ? ' equipped' : (unlocked ? ' ready' : ''));
      if (!unlocked) row.style.opacity = '0.52';
      row.innerHTML = `
        <div class="item-swatch" style="border-color:${isRover ? '#00ffdd' : '#ff3355'};font-size:19px;">${isRover ? '🛞' : '🚀'}</div>
        <div class="loadout-body">
          <div class="loadout-title" style="color:${isRover ? '#00ffdd' : '#ffd447'}">${m.title} <span class="loadout-tag">${m.mode}</span></div>
          <div class="loadout-meta"><b>Objective:</b> ${m.objective}<br>${m.brief}</div>
        </div>
        <div class="loadout-act"></div>
      `;
      const btn = document.createElement('button');
      if (!unlocked) { btn.className = 'item-btn btn-locked'; btn.textContent = '🔒 LOCKED'; btn.disabled = true; }
      else {
        btn.className = done ? 'item-btn' : 'item-btn btn-claim';
        btn.textContent = done ? '↻ REPLAY' : `▶ PLAY (+${m.reward}✦)`;
        btn.onclick = () => {
          AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9);
          hideOverlay();
          lastStoryObj = m; lastLaunchMode = 'story'; if (onLaunchStoryCb) onLaunchStoryCb(m);
        };
      }
      row.querySelector('.loadout-act').appendChild(btn);
      list.appendChild(row);
    }
  }

  function renderHangar() {
    PREV.clearAll();
    const d = STORE.get(), rInfo = STORE.getRankInfo(); syncCredits();
    document.querySelectorAll('#hangar-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.htab === curHTab));
    const body = document.getElementById('hangar-body'); body.innerHTML = '';

    if (curHTab === 'classes') {
      for (const c of CFG.CLASSES) {
        const owned = d.ownedClasses.includes(c.id), eq = d.equippedClass === c.id, mast = STORE.getClassMastery(c.id);
        const wep = CFG.WEAPONS.find(w => w.id === c.startWeapon) || CFG.WEAPONS[0];
        const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
        const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 48; cv.height = 48; cv.style.borderColor = c.color;
        PREV.register(cv, 'weapon', c.startWeapon, c.color, wep.icon);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title" style="color:${c.color}">${c.name} <span class="loadout-tag">MAST LV.${mast.lv}</span></div><div class="loadout-meta"><b>Passive:</b> ${c.passive}<br><b>${window.NV_TOUCH.on ? 'SKILL' : '[E]'} (${c.activeCd}s):</b> ${c.activeName} — ${c.activeDesc}</div>`;
        const act = document.createElement('div'); act.className = 'loadout-act';
        const btn = document.createElement('button');
        if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ ACTIVE'; btn.disabled = true; }
        else if (owned) { btn.className = 'item-btn'; btn.textContent = 'SELECT'; btn.onclick = () => { d.equippedClass = c.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderHangar(); }; }
        else { btn.className = 'item-btn' + (d.credits >= c.cost ? '' : ' btn-locked'); btn.textContent = `${c.cost} ✦`; btn.disabled = d.credits < c.cost; btn.onclick = () => { d.credits -= c.cost; d.ownedClasses.push(c.id); d.equippedClass = c.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderHangar(); }; }
        act.appendChild(btn); row.appendChild(cv); row.appendChild(inf); row.appendChild(act); body.appendChild(row);
      }
    } else if (curHTab === 'vehicles') {
      for (const v of CFG.VEHICLES) {
        const owned = d.ownedVehicles.includes(v.id), eq = d.equippedVehicle === v.id;
        const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
        const sw = document.createElement('div'); sw.className = 'item-swatch';
        const cv = document.createElement('canvas'); cv.width = 40; cv.height = 40;
        const g = cv.getContext('2d'), img = SPR.getSprite(v.sprite);
        const nw = img.naturalWidth || img.width || 40, nh = img.naturalHeight || img.height || 40;
        g.imageSmoothingEnabled = nw > 96; const sc = Math.min(34 / nw, 34 / nh);
        g.drawImage(img, (40 - nw * sc) / 2, (40 - nh * sc) / 2, nw * sc, nh * sc); sw.appendChild(cv);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title">${v.name} <span class="loadout-tag">HP:${v.hp} SHD:${v.shield}</span></div><div class="loadout-meta">${v.trait}</div>`;
        const act = document.createElement('div'); act.className = 'loadout-act';
        const btn = document.createElement('button');
        if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ ACTIVE'; btn.disabled = true; }
        else if (owned) { btn.className = 'item-btn'; btn.textContent = 'SELECT'; btn.onclick = () => { d.equippedVehicle = v.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderHangar(); }; }
        else { btn.className = 'item-btn' + (d.credits >= v.cost ? '' : ' btn-locked'); btn.textContent = `${v.cost} ✦`; btn.disabled = d.credits < v.cost; btn.onclick = () => { d.credits -= v.cost; d.ownedVehicles.push(v.id); d.equippedVehicle = v.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderHangar(); }; }
        act.appendChild(btn); row.appendChild(sw); row.appendChild(inf); row.appendChild(act); body.appendChild(row);
      }
    } else if (curHTab === 'rovers') {
      for (const r of CFG.ROVERS) {
        const owned = d.ownedRovers.includes(r.id), eq = d.equippedRover === r.id;
        const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
        const sw = document.createElement('div'); sw.className = 'item-swatch';
        const cv = document.createElement('canvas'); cv.width = 42; cv.height = 36;
        const g = cv.getContext('2d'), img = SPR.getSprite(r.sprite); g.imageSmoothingEnabled = false;
        g.drawImage(img, 2, 4, 38, 26); sw.appendChild(cv);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title" style="color:${r.color}">${r.name} <span class="loadout-tag">HP:${r.hp} [${r.startWep}]</span></div><div class="loadout-meta">${r.trait}</div>`;
        const act = document.createElement('div'); act.className = 'loadout-act';
        const btn = document.createElement('button');
        if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ ACTIVE'; btn.disabled = true; }
        else if (owned) { btn.className = 'item-btn'; btn.textContent = 'SELECT'; btn.onclick = () => { d.equippedRover = r.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderHangar(); }; }
        else { btn.className = 'item-btn' + (d.credits >= r.cost ? '' : ' btn-locked'); btn.textContent = `${r.cost} ✦`; btn.disabled = d.credits < r.cost; btn.onclick = () => { d.credits -= r.cost; d.ownedRovers.push(r.id); d.equippedRover = r.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderHangar(); }; }
        act.appendChild(btn); row.appendChild(sw); row.appendChild(inf); row.appendChild(act); body.appendChild(row);
      }
    } else if (curHTab === 'skins') {
      for (const s of CFG.COSMETICS.skins) {
        const owned = d.owned.skins.includes(s.id), eq = d.equipped.skins === s.id, rLock = s.minRank && rInfo.rankNum < s.minRank && !owned;
        const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
        const sw = document.createElement('div'); sw.className = 'item-swatch';
        const cv = document.createElement('canvas'); cv.width = 40; cv.height = 40;
        const g = cv.getContext('2d'), img = SPR.getActiveShipSprite(s, getActiveVehicle());
        const nw = img.naturalWidth || img.width || 40, nh = img.naturalHeight || img.height || 40;
        g.imageSmoothingEnabled = nw > 96; const sc = Math.min(34 / nw, 34 / nh);
        g.drawImage(img, (40 - nw * sc) / 2, (40 - nh * sc) / 2, nw * sc, nh * sc); sw.appendChild(cv);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title">${s.name}</div><div class="loadout-meta">${s.desc}</div>`;
        const act = document.createElement('div'); act.className = 'loadout-act';
        const btn = document.createElement('button');
        if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ EQUIPPED'; btn.disabled = true; }
        else if (owned) { btn.className = 'item-btn'; btn.textContent = 'EQUIP'; btn.onclick = () => { d.equipped.skins = s.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderHangar(); }; }
        else if (rLock) { btn.className = 'item-btn btn-locked'; btn.textContent = `RANK ${s.minRank}`; btn.disabled = true; }
        else { btn.className = 'item-btn' + (d.credits >= s.cost ? '' : ' btn-locked'); btn.textContent = `${s.cost} ✦`; btn.disabled = d.credits < s.cost; btn.onclick = () => { d.credits -= s.cost; d.owned.skins.push(s.id); d.equipped.skins = s.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderHangar(); }; }
        act.appendChild(btn); row.appendChild(sw); row.appendChild(inf); row.appendChild(act); body.appendChild(row);
      }
    } else {
      for (const [cat, label] of [['lasers', 'LASER STYLE'], ['trails', 'ENGINE TRAIL'], ['explosions', 'KILL EXPLOSION FX']]) {
        const hdr = document.createElement('div'); hdr.className = 'section-label'; hdr.style.marginTop = '4px'; hdr.textContent = label; body.appendChild(hdr);
        for (const item of CFG.COSMETICS[cat]) {
          const owned = d.owned[cat].includes(item.id), eq = d.equipped[cat] === item.id;
          const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
          const sw = document.createElement('div'); sw.className = 'item-swatch';
          if (cat === 'lasers') sw.innerHTML = `<div style="width:8px;height:26px;border-radius:4px;background:${item.outer === 'PRISM' ? 'linear-gradient(#38e8ff,#ff44ee,#ffe44d)' : item.outer}"></div>`;
          else if (cat === 'trails') sw.style.background = `radial-gradient(circle,${item.colors.join(',')})`;
          else sw.style.background = `conic-gradient(${(item.colors || ['#ff9922', '#ffe44d', '#ff305c']).join(',')})`;
          const inf = document.createElement('div'); inf.className = 'loadout-body';
          inf.innerHTML = `<div class="loadout-title">${item.name}</div><div class="loadout-meta">${item.desc}</div>`;
          const act = document.createElement('div'); act.className = 'loadout-act';
          const btn = document.createElement('button');
          if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ EQUIPPED'; btn.disabled = true; }
          else if (owned) { btn.className = 'item-btn'; btn.textContent = 'EQUIP'; btn.onclick = () => { d.equipped[cat] = item.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderHangar(); }; }
          else { btn.className = 'item-btn' + (d.credits >= item.cost ? '' : ' btn-locked'); btn.textContent = `${item.cost} ✦`; btn.disabled = d.credits < item.cost; btn.onclick = () => { d.credits -= item.cost; d.owned[cat].push(item.id); d.equipped[cat] = item.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderHangar(); }; }
          act.appendChild(btn); row.appendChild(sw); row.appendChild(inf); row.appendChild(act); body.appendChild(row);
        }
      }
    }
  }

  function renderMissions() {
    const d = STORE.get(); syncCredits();
    const ci = STORE.getClaimableInfo();
    const claimAllBtn = document.getElementById('btn-claim-all');
    claimAllBtn.disabled = ci.count === 0;
    claimAllBtn.textContent = ci.count > 0 ? `★ CLAIM ALL ${ci.count} READY REWARDS (+${ci.reward.toLocaleString()} ✦)` : 'NO REWARDS READY TO CLAIM YET';
    claimAllBtn.onclick = () => { const res = STORE.claimAllReady(); if (res.claimedCount > 0) { AUDIO.playSfx('synergy', 1.0); renderMissions(); } };

    document.querySelectorAll('#mission-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.mtab === curMTab));
    const list = document.getElementById('missions-list'); list.innerHTML = '';

    if (curMTab === 'bounties') {
      for (const b of d.bounties) {
        const cur = Math.min(b.goalDelta, Math.max(0, (d.stats[b.stat] || 0) - b.startVal));
        const ready = cur >= b.goalDelta, pct = Math.min(100, (cur / b.goalDelta) * 100);
        const row = document.createElement('div'); row.className = 'loadout-row' + (ready ? ' ready' : '');
        row.innerHTML = `<div class="loadout-body"><div class="loadout-title">∞ ${b.title} <span class="loadout-tag">${cur}/${b.goalDelta}</span></div><div class="loadout-meta">${b.desc}</div><div class="m-prog-wrap"><div class="m-prog-fill" style="width:${pct}%"></div></div></div><div class="loadout-act"></div>`;
        const btn = document.createElement('button');
        btn.className = ready ? 'item-btn btn-claim' : 'item-btn btn-locked'; btn.textContent = ready ? `CLAIM +${b.reward}✦` : `+${b.reward} ✦`; btn.disabled = !ready;
        btn.onclick = () => { STORE.claimBounty(b.uid); AUDIO.playSfx('victory', 0.95); renderMissions(); };
        row.querySelector('.loadout-act').appendChild(btn); list.appendChild(row);
      }
    } else {
      for (const m of CFG.MISSIONS) {
        const cur = Math.min(m.goal, d.stats[m.stat] || 0), claimed = d.claimedMissions.includes(m.id), ready = !claimed && cur >= m.goal;
        const pct = Math.min(100, (cur / m.goal) * 100);
        const row = document.createElement('div'); row.className = 'loadout-row' + (ready ? ' ready' : '');
        if (claimed) row.style.opacity = '0.52';
        row.innerHTML = `<div class="loadout-body"><div class="loadout-title">${m.title} <span class="loadout-tag">${cur}/${m.goal}</span></div><div class="loadout-meta">${m.desc}</div><div class="m-prog-wrap"><div class="m-prog-fill" style="width:${pct}%"></div></div></div><div class="loadout-act"></div>`;
        const btn = document.createElement('button');
        if (claimed) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ CLAIMED'; btn.disabled = true; }
        else if (ready) { btn.className = 'item-btn btn-claim'; btn.textContent = `CLAIM +${m.reward}✦`; btn.onclick = () => { d.claimedMissions.push(m.id); STORE.addCredits(m.reward); STORE.save(); AUDIO.playSfx('victory', 0.95); renderMissions(); }; }
        else { btn.className = 'item-btn btn-locked'; btn.textContent = `+${m.reward} ✦`; btn.disabled = true; }
        row.querySelector('.loadout-act').appendChild(btn); list.appendChild(row);
      }
    }
  }

  function renderCodex() {
    const d = STORE.get();
    document.querySelectorAll('#codex-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ctab === curCTab));
    const list = document.getElementById('codex-list'); list.innerHTML = '';

    if (curCTab === 'treasures') {
      document.getElementById('codex-count').textContent = `${(d.ownedTreasures || []).length}/${CFG.TREASURES.length} ARTIFACTS`;
      for (const tr of CFG.TREASURES) {
        const own = (d.ownedTreasures || []).includes(tr.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (own ? ' equipped' : '');
        if (!own) row.style.opacity = '0.55';
        row.innerHTML = `<div class="item-swatch" style="border-color:${tr.color};font-size:19px;color:${tr.color}">${own ? '💎' : '🔒'}</div><div class="loadout-body"><div class="loadout-title" style="color:${tr.color}">${tr.name} <span class="loadout-tag">${tr.galaxy.toUpperCase()}</span></div><div class="loadout-meta"><b>Permanent Buff:</b> ${tr.bonus}</div></div>`;
        list.appendChild(row);
      }
    } else if (curCTab === 'boss_vault') {
      document.getElementById('codex-count').textContent = `${d.unlockedBossRelics.length}/${CFG.BOSS_RELICS.length} TROPHIES`;
      for (const br of CFG.BOSS_RELICS) {
        const own = d.unlockedBossRelics.includes(br.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (own ? ' keystone' : '');
        if (!own) row.style.opacity = '0.55';
        row.innerHTML = `<div class="item-swatch" style="border-color:${br.color};font-size:19px;color:${br.color}">${own ? '🏆' : '🔒'}</div><div class="loadout-body"><div class="loadout-title" style="color:${br.color}">${br.name} <span class="loadout-tag">${br.bossId}</span></div><div class="loadout-meta">${br.desc}</div></div>`;
        list.appendChild(row);
      }
    } else if (curCTab === 'powerups') {
      document.getElementById('codex-count').textContent = `${d.discovered.powerups.length}/${CFG.POWERUPS.length}`;
      for (const p of CFG.POWERUPS) {
        const seen = d.discovered.powerups.includes(p.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' equipped' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${p.color};font-size:17px;color:${p.color}">${p.icon}</div><div class="loadout-body"><div class="loadout-title" style="color:${p.color}">${p.name} <span class="loadout-tag">${p.category}</span></div><div class="loadout-meta">${p.desc}</div></div>`;
        list.appendChild(row);
      }
    } else if (curCTab === 'relics') {
      document.getElementById('codex-count').textContent = `${d.discovered.relics.length}/${CFG.RELICS.length}`;
      for (const r of CFG.RELICS) {
        const seen = d.discovered.relics.includes(r.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' equipped' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${r.color};font-size:17px;color:${r.color}">◆</div><div class="loadout-body"><div class="loadout-title" style="color:${r.color}">${r.name} <span class="loadout-tag">${r.rarity}</span></div><div class="loadout-meta">${r.desc}</div></div>`;
        list.appendChild(row);
      }
    } else {
      document.getElementById('codex-count').textContent = `${d.discovered.synergies.length}/${CFG.SYNERGIES.length}`;
      for (const s of CFG.SYNERGIES) {
        const seen = d.discovered.synergies.includes(s.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' keystone' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${s.color};font-size:17px;color:${s.color}">⚡</div><div class="loadout-body"><div class="loadout-title" style="color:${s.color}">${s.name} <span class="loadout-tag">${s.req.join(' + ').toUpperCase()}</span></div><div class="loadout-meta">${s.desc}</div></div>`;
        list.appendChild(row);
      }
    }
  }

  function renderSettings() {
    const d = STORE.get(), s = d.settings;
    const rM = document.getElementById('rng-master'), rB = document.getElementById('rng-bgm'), rS = document.getElementById('rng-sfx');
    rM.value = Math.round((s.masterVol ?? 1) * 100); document.getElementById('lbl-master').textContent = rM.value + '%';
    rB.value = Math.round((s.bgmVol ?? 0.45) * 100); document.getElementById('lbl-bgm').textContent = rB.value + '%';
    rS.value = Math.round((s.sfxVol ?? 0.85) * 100); document.getElementById('lbl-sfx').textContent = rS.value + '%';

    const pushAudio = () => {
      s.masterVol = rM.value / 100; s.bgmVol = rB.value / 100; s.sfxVol = rS.value / 100;
      document.getElementById('lbl-master').textContent = rM.value + '%';
      document.getElementById('lbl-bgm').textContent = rB.value + '%';
      document.getElementById('lbl-sfx').textContent = rS.value + '%';
      AUDIO.syncSettings(s); STORE.save();
    };
    rM.oninput = pushAudio; rB.oninput = pushAudio; rS.oninput = pushAudio;

    const selGfx = document.getElementById('sel-gfx'); selGfx.value = String(s.gfxMode || 0);
    const selShake = document.getElementById('sel-shake'); selShake.value = String(s.shakeMult ?? 1);
    const chkCrt = document.getElementById('chk-crt'); chkCrt.checked = s.crtOn !== false;
    const chkFps = document.getElementById('chk-fps'); chkFps.checked = !!s.showFps;
    const chkPop = document.getElementById('chk-popups'); chkPop.checked = s.showPopups !== false;
    const chkSkip = document.getElementById('chk-skip-cs'); chkSkip.checked = !!s.skipSeenCutscenes;
    const chkPure = document.getElementById('chk-pure'); chkPure.checked = !!d.pureMode;

    const applySet = () => {
      s.gfxMode = Number(selGfx.value); s.shakeMult = Number(selShake.value);
      s.crtOn = chkCrt.checked; s.showFps = chkFps.checked; s.showPopups = chkPop.checked;
      s.skipSeenCutscenes = chkSkip.checked; d.pureMode = chkPure.checked;
      STORE.save(); if (onSettingsChangedCb) onSettingsChangedCb();
    };
    selGfx.onchange = applySet; selShake.onchange = applySet; chkCrt.onchange = applySet;
    chkFps.onchange = applySet; chkPop.onchange = applySet; chkSkip.onchange = applySet; chkPure.onchange = applySet;

    const lm = CFG.LOADED_MODS || [], enMods = lm.filter(m => m.enabled);
    const lmEl = document.getElementById('lbl-loaded-mods');
    if (lmEl) lmEl.textContent = enMods.length ? `Active Mods (${enMods.length}): ${enMods.map(m => m.name).join(', ')}` : `Custom Mods Loaded: 0 (Drop packs in custom/mods/)`;
    document.getElementById('lbl-save-path').textContent = 'Save File: ' + (window.__SAVE_PATH__ || 'LocalStorage');
    const rstBtn = document.getElementById('btn-reset-save'); rstBtn.textContent = '⚠ RESET ALL PROGRESS';
    rstBtn.onclick = () => {
      if (!resetArmed) { resetArmed = true; rstBtn.textContent = '⚠ CLICK AGAIN TO WIPE SAVE!'; AUDIO.playSfx('boss_warn', 0.6); }
      else { STORE.resetAll(); AUDIO.syncSettings(STORE.get().settings); if (onSettingsChangedCb) onSettingsChangedCb(); resetArmed = false; showScreen('home'); }
    };
  }

  // IN-APP BUG REPORTER

  // ---------------- HOME: campaign hero panel, live mode tiles, daily gauntlet ----------------
  const MODE_META = { ORBITAL: ['🚀 ORBITAL', '#ff3355'], ROVER: ['🛞 ROVER', '#00ffdd'], LABYRINTH: ['🟡 LABYRINTH', '#ffe038'], SUBTERRA: ['⛏ SUBTERRA', '#ff7a1a'], DRIFT: ['🏎 DRIFT', '#ff44ee'], CROSSING: ['🚸 CROSSING', '#44ff99'] };
  function renderHomeHero() {
    const lv = CAMP.getNext(), rm = lv ? CAMP.getRoleMeta(lv.role) : null, all = CFG.CAMPAIGN_ECHOES.levels.length, done = (STORE.get().campaignEchoesDone || []).length;
    document.getElementById('hero-next').textContent = done >= all ? 'WAR WON — REPLAY FOR STARS' : (done ? 'CONTINUE' : 'BEGIN') + ': ' + (lv ? lv.title : ''); document.getElementById('hero-sub').textContent = lv ? `${rm.name} vs ${lv.bossName}` : '';
    document.getElementById('hero-fill').style.width = `${done / Math.max(1, all) * 100}%`;
    const dy = DIR.daily(), b = document.getElementById('btn-daily'); b.innerHTML = `<b style="color:#ffd447">◆ DAILY GAUNTLET</b> &nbsp;${MODE_META[dy.mode][0]} × <span style="color:${dy.cond.color}">${dy.cond.icon} ${dy.cond.name}</span> &nbsp;<span class="loadout-tag">${dy.done ? '✓ DONE TODAY' : 'RANK B: +' + dy.reward + '✦'}</span>`;
    const p = DIR.partner(); document.getElementById('home-link-lbl').textContent = `SQUAD LINK: ${DIR.LINKS[p].who.replace('THE ', '')}`;
  }
  // Tiny live scenes so each mode sells itself
  function drawTile(cv, m, t) {
    const g = cv.getContext('2d'), w = 100, h = 62; g.setTransform(2, 0, 0, 2, 0, 0); g.imageSmoothingEnabled = false; const S = (k, x, y, sw, sh) => { const i = SPR.getSprite(k), iw = i.naturalWidth || i.width, ih = i.naturalHeight || i.height, s = Math.min(sw / iw, sh / ih); g.drawImage(i, x - iw * s / 2, y - ih * s / 2, iw * s, ih * s); };
    if (m === 'ORBITAL') { g.fillStyle = '#07061a'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fb4ff'; for (let i = 0; i < 18; i++) g.fillRect((i * 37) % w, (i * 23 + t * (20 + i % 3 * 18)) % h, 1.5, 1.5); for (let i = 0; i < 4; i++) S(['enemies/void_eye', 'enemies/cinder_wasp'][i % 2], 20 + i * 20 + Math.sin(t * 2) * 6, 12 + (i % 2) * 5, 14, 12); const x = 50 + Math.sin(t * 1.6) * 26; g.fillStyle = '#38e8ff'; for (let k = 0; k < 3; k++) g.fillRect(x - 1, 44 - ((t * 70 + k * 14) % 40), 2, 6); S('ships/x2_fighter', x, 50, 20, 18); }
    else if (m === 'ROVER') { g.fillStyle = '#1a0b10'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a151a'; for (let i = 0; i < 6; i++) { const x = ((i * 26 - t * 12) % 156 + 156) % 156 - 26; g.beginPath(); g.moveTo(x, 48); g.lineTo(x + 18, 24 + i % 3 * 5); g.lineTo(x + 36, 48); g.fill(); } g.fillStyle = '#ff6622'; g.fillRect(0, 48, w, 2); g.fillStyle = '#2a1014'; g.fillRect(0, 50, w, 12); S('rovers/rov_goliath', 26, 42 - Math.abs(Math.sin(t * 2.4)) * 9, 28, 18); g.fillStyle = '#ffe44d'; for (let k = 0; k < 3; k++) g.fillRect(42 + (t * 60 + k * 14) % 38, 38, 5, 2); S('rovers/boss_ignis', 86, 38 + Math.sin(t * 5), 24, 26); }
    else if (m === 'LABYRINTH') { g.fillStyle = '#040514'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b78ff'; g.lineWidth = 2; g.strokeRect(5, 5, 90, 14); g.strokeRect(5, 43, 90, 14); const k = (t * 0.32) % 1, x = -10 + k * 125; g.fillStyle = '#ffe89a'; for (let i = 8; i < 98; i += 9) if (i > x + 4) g.fillRect(i, 30, 2.5, 2.5); g.fillStyle = '#ffe038'; const mo = 0.15 + Math.abs(Math.sin(t * 12)) * 0.55; g.beginPath(); g.moveTo(x, 31); g.arc(x, 31, 8, mo, 6.283 - mo); g.fill(); S('labyrinth/ghost_red', x - 24, 31, 15, 15); S('labyrinth/ghost_cyan', x - 41, 31, 15, 15); }
    else if (m === 'SUBTERRA') { g.fillStyle = '#4a2018'; g.fillRect(0, 0, w, h); g.fillStyle = '#3b1815'; g.fillRect(0, 34, w, 28); const x = (t * 20) % 130 - 12; g.fillStyle = '#0f0506'; g.fillRect(0, 22, Math.max(0, x), 17); [['#00ffdd', 22, 10], ['#ffd447', 58, 50], ['#ff44ee', 84, 12]].forEach(([c, a, b]) => { g.fillStyle = c; g.globalAlpha = 0.65 + 0.35 * Math.sin(t * 4 + a); g.beginPath(); g.moveTo(a, b - 5); g.lineTo(a + 4, b); g.lineTo(a, b + 5); g.lineTo(a - 4, b); g.fill(); g.globalAlpha = 1; }); S('subterra/rig_mole', x, 30 + Math.sin(t * 40) * 0.5, 22, 16); S('subterra/burrower', x - 34, 31, 13, 12); }
    else if (m === 'CROSSING') { for (let r = 0; r < 4; r++) { g.fillStyle = r === 3 ? '#3a3458' : r === 1 ? '#163a66' : '#1a1830'; g.fillRect(0, r * 16, w, 16); } g.fillStyle = '#8a5a34'; for (let i = 0; i < 3; i++) g.fillRect((t * 14 + i * 48) % 144 - 30, 19, 30, 11); for (const [y, v, c] of [[3, -26, '#ff3b5c'], [35, 32, '#ffd447']]) for (let i = 0; i < 2; i++) { const x = ((t * v + i * 70) % 140 + 140) % 140 - 22; g.fillStyle = c; g.fillRect(x, y, 20, 10); g.fillStyle = '#bfe8ff'; g.fillRect(x + (v > 0 ? 13 : 4), y + 1, 3, 8); } const lx = 64 + Math.sin(t * 1.2) * 16; for (let i = 4; i > 0; i--) { const x = lx - i * 9, y = 55 - Math.abs(Math.sin(t * 7 + i)) * 3; g.fillStyle = ['#ff5a7a', '#38a8ff', '#ffd447', '#c070ff'][i - 1]; g.fillRect(x - 2.5, y - 2, 5, 6); g.fillStyle = '#ffd9b0'; g.fillRect(x - 2, y - 6, 4, 4); } S('crossing/kit_courier', lx, 52 - Math.abs(Math.sin(t * 7)) * 3, 14, 16); }
    else { g.fillStyle = '#3a0d5c'; g.fillRect(0, 0, w, 28); g.fillStyle = '#ffb347'; g.beginPath(); g.arc(50, 28, 13, Math.PI, 0); g.fill(); g.fillStyle = '#12082e'; g.fillRect(0, 28, w, 34); g.fillStyle = '#1a1636'; g.beginPath(); g.moveTo(46, 28); g.lineTo(54, 28); g.lineTo(92, 62); g.lineTo(8, 62); g.fill(); for (let i = 0; i < 6; i++) { const k = ((t * 1.3 + i / 6) % 1), y = 28 + k * k * 34, q = k * k; g.fillStyle = i % 2 ? '#ff2dbe' : '#00ffdd'; g.fillRect(50 - 5 - q * 38, y, 2 + q * 5, 1 + q * 4); g.fillRect(50 + 4 + q * 36, y, 2 + q * 5, 1 + q * 4); } S('drift/car_comet', 50 + Math.sin(t * 1.4) * 16, 52, 28, 17); }
  }
  let tileT = 0;
  function tickTiles(dt) { tileT += dt; document.querySelectorAll('.mode-tile canvas').forEach(c => drawTile(c, c.dataset.mode, tileT)); const cv = document.getElementById('hero-canvas'), g = cv.getContext('2d'), w = 250, h = 76; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h); g.imageSmoothingEnabled = false; const lv = CAMP.getNext(); ['pilot', 'soldier', 'hacker', 'miner', 'driver'].forEach((id, i) => { const on = lv && lv.role === id, y = 40 + Math.sin(tileT * 2.2 + i * 0.8) * 2.5 - (on ? 5 : 0), z = on ? 50 : 38; g.globalAlpha = on ? 1 : 0.8; g.drawImage(SPR.getSprite(`portraits/${id}${(tileT + i * 0.9) % 3.6 > 3.45 ? '_blink' : (on ? '_happy' : '')}`), 27 + i * 49 - z / 2, y - z / 2, z, z); }); g.globalAlpha = 1; }

  // SQUAD LINK picker
  function renderLink() {
    const box = document.getElementById('link-list'), d = STORE.get(); box.innerHTML = '';
    for (const [id, L] of Object.entries(DIR.LINKS)) {
      const open = DIR.unlocked(id), on = d.squadLink === id, lv = DIR.bondLv(id), src = CFG.CAMPAIGN_ECHOES.levels.find(l => l.id === L.after), row = document.createElement('div'); row.className = 'loadout-row' + (on ? ' equipped' : ''); if (!open) row.style.opacity = '0.55';
      row.innerHTML = `<div class="item-swatch" style="border-color:${L.color}"><canvas width="84" height="84" style="width:42px;height:42px;"></canvas></div><div class="loadout-body"><div class="loadout-title" style="color:${L.color}">${L.who} <span class="loadout-tag">BOND ${lv}/5</span></div><div class="loadout-meta"><b>${L.name}:</b> ${L.desc}${open ? (lv > 1 ? ` Bond bonus +${(lv - 1) * 15}%.` : '') : `<br>Clear ${src ? src.title : ''} to unlock.`}</div></div><div class="loadout-act"></div>`;
      const g = row.querySelector('canvas').getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(SPR.getSprite(`portraits/${id}${on ? '_happy' : ''}`), 0, 0, 84, 84);
      const b = document.createElement('button'); b.className = 'item-btn' + (on ? ' btn-equipped' : (open ? '' : ' btn-locked')); b.textContent = on ? '✓ LINKED' : (open ? 'LINK' : '🔒'); b.disabled = on || !open; b.onclick = () => { d.squadLink = id; STORE.save(); AUDIO.playSfx('assist', 0.7); renderLink(); }; row.querySelector('.loadout-act').appendChild(b); box.appendChild(row);
    }
  }
  function launchMode(modeId) { lastLaunchMode = modeId.toLowerCase(); lastStoryObj = null; AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); launch[lastLaunchMode](); }

  // LAUNCHPADS: one renderer for rigs, cars and kits
  const GARAGE = {
    subterra: { list: () => CFG.SUBTERRA.rigs, owned: 'ownedRigs', eq: 'equippedRig', box: 'rig-list', tag: r => `HP:${r.hp} DRILL:${r.drill.toFixed(2)}` },
    drift:    { list: () => CFG.DRIFT.cars,    owned: 'ownedCars', eq: 'equippedCar', box: 'car-list', tag: c => `HP:${c.hp} SPD:${c.speed.toFixed(2)} GRIP:${c.grip.toFixed(2)}` },
    crossing: { list: () => CFG.CROSSING.kits, owned: 'ownedKits', eq: 'equippedKit', box: 'kit-list', tag: k => `HP:${k.hp} LINE:${7 + (k.fx.crLine || 0)}` }
  };
  function renderGarage(kind) {
    const G = GARAGE[kind], d = STORE.get(); syncCredits();
    const box = document.getElementById(G.box); box.innerHTML = '';
    for (const it of G.list()) {
      const owned = d[G.owned].includes(it.id), eq = d[G.eq] === it.id;
      const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
      const sw = document.createElement('div'); sw.className = 'item-swatch'; sw.style.borderColor = it.color;
      const cv = document.createElement('canvas'); cv.width = 42; cv.height = 34; const g = cv.getContext('2d'), img = SPR.getSprite(it.sprite); g.imageSmoothingEnabled = false;
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, sc = Math.min(40 / iw, 32 / ih); g.drawImage(img, (42 - iw * sc) / 2, (34 - ih * sc) / 2, iw * sc, ih * sc); sw.appendChild(cv);
      const inf = document.createElement('div'); inf.className = 'loadout-body';
      inf.innerHTML = `<div class="loadout-title" style="color:${it.color}">${it.name} <span class="loadout-tag">${G.tag(it)}</span></div><div class="loadout-meta">${it.trait}</div>`;
      const act = document.createElement('div'); act.className = 'loadout-act'; const btn = document.createElement('button');
      if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ ACTIVE'; btn.disabled = true; }
      else if (owned) { btn.className = 'item-btn'; btn.textContent = 'SELECT'; btn.onclick = () => { d[G.eq] = it.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderGarage(kind); }; }
      else { btn.className = 'item-btn' + (d.credits >= it.cost ? '' : ' btn-locked'); btn.textContent = `${it.cost} ✦`; btn.disabled = d.credits < it.cost; btn.onclick = () => { d.credits -= it.cost; d[G.owned].push(it.id); d[G.eq] = it.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderGarage(kind); }; }
      act.appendChild(btn); row.appendChild(sw); row.appendChild(inf); row.appendChild(act); box.appendChild(row);
    }
    if (kind === 'subterra') document.getElementById('gem-vault').innerHTML = window.NV_SUBTERRA.GEMS.map(gm => `<span class="build-pill" style="color:${gm.col};border-color:${gm.col}">♦ ${gm.name}: ${(d.gemVault || {})[gm.id] || 0}</span>`).join('');
  }

  // KEY REBINDING
  const BINDS = [['a', 'Move Left'], ['d', 'Move Right'], ['w', 'Up / Aim Up / Nitro'], ['s', 'Down / Brake'], [' ', 'Fire / Pressure Wave / Drift'], ['k', 'Rover Jump'], ['shift', 'Dash / Overclock / Nitro'], ['e', 'Skill / Sonar / EMP'], ['b', 'Bomb / Mortar / Rocket'], ['r', 'Squad Link Assist'], ['p', 'Pause']];
  const RESERVED = ['escape', 'enter', 'tab', 'f8', 'f9', 'meta', 'control', 'alt', '1', '2', '3', '4', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'q', 'j', 'i', 'l', 'z'];
  const keyName = (k) => k === ' ' ? 'SPACE' : k.toUpperCase();
  function renderControls() {
    const s = STORE.get().settings, box = document.getElementById('bind-list'); box.innerHTML = '';
    for (const [canon, label] of BINDS) {
      const row = document.createElement('div'); row.className = 'set-row'; const btn = document.createElement('button'); btn.className = 'item-btn'; btn.style.width = '118px';
      btn.textContent = capturing === canon ? 'PRESS A KEY…' : keyName(s.keyBinds[canon] || canon);
      btn.onclick = () => { btn.blur(); capturing = canon; renderControls(); };
      row.innerHTML = `<span>${label}</span>`; row.appendChild(btn); box.appendChild(row);
    }
    const ch = document.getElementById('chk-split-jump'); ch.checked = !!s.roverSplitJump; ch.onchange = () => { s.roverSplitJump = ch.checked; STORE.save(); };
    const gp = document.getElementById('chk-gamepad'); gp.checked = s.gamepadOn !== false; gp.onchange = () => { s.gamepadOn = gp.checked; STORE.save(); };
    document.getElementById('btn-bind-reset').onclick = () => { s.keyBinds = {}; capturing = null; STORE.save(); AUDIO.playSfx('coin', 0.6); renderControls(); };
  }
  function captureKey(raw) {
    const msg = document.getElementById('bind-msg'), s = STORE.get().settings, canon = capturing;
    if (raw === 'escape') { capturing = null; msg.textContent = ''; renderControls(); return; }
    if (RESERVED.includes(raw)) { msg.textContent = `${keyName(raw)} is reserved. Pick another key, or ESC to cancel.`; return; }
    const clash = BINDS.find(([c]) => c !== canon && (s.keyBinds[c] || c) === raw);
    if (clash) { s.keyBinds[clash[0]] = s.keyBinds[canon] || canon; msg.textContent = `Swapped with ${clash[1]}.`; } else msg.textContent = '';
    s.keyBinds[canon] = raw;
    for (const c of Object.keys(s.keyBinds)) if (s.keyBinds[c] === c) delete s.keyBinds[c];
    capturing = null; STORE.save(); AUDIO.playSfx('buy', 0.7); renderControls();
  }

  // MOD MANAGER
  function renderMods() {
    const s = STORE.get().settings, box = document.getElementById('mods-list'); box.innerHTML = '';
    const mods = CFG.LOADED_MODS || [];
    if (!mods.length) box.innerHTML = '<div class="story-banner">No mod packs found. Drop a pack folder into <b>custom/mods/</b>, then reload.</div>';
    const text = (tag, cls, str) => { const el = document.createElement(tag); el.className = cls; el.textContent = str; return el; };
    mods.forEach((m, i) => {
      const off = s.disabledMods.includes(m.id) || m.lockedOff, row = document.createElement('div'); row.className = 'loadout-row' + (off ? '' : ' equipped');
      const body = document.createElement('div'); body.className = 'loadout-body'; // mod text is untrusted: textContent only
      body.appendChild(text('div', 'loadout-title', `${i + 1}. ${m.name}  v${m.version}`)); body.appendChild(text('div', 'loadout-meta', `by ${m.author}${m.desc ? ' — ' + m.desc : ''}`));
      const act = document.createElement('div'); act.className = 'loadout-act'; const btn = document.createElement('button');
      btn.className = 'item-btn' + (off ? ' btn-locked' : ''); btn.textContent = m.lockedOff ? 'OFF (mod.json)' : (off ? 'ENABLE' : 'DISABLE'); btn.disabled = !!m.lockedOff;
      btn.onclick = () => { s.disabledMods = off ? s.disabledMods.filter(x => x !== m.id) : [...s.disabledMods, m.id]; STORE.save(); AUDIO.playSfx('coin', 0.6); document.getElementById('mods-msg').textContent = 'Reload to apply changes.'; renderMods(); };
      act.appendChild(btn); row.appendChild(body); row.appendChild(act); box.appendChild(row);
    });
  }

  // SAVE EXPORT / IMPORT
  let importArmed = false;
  function renderSaveCode() {
    const ta = document.getElementById('save-code'), msg = document.getElementById('save-code-msg'), imp = document.getElementById('btn-code-import');
    const say = (t, ok = true) => { msg.textContent = t; msg.style.color = ok ? '#44ff66' : '#ff6680'; };
    ta.value = ''; msg.textContent = ''; importArmed = false; imp.textContent = '⬆ LOAD THIS CODE';
    ta.oninput = () => { importArmed = false; imp.textContent = '⬆ LOAD THIS CODE'; };
    document.getElementById('btn-code-export').onclick = () => {
      ta.value = STORE.exportCode(); ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
      say(ok ? 'Copied! Paste this code into Nova Vanguard on another computer.' : 'Select the code above and copy it.');
    };
    imp.onclick = () => {
      const obj = STORE.parseCode(ta.value); if (!obj) { say('That is not a valid Nova Vanguard save code.', false); return; }
      if (!importArmed) { importArmed = true; imp.textContent = '⚠ CLICK AGAIN TO REPLACE SAVE'; say(`Code holds ${Number(obj.credits).toLocaleString()} ✦ and ${(obj.campaignEchoesDone || []).length} campaign missions. It will replace this save.`); return; }
      if (STORE.importCode(ta.value)) { AUDIO.syncSettings(STORE.get().settings); launch.settings(); AUDIO.playSfx('victory', 0.9); syncCredits(); renderSaveCode(); say('Save loaded.'); }
    };
  }

  function drawSubterraPreview(cv, phase, isBig) {
    if (!cv) return;
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;
    g.fillStyle = '#18101c'; g.fillRect(0, 0, w, h);
    // Geological dirt bands
    g.fillStyle = '#2d1c16'; g.fillRect(0, h * 0.18, w, h * 0.28);
    g.fillStyle = '#241432'; g.fillRect(0, h * 0.46, w, h * 0.30);
    g.fillStyle = '#120b24'; g.fillRect(0, h * 0.76, w, h * 0.24);
    // Carved glowing tunnel
    const cy = h * 0.54, digX = 18 + ((phase * (isBig ? 65 : 22)) % (w - 36));
    g.fillStyle = '#06040c'; g.fillRect(8, cy - (isBig ? 16 : 7), digX, isBig ? 32 : 14);
    // Embedded gems
    const gCols = ['#00ffdd', '#ff44ee', '#ffd447', '#7dff2b'];
    const cnt = isBig ? 7 : 3;
    for (let k = 0; k < cnt; k++) {
      const gx = (isBig ? 55 : 22) + k * (isBig ? 60 : 25), gy = (k % 2 === 0 ? h * 0.26 : h * 0.80);
      g.fillStyle = gCols[k % 4];
      const sz = isBig ? 5 : 2.5;
      g.fillRect(gx - sz, gy - sz, sz * 2, sz * 2);
    }
    // Drill head + sonar pulse
    const sr = (phase * (isBig ? 42 : 18)) % (isBig ? 40 : 18);
    g.strokeStyle = `rgba(0,255,221,${1 - sr / (isBig ? 40 : 18)})`; g.lineWidth = 1.6;
    g.beginPath(); g.arc(digX, cy, sr, -0.8, 0.8); g.stroke();
    g.fillStyle = '#ff9922'; g.fillRect(digX - (isBig ? 12 : 6), cy - (isBig ? 9 : 4), isBig ? 18 : 9, isBig ? 18 : 8);
    g.fillStyle = '#ffd447'; g.beginPath(); g.moveTo(digX + (isBig ? 6 : 3), cy - (isBig ? 7 : 3)); g.lineTo(digX + (isBig ? 18 : 9), cy); g.lineTo(digX + (isBig ? 6 : 3), cy + (isBig ? 7 : 3)); g.closePath(); g.fill();
  }

  function openBugReport(fromActiveRun = false) { bugReturnToRun = !!fromActiveRun; showScreen('bug'); }

  function renderBugReporter() {
    const extra = debugApi ? debugApi.getTelemetry() : {};
    document.getElementById('bug-diag').textContent = UPDATER.buildDiagnostics(extra);
    document.getElementById('btn-bug-copy').onclick = () => {
      const cat = document.getElementById('bug-cat').value;
      const title = document.getElementById('bug-title').value;
      const desc = document.getElementById('bug-desc').value;
      const full = `[${cat}] ${title}\n${desc}\n\n${UPDATER.buildDiagnostics(extra)}`;
      if (navigator.clipboard) navigator.clipboard.writeText(full).catch(() => {});
      document.getElementById('btn-bug-copy').textContent = '✓ COPIED!';
      setTimeout(() => { document.getElementById('btn-bug-copy').textContent = '📋 COPY REPORT'; }, 1800);
    };
    document.getElementById('btn-bug-submit').onclick = () => {
      const cat = document.getElementById('bug-cat').value;
      const title = document.getElementById('bug-title').value;
      const desc = document.getElementById('bug-desc').value;
      UPDATER.submitBugToGitHub(cat, title, desc, extra);
      AUDIO.playSfx('victory', 0.8);
    };
  }

  // IN-APP AUTO-UPDATER
  function renderUpdater() {
    const stEl = document.getElementById('upd-status');
    const notesEl = document.getElementById('upd-notes');
    const instBtn = document.getElementById('btn-upd-install');
    document.getElementById('upd-cur-tag').textContent = 'v' + UPDATER.CURRENT_VERSION;
    stEl.textContent = 'Contacting GitHub Releases API...';
    notesEl.textContent = ''; instBtn.disabled = true;

    const runCheck = () => {
      stEl.textContent = 'Checking Farmergamer34yt/nova-vanguard...';
      UPDATER.checkForUpdates().then(info => {
        if (!info.ok) {
          stEl.style.color = '#ff6680';
          stEl.textContent = `Could not reach GitHub (${info.error}).`;
          notesEl.textContent = 'Check your internet connection or visit https://github.com/Farmergamer34yt/nova-vanguard/releases';
          return;
        }
        if (info.hasUpdate) {
          stEl.style.color = '#44ff66';
          stEl.textContent = `★ UPDATE AVAILABLE: ${info.latest} (Current: ${info.current})`;
          notesEl.textContent = info.notes;
          instBtn.disabled = false;
          instBtn.textContent = `⬇ INSTALL ${info.latest} (${info.assetName})`;
          instBtn.onclick = () => {
            const res = UPDATER.triggerSelfUpdate(info.assetUrl);
            stEl.textContent = res === 'NATIVE_MAC_UPDATE' ? 'Downloading & swapping app bundle... App will relaunch!' : 'Opened release download in your browser!';
          };
          document.getElementById('badge-update').classList.add('show');
        } else {
          stEl.style.color = '#00ffdd';
          stEl.textContent = `✓ YOU ARE UP TO DATE! (${info.current} • Latest on GitHub: ${info.latest})`;
          notesEl.textContent = info.notes;
          instBtn.disabled = false;
          instBtn.textContent = '🌐 VIEW RELEASES PAGE';
          instBtn.onclick = () => UPDATER.openExternalUrl(info.htmlUrl);
        }
      });
    };
    document.getElementById('btn-upd-recheck').onclick = runCheck;
    runCheck();
  }

  // DEBUG SANDBOX (F9)
  function toggleDebug(forceOpen = null) {
    const open = forceOpen !== null ? forceOpen : !dbgOverlay.classList.contains('visible');
    dbgOverlay.classList.toggle('visible', open);
    if (open) renderDebug();
  }

  function renderDebug() {
    if (!debugApi) return;
    const body = document.getElementById('debug-body'); body.innerHTML = '';
    const st = debugApi.getState();
    const addSec = (lbl) => { const el = document.createElement('div'); el.className = 'section-label'; el.style.marginTop = '6px'; el.textContent = lbl; body.appendChild(el); };
    const addGrid = (btns) => {
      const g = document.createElement('div'); g.className = 'dbg-grid';
      for (const b of btns) { const el = document.createElement('button'); el.className = 'dbg-btn' + (b.on ? ' on' : ''); el.textContent = b.label; el.onclick = () => { b.fn(); AUDIO.playSfx('coin', 0.5); renderDebug(); }; g.appendChild(el); }
      body.appendChild(g);
    };

    addSec('SANDBOX TOOLS');
    addGrid([
      { label: st.godMode ? '🛡 GOD MODE: ON' : '🛡 GOD MODE: OFF', on: st.godMode, fn: () => debugApi.toggleGodMode() },
      { label: '💀 KILL ALL ENEMIES', fn: () => { debugApi.killAll(); toggleDebug(false); } },
      { label: '✦ +10,000 STARLIGHT', fn: () => { STORE.addCredits(10000); STORE.save(); syncCredits(); } },
      { label: '🔓 UNLOCK ALL CONTENT', fn: () => { STORE.unlockEverythingDebug(); syncCredits(); } },
      { label: '🛞 LAUNCH ROVER NOW', fn: () => { toggleDebug(false); hideOverlay(); if (onLaunchRoverCb) onLaunchRoverCb(); } },
      { label: '🟡 LAUNCH LABYRINTH', fn: () => { toggleDebug(false); hideOverlay(); if (onLaunchLabCb) onLaunchLabCb(); } },
      { label: '⚡ TRIGGER 4-CARD DRAFT', fn: () => { toggleDebug(false); debugApi.triggerDraft(); } },
      { label: '🛒 OPEN BLACK MARKET', fn: () => { toggleDebug(false); debugApi.openMerchant(); } },
      { label: '🎲 +5 RANDOM POWERS', fn: () => debugApi.grantRandomPowers(5) }
    ]);
    addSec('SUBTERRA, DRIFT & CROSSING BOSSES');
    addGrid([
      { label: '⛏ LAUNCH SUBTERRA', fn: () => { toggleDebug(false); hideOverlay(); launch.subterra(); } },
      { label: '🏎 LAUNCH DRIFT', fn: () => { toggleDebug(false); hideOverlay(); launch.drift(); } },
      { label: '🚸 LAUNCH CROSSING', fn: () => { toggleDebug(false); hideOverlay(); launch.crossing(); } },
      ...CFG.CROSSING.bosses.map((b, i) => ({ label: `🚸 ${b.name}`, fn: () => { toggleDebug(false); hideOverlay(); debugApi.spawnCrossBoss(b.id, i + 1); } })),
      ...CFG.SUBTERRA.bosses.map((b, i) => ({ label: `⛏ ${b.name}`, fn: () => { toggleDebug(false); hideOverlay(); debugApi.spawnSubBoss(b.id, i + 1); } })),
      ...CFG.DRIFT.bosses.map((b, i) => ({ label: `🏎 ${b.name}`, fn: () => { toggleDebug(false); hideOverlay(); debugApi.spawnDriftBoss(b.id, i + 1); } }))
    ]);
    addSec('JUMP TO LABYRINTH BOSS CHAMBER (FL.1–FL.7)');
    addGrid(((CFG.LABYRINTH && CFG.LABYRINTH.bosses) || []).map((b) => ({
      label: `FL.${b.floor} ${b.name.replace('THE ', '')}`,
      on: b.floor === 7,
      fn: () => { toggleDebug(false); hideOverlay(); debugApi.spawnLabBoss(b.floor); }
    })));
    addSec('SPAWN ANY ORBITAL BOSS (#1–#11 ASTRAL ECLIPSE)');
    addGrid(CFG.BOSSES.map((b, idx) => ({ label: `#${b.index} ${b.name.split(' ')[0]}`, on: b.isSuperFinal, fn: () => { toggleDebug(false); debugApi.spawnBoss(idx); } })));
  }

  function showDraft(title, build, choices, onPick, onReroll, onBanish) {
    PREV.clearAll();
    draftChoices = choices; onDraftPickCb = onPick; onDraftRerollCb = onReroll; onDraftBanishCb = onBanish; banishArmed = false;
    document.getElementById('draft-title').textContent = title;
    const bar = document.getElementById('draft-build-bar'); bar.innerHTML = '';
    for (const pill of ROGUE.getBuildPills(build)) { const sp = document.createElement('span'); sp.className = 'build-pill' + (pill.isSyn ? ' syn' : ''); sp.textContent = pill.text; bar.appendChild(sp); }
    const wrap = document.getElementById('draft-cards'); wrap.innerHTML = '';
    choices.forEach((c, idx) => {
      const btn = document.createElement('button'); btn.className = `draft-card rarity-${c.rarity}`;
      const dw = document.createElement('div'); dw.className = 'draft-demo-wrap';
      const cv = document.createElement('canvas'); cv.style.borderColor = c.color; PREV.card(cv, c);
      const kp = document.createElement('div'); kp.className = 'draft-key-pill'; kp.style.color = c.color; kp.style.borderColor = c.color; kp.textContent = String(idx + 1);
      dw.appendChild(cv); dw.appendChild(kp);
      const bd = document.createElement('div'); bd.className = 'draft-card-body';
      bd.innerHTML = `<div class="draft-card-top"><span class="draft-card-name" style="color:${c.color}">${c.icon} ${c.name}</span><span class="draft-badge">${c.badge}</span></div><div class="draft-card-desc">${c.desc}</div>${c.synHint ? `<div class="draft-syn-tag">${c.synHint}</div>` : ''}`;
      btn.appendChild(dw); btn.appendChild(bd);
      btn.onclick = () => { if (banishArmed) { if (build.banishes > 0 && c.kind !== 'synergy' && onDraftBanishCb) onDraftBanishCb(c); } else pickDraftIndex(idx); };
      wrap.appendChild(btn);
    });
    const rr = document.getElementById('btn-draft-reroll'); rr.textContent = `🎲 REROLL (${build.rerolls})`; rr.disabled = build.rerolls <= 0; rr.onclick = () => { if (build.rerolls > 0 && onDraftRerollCb) onDraftRerollCb(); };
    const bn = document.getElementById('btn-draft-banish'); bn.textContent = `🚫 BANISH (${build.banishes})`; bn.disabled = build.banishes <= 0; bn.classList.remove('active');
    bn.onclick = () => { if (build.banishes <= 0) return; banishArmed = !banishArmed; bn.classList.toggle('active', banishArmed); document.querySelectorAll('.draft-card').forEach(el => el.classList.toggle('banish-armed', banishArmed)); };
    document.getElementById('draft-synergy-hint').textContent = `SYNERGIES: ${build.synergies.size}`;
    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === 'draft');
  }


  const DRAFT_SKIN = {
    LABYRINTH: { badge: 'MAZE POWER',  sub: 'Labyrinth', bar: '🟡 PROJECT LABYRINTH // MAZE VAULT', hint: 'MAZE VAULT REWARD' },
    SUBTERRA:  { badge: 'DRILL POWER', sub: 'Subterra',  bar: '⛏ PROJECT SUBTERRA // BURIED CACHE', hint: 'EXCAVATION REWARD' },
    DRIFT:     { badge: 'CAR MOD',     sub: 'Drift',     bar: '🏎 ARCADE DRIFT // ROADSIDE GARAGE', hint: 'HIGHWAY REWARD' },
    CROSSING:  { badge: 'STREET SKILL', sub: 'Crossing', bar: '🚸 THE CROSSING // CORNER SHOP', hint: 'STREET REWARD' }
  };
  const showLabyrinthDraft = (title, picks, onPick) => showModeDraft('LABYRINTH', title, picks, onPick);
  function showModeDraft(modeId, title, picks, onPick) {
    const skin = DRAFT_SKIN[modeId];
    PREV.clearAll();
    draftChoices = picks.map(p => ({ kind: 'lab', id: p.id, name: p.name, icon: p.icon, color: p.color, rarity: p.rarity, badge: skin.badge, desc: p.desc, raw: p }));
    onDraftPickCb = (chosen) => { if (onPick) onPick(chosen.raw || chosen); };
    onDraftRerollCb = null; onDraftBanishCb = null; banishArmed = false;

    document.getElementById('draft-title').textContent = title;
    document.getElementById('draft-sub').textContent = `Pick 1 ${skin.sub} Power-Up (${window.NV_TOUCH.on ? 'tap a card' : 'Click or press [1]–[3]'})`;
    document.getElementById('draft-build-bar').innerHTML = `<span class="build-pill syn">${skin.bar}</span>`;
    const wrap = document.getElementById('draft-cards'); wrap.innerHTML = '';
    draftChoices.forEach((c, idx) => {
      const btn = document.createElement('button'); btn.className = `draft-card rarity-${c.rarity}`;
      const dw = document.createElement('div'); dw.className = 'draft-demo-wrap';
      const cv = document.createElement('canvas'); cv.style.borderColor = c.color; PREV.card(cv, c);
      const kp = document.createElement('div'); kp.className = 'draft-key-pill'; kp.style.color = c.color; kp.style.borderColor = c.color; kp.textContent = String(idx + 1);
      dw.appendChild(cv); dw.appendChild(kp);
      const bd = document.createElement('div'); bd.className = 'draft-card-body';
      bd.innerHTML = `<div class="draft-card-top"><span class="draft-card-name" style="color:${c.color}">${c.icon} ${c.name}</span><span class="draft-badge">${c.badge}</span></div><div class="draft-card-desc">${c.desc}</div>`;
      btn.appendChild(dw); btn.appendChild(bd);
      btn.onclick = () => pickDraftIndex(idx);
      wrap.appendChild(btn);
    });
    document.getElementById('btn-draft-reroll').disabled = true;
    document.getElementById('btn-draft-banish').disabled = true;
    document.getElementById('draft-synergy-hint').textContent = skin.hint;
    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === 'draft');
  }

  function pickDraftIndex(idx) {
    if (!screens.draft.classList.contains('active') || !draftChoices[idx]) return;
    const chosen = draftChoices[idx]; draftChoices = []; hideOverlay();
    if (onDraftPickCb) onDraftPickCb(chosen);
  }

  function showEventScreen(title, sub, player, cards, showContinue, onContinue) {
    PREV.clearAll(); syncCredits();
    document.getElementById('event-title').textContent = title; document.getElementById('event-sub').textContent = sub;
    document.getElementById('ev-hp').textContent = `${player.lives}/${player.maxLives}`; document.getElementById('ev-shd').textContent = String(player.shieldHp);
    const body = document.getElementById('event-body'); body.innerHTML = '';
    for (const c of cards) {
      const row = document.createElement('div'); row.className = 'loadout-row';
      row.innerHTML = `<div class="item-swatch" style="border-color:${c.color};font-size:19px;color:${c.color}">${c.icon || '✦'}</div><div class="loadout-body"><div class="loadout-title" style="color:${c.color}">${c.name} ${c.badge ? `<span class="loadout-tag">${c.badge}</span>` : ''}</div><div class="loadout-meta">${c.desc}</div></div><div class="loadout-act"></div>`;
      const btn = document.createElement('button'); btn.className = c.disabled ? 'item-btn btn-locked' : 'item-btn'; btn.textContent = c.btnText || 'SELECT'; btn.disabled = !!c.disabled;
      btn.onclick = () => { if (c.onClick) c.onClick(); };
      row.querySelector('.loadout-act').appendChild(btn); body.appendChild(row);
    }
    const cont = document.getElementById('btn-event-continue'); cont.style.display = showContinue ? 'block' : 'none';
    cont.onclick = () => { hideOverlay(); if (onContinue) onContinue(); };
    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === 'event');
  }

  function showGameOver(summary) {
    if (summary.campaignLevel) { lastLaunchMode = 'campaign'; lastCampObj = summary.campaignLevel; } else if (lastLaunchMode !== 'story') lastLaunchMode = summary.isCrossing ? 'crossing' : summary.isSubterra ? 'subterra' : summary.isDrift ? 'drift' : summary.isLabyrinth ? 'labyrinth' : (summary.isRover ? 'rover' : 'orbital');
    document.getElementById('go-title').textContent = summary.victory ? (summary.isCrossing ? '★ EVERYONE HOME! ★' : summary.isSubterra ? '★ DIG SITE CLEARED! ★' : summary.isDrift ? '★ HIGHWAY CLEARED! ★' : summary.isLabyrinth ? '★ LABYRINTH CLEARED! ★' : (summary.isRover ? '★ EXTRACTION SUCCESS! ★' : '★ ECLIPSE SHATTERED! ★')) : 'MISSION ENDED';
    document.getElementById('go-title').style.color = summary.victory ? '#44ff66' : '#ff3355';
    const stat = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    document.getElementById('go-stats').innerHTML = summary.isCrossing
      ? stat('SCORE', summary.score.toLocaleString()) + stat('DISTRICT', summary.district) + stat('PEOPLE HOME SAFE', summary.saved) + stat('LONGEST LINE', summary.bestLine)
      : summary.isSubterra
      ? stat('SCORE', summary.score.toLocaleString()) + stat('DEPTH', summary.depth) + stat('GEMS UNEARTHED', summary.gems) + stat('BOSSES SHATTERED', summary.bossesSlain)
      : summary.isDrift
      ? stat('SCORE', summary.score.toLocaleString()) + stat('SECTOR', summary.sector) + stat('VEHICLES WRECKED', summary.wrecks) + stat('BEST DRIFT CHAIN', 'x' + summary.bestChain)
      : summary.isLabyrinth ? `
      <div><span>SCORE</span><b>${summary.score.toLocaleString()}</b></div>
      <div><span>MAZE FLOOR</span><b>FLOOR ${summary.floorNum}</b></div>
      <div><span>GHOSTS EATEN</span><b>${summary.ghostsEaten}</b></div>
      <div><span>MAZE BOSSES</span><b>${summary.bossesSlain}</b></div>
    ` : (summary.isRover ? `
      <div><span>SCORE</span><b>${summary.score.toLocaleString()}</b></div>
      <div><span>BIOME</span><b>${summary.biomeName}</b></div>
      <div><span>FOES SLAIN</span><b>${summary.kills}</b></div>
      <div><span>TREASURES</span><b>${summary.treasuresFound}</b></div>
    ` : `
      <div><span>SCORE</span><b>${summary.score.toLocaleString()}</b></div>
      <div><span>STAGE</span><b>${summary.stage} (ASC ${summary.ascension})</b></div>
      <div><span>KILLS</span><b>${summary.kills}</b></div>
      <div><span>BOSSES SLAIN</span><b>${summary.bossesSlain}</b></div>
    `);
    const bw = document.getElementById('go-build'); bw.innerHTML = '';
    if (summary.build) for (const pill of ROGUE.getBuildPills(summary.build)) { const sp = document.createElement('span'); sp.className = 'build-pill' + (pill.isSyn ? ' syn' : ''); sp.textContent = pill.text; bw.appendChild(sp); }
    else if (summary.artifactsNew && summary.artifactsNew.length) {
      for (const a of summary.artifactsNew) { const sp = document.createElement('span'); sp.className = 'build-pill syn'; sp.textContent = `💎 NEW ARTIFACT: ${a.name}`; bw.appendChild(sp); }
    }
    document.getElementById('go-credits').textContent = `+${summary.creditsEarned.toLocaleString()} ✦`;
    document.getElementById('go-xp').textContent = `+${summary.xpEarned.toLocaleString()} XP`;
    const ru = document.getElementById('go-rankup');
    if (summary.storyReward) { ru.textContent = `📖 STORY CHAPTER COMPLETE! +${summary.storyReward} ✦ BONUS!`; ru.classList.add('show'); }
    else if (summary.ascUnlocked) { ru.textContent = `🏆 ASCENSION ${summary.ascUnlocked} UNLOCKED!`; ru.classList.add('show'); }
    else if (summary.rankResult && summary.rankResult.leveledUp) { ru.textContent = `★ RANK UP! ${summary.rankResult.newRank.name} (+${summary.rankResult.bonusCredits}✦)`; ru.classList.add('show'); }
    else ru.classList.remove('show');
    const gr = summary.grade, gb = document.getElementById('go-grade');
    gb.innerHTML = gr ? `<div class="grade-rank" style="color:${gr.color}">${gr.rank}</div><div><b>STYLE RANK</b><br>${gr.hits} hit${gr.hits === 1 ? '' : 's'} taken${gr.condition ? ' • ' + gr.condition : ''}${gr.daily ? `<br><b style="color:#ffd447">◆ DAILY GAUNTLET CLEARED +${gr.daily}✦</b>` : ''}</div>` : '';
    showScreen('gameover'); countUp(document.getElementById('go-credits'), summary.creditsEarned, '+', ' ✦'); countUp(document.getElementById('go-xp'), summary.xpEarned, '+', ' XP');
    if (summary.victory) FX.confetti(270, 200, '#ffd447', 60);
  }
  function countUp(el, n, a, b) { const t0 = performance.now(); (function f() { const k = Math.min(1, (performance.now() - t0) / 900); el.textContent = `${a}${Math.round(n * (1 - Math.pow(1 - k, 3))).toLocaleString()}${b}`; if (k < 1) setTimeout(f, 30); })(); }

  function tickPreview(dt) {
    CS.tick(dt);
    if (!overlay.classList.contains('visible')) return;
    PREV.tick(dt, true);
    WEB.render(dt);
    CAMP.tickCredits(dt); CAMP.tickMap(dt);
    previewPhase += dt;
    if (screens.nexus.classList.contains('active')) {
      drawSubterraPreview(document.getElementById('nexus-maze-canvas'), previewPhase, true);
      return;
    }
    if (!screens.home.classList.contains('active')) return;
    tickTiles(dt);

    const pc = document.getElementById('preview-canvas'), g = pc.getContext('2d');
    g.clearRect(0, 0, pc.width, pc.height);
    const d = STORE.get(), cls = getActiveClass(), veh = getActiveVehicle(), rov = getActiveRover();
    const skin = CFG.COSMETICS.skins.find(s => s.id === d.equipped.skins) || CFG.COSMETICS.skins[0];
    const cx = pc.width * 0.34, cy = pc.height * 0.5 + Math.sin(previewPhase * 3.5) * 3;
    const img = SPR.getActiveShipSprite(skin, veh);
    const nw = img.naturalWidth || img.width || 44, nh = img.naturalHeight || img.height || 40;
    g.imageSmoothingEnabled = nw > 96; const sc = Math.min(42 / nw, 38 / nh);
    g.drawImage(img, cx - (nw * sc) / 2, cy - (nh * sc) / 2, nw * sc, nh * sc);

    // Mini Rover rolling beside your Fighter on the pedestal!
    if (rov) {
      const rImg = SPR.getSprite(rov.sprite);
      g.imageSmoothingEnabled = false;
      g.drawImage(rImg, pc.width * 0.58, pc.height * 0.45 + Math.sin(previewPhase * 10) * 1.2, 42, 28);
    }
  }

  function init(hooks, dbg) {
    launch = hooks; onLaunchOrbitalCb = hooks.orbital; onLaunchRoverCb = hooks.rover; onLaunchLabCb = hooks.labyrinth; onLaunchStoryCb = hooks.story;
    onSettingsChangedCb = hooks.settings; debugApi = dbg;

    WEB.init(document.getElementById('skillweb-canvas'), () => syncCredits());

    document.getElementById('btn-open-play').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('play'); };
    document.getElementById('btn-open-nexus').onclick = () => { AUDIO.playSfx('nexus_chime', 0.7); showScreen('nexus'); };
    const go = (id, screen) => { document.getElementById(id).onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen(screen); }; };
    document.getElementById('btn-open-labyrinth').onclick = () => { AUDIO.playSfx('wakka', 0.85); launchMode('LABYRINTH'); }; document.getElementById('btn-daily').onclick = () => launch.daily(); go('btn-open-link', 'link'); go('btn-link-back', 'home');
    go('btn-open-subterra', 'subterra'); go('btn-open-drift', 'drift'); go('btn-nex-subterra', 'subterra'); go('btn-nex-drift', 'drift'); go('btn-open-crossing', 'crossing'); go('btn-nex-crossing', 'crossing'); go('btn-nexus-play-cs', 'subterra');
    go('btn-nex-conv', 'campaign'); go('btn-story-convergence', 'campaign'); go('btn-set-controls', 'controls'); go('btn-set-savecode', 'savecode'); go('btn-set-modmgr', 'mods');
    for (const id of ['btn-controls-back', 'btn-mods-back', 'btn-savecode-back']) go(id, 'settings'); go('btn-credits-back', 'campaign');
    document.getElementById('btn-mods-folder').onclick = () => AUDIO.openCustom(); document.getElementById('btn-mods-reload').onclick = () => AUDIO.reloadAssets();
    for (const m of ['subterra', 'drift', 'crossing']) document.getElementById('btn-launch-' + m).onclick = () => { lastLaunchMode = m; AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); launch[m](); };
    document.getElementById('btn-nex-space').onclick = () => { AUDIO.playSfx('coin', 0.6); showScreen('play'); };
    document.getElementById('btn-nex-rover').onclick = () => { AUDIO.playSfx('coin', 0.6); showScreen('rover'); };
    document.getElementById('btn-open-rover').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('rover'); };
    document.getElementById('btn-nex-lab').onclick = () => { AUDIO.ensureWebAudio(); AUDIO.playSfx('wakka', 0.85); lastLaunchMode = 'labyrinth'; hideOverlay(); if (onLaunchLabCb) onLaunchLabCb(); };
    document.getElementById('btn-open-story').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('story'); };
    document.getElementById('btn-open-campaign').onclick = () => { CAMP.setTab('map'); AUDIO.playSfx('nexus_chime', 0.75); showScreen('campaign'); };
    document.getElementById('btn-open-hangar').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('hangar'); };
    document.getElementById('btn-open-tree').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('tree'); };
    document.getElementById('btn-go-tree').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('tree'); };
    document.getElementById('btn-open-missions').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('missions'); };
    document.getElementById('btn-open-codex').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('codex'); };
    document.getElementById('btn-open-settings').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('settings'); };
    document.getElementById('btn-open-bug').onclick = () => { AUDIO.playSfx('coin', 0.6); showScreen('bug'); };
    document.getElementById('btn-set-bug').onclick = () => { AUDIO.playSfx('coin', 0.6); showScreen('bug'); };
    document.getElementById('btn-open-updater').onclick = () => { AUDIO.playSfx('coin', 0.6); showScreen('updater'); };
    document.getElementById('btn-set-update').onclick = () => { AUDIO.playSfx('coin', 0.6); showScreen('updater'); };
    document.getElementById('btn-open-debug-top').onclick = () => toggleDebug(true);
    document.getElementById('btn-set-debug').onclick = () => toggleDebug(true);
    document.getElementById('btn-dbg-close').onclick = () => toggleDebug(false);
    document.getElementById('btn-go-home').onclick = () => { CAMP.clearActiveLevel(); AUDIO.playSfx('coin', 0.65); showScreen('home'); };

    document.getElementById('btn-launch').onclick = () => { lastLaunchMode = 'orbital'; lastStoryObj = null; AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); if (onLaunchOrbitalCb) onLaunchOrbitalCb(); };
    document.getElementById('btn-launch-rover').onclick = () => { lastLaunchMode = 'rover'; lastStoryObj = null; AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); if (onLaunchRoverCb) onLaunchRoverCb(); };
    document.getElementById('btn-retry').onclick = () => {
      AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay();
      if (lastLaunchMode === 'campaign' && lastCampObj) CAMP.startCampaignLevel(lastCampObj, true);
      else if (lastLaunchMode === 'story' && lastStoryObj && onLaunchStoryCb) onLaunchStoryCb(lastStoryObj);
      else if (['subterra', 'drift', 'crossing'].includes(lastLaunchMode)) launch[lastLaunchMode]();
      else if (lastLaunchMode === 'labyrinth' && onLaunchLabCb) onLaunchLabCb();
      else if (lastLaunchMode === 'rover' && onLaunchRoverCb) onLaunchRoverCb();
      else if (onLaunchOrbitalCb) onLaunchOrbitalCb();
    };
    document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { AUDIO.playSfx('coin', 0.55); if (bugReturnToRun && screens.bug.classList.contains('active')) { bugReturnToRun = false; hideOverlay(); } else showScreen('home'); }; });
    document.querySelectorAll('#hangar-tabs .tab-btn').forEach(b => { b.onclick = () => { curHTab = b.dataset.htab; AUDIO.playSfx('coin', 0.55); renderHangar(); }; });
    document.querySelectorAll('#mission-tabs .tab-btn').forEach(b => { b.onclick = () => { curMTab = b.dataset.mtab; AUDIO.playSfx('coin', 0.55); renderMissions(); }; });
    document.querySelectorAll('#codex-tabs .tab-btn').forEach(b => { b.onclick = () => { curCTab = b.dataset.ctab; AUDIO.playSfx('coin', 0.55); renderCodex(); }; });

    document.getElementById('btn-set-test-audio').onclick = () => { AUDIO.testAudio((info) => { document.getElementById('lbl-audio-status').textContent = info.ok ? `OK (${info.host} • ${info.count} files)` : `ERR: ${info.err}`; }); };
    document.getElementById('btn-set-mods').onclick = () => AUDIO.openCustom();
    document.getElementById('btn-set-reload').onclick = () => AUDIO.reloadAssets();

    runBootSequence();
  }

  return {
    init, launchMode, showScreen, hideOverlay, syncCredits, showDraft, showLabyrinthDraft, showModeDraft, captureKey, isCapturingKey: () => capturing !== null, isMenuOpen: () => overlay.classList.contains('visible'), pickDraftIndex, showEventScreen, showGameOver,
    tickPreview, toggleDebug, openBugReport, getActiveClass, getActiveVehicle, getActiveRover,
    isDraftOpen: () => overlay.classList.contains('visible') && screens.draft.classList.contains('active'),
    isDebugOpen: () => dbgOverlay.classList.contains('visible')
  };
})();
