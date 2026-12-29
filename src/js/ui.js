window.NV_UI = (() => {
  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const PREV  = window.NV_PREVIEWS;
  const ROGUE = window.NV_ROGUELIKE;
  const CS    = window.NV_CUTSCENES;

  const overlay = document.getElementById('menu-overlay');
  const dbgOverlay = document.getElementById('debug-overlay');
  const screens = {
    boot:     document.getElementById('screen-boot'),
    home:     document.getElementById('screen-home'),
    play:     document.getElementById('screen-play'),
    hangar:   document.getElementById('screen-hangar'),
    tree:     document.getElementById('screen-tree'),
    missions: document.getElementById('screen-missions'),
    codex:    document.getElementById('screen-codex'),
    settings: document.getElementById('screen-settings'),
    draft:    document.getElementById('screen-draft'),
    event:    document.getElementById('screen-event'),
    gameover: document.getElementById('screen-gameover')
  };

  let curHTab = 'classes', curTreeBr = 'warfare', curMTab = 'bounties', curCTab = 'boss_vault';
  let onLaunchCb = null, onSettingsChangedCb = null, debugApi = null;
  let draftChoices = [], onDraftPickCb = null, onDraftRerollCb = null, onDraftBanishCb = null, banishArmed = false;
  let previewPhase = 0, resetArmed = false;

  function showScreen(name) {
    PREV.clearAll(); banishArmed = false; resetArmed = false;
    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === name);
    if (name === 'home') { AUDIO.playBgm('bgm_menu', 1.2); renderHome(); }
    else if (name === 'play') renderPlay();
    else if (name === 'hangar') renderHangar();
    else if (name === 'tree') renderTree();
    else if (name === 'missions') renderMissions();
    else if (name === 'codex') renderCodex();
    else if (name === 'settings') renderSettings();
  }

  function hideOverlay() { PREV.clearAll(); overlay.classList.remove('visible'); }

  function syncCredits() {
    const c = STORE.get().credits;
    document.getElementById('home-credits').textContent = c.toLocaleString();
    document.querySelectorAll('.js-credits').forEach(el => { el.textContent = c.toLocaleString(); });
  }

  function getActiveClass() { const d = STORE.get(); return CFG.CLASSES.find(c => c.id === d.equippedClass) || CFG.CLASSES[0]; }
  function getActiveVehicle() { const d = STORE.get(); return CFG.VEHICLES.find(v => v.id === d.equippedVehicle) || CFG.VEHICLES[0]; }

  function runBootSequence() {
    const bar = document.getElementById('boot-bar'), st = document.getElementById('boot-status');
    const steps = [
      [25, 'Forging 6 Galaxy Nebulae & Astral Eclipse Titan...'],
      [55, 'Loading 17 Classes (incl. SWARM), 18 Ships & 104 Powers...'],
      [82, 'Warming 21 Full Multi-Movement Musical Scores & Crossfader...'],
      [100, 'CITADEL ONLINE — WELCOME, VANGUARD!']
    ];
    let idx = 0;
    function step() {
      const pct = Math.min(100, Math.max(steps[idx][0], Math.round(SPR.getLoadProgress() * 100)));
      bar.style.width = pct + '%'; st.textContent = steps[idx][1]; idx++;
      if (idx < steps.length) setTimeout(step, 240);
      else setTimeout(() => showScreen('home'), 220);
    }
    setTimeout(step, 120);
  }

  function renderHome() {
    const d = STORE.get(); syncCredits();
    const rInfo = STORE.getRankInfo();
    document.getElementById('home-rank').textContent = `RANK ${rInfo.rankNum} • ${rInfo.name}`;
    document.getElementById('home-xp-fill').style.width = `${rInfo.pct.toFixed(1)}%`;

    const cls = getActiveClass(), veh = getActiveVehicle(), mast = STORE.getClassMastery(cls.id);
    document.getElementById('home-ship-name').textContent = `${cls.name.toUpperCase()} • ${veh.name.toUpperCase()}`;
    document.getElementById('home-loadout-sub').textContent = `Mastery Lv.${mast.lv} (+${mast.bonusPct}%) • [E] ${cls.activeName}`;
    document.getElementById('home-cos-sub').textContent = `11 Bosses • 17 Classes • 18 Ships • 104 Powers`;

    const claimCount = STORE.getClaimableCount();
    const mBadge = document.getElementById('badge-missions');
    mBadge.textContent = claimCount; mBadge.classList.toggle('show', claimCount > 0);

    const canBuyHangar = CFG.CLASSES.some(c => !d.ownedClasses.includes(c.id) && d.credits >= c.cost)
                      || CFG.VEHICLES.some(v => !d.ownedVehicles.includes(v.id) && d.credits >= v.cost);
    document.getElementById('badge-hangar').classList.toggle('show', canBuyHangar);

    let canBuyTree = false;
    for (const br of CFG.SKILL_TREE.branches) for (const nd of br.nodes) {
      const rk = d.skillNodes[nd.id] || 0, reqOk = !nd.req || (d.skillNodes[nd.req] || 0) > 0;
      if (rk < nd.max && reqOk && d.credits >= Math.round(nd.cost * (1 + rk * 0.55))) canBuyTree = true;
    }
    document.getElementById('badge-tree').classList.toggle('show', canBuyTree);

    document.getElementById('home-best').textContent = d.highScore.toLocaleString();
    document.getElementById('home-asc').textContent = `${d.ascension}/${d.maxAscension}`;
    document.getElementById('home-br').textContent = `${d.unlockedBossRelics.length}/${CFG.BOSS_RELICS.length}`;
    document.getElementById('home-bosses').textContent = d.stats.totalBossKills || 0;
  }

  function renderPlay() {
    const d = STORE.get(); syncCredits();
    const mGrid = document.getElementById('mode-grid'); mGrid.innerHTML = '';
    for (const m of CFG.MODES) {
      const b = document.createElement('button');
      b.className = 'pick-btn' + (d.mode === m.id ? ' active' : '');
      b.innerHTML = `<span class="p-name">${m.name}</span><span class="p-sub">${m.sub}</span>`;
      b.onclick = () => { d.mode = m.id; STORE.save(); AUDIO.playSfx('coin', 0.6); renderPlay(); };
      mGrid.appendChild(b);
    }
    document.getElementById('mode-desc').textContent = (CFG.MODES.find(x => x.id === d.mode) || CFG.MODES[0]).desc;

    // Ascension Selector
    const ascList = CFG.ASCENSIONS;
    d.ascension = Math.max(0, Math.min(d.maxAscension, d.ascension || 0));
    const curAsc = ascList[d.ascension] || ascList[0];
    document.getElementById('asc-name').textContent = `ASCENSION ${curAsc.lv} • ${curAsc.name} (MAX UNLOCKED: ${d.maxAscension})`;
    document.getElementById('asc-desc').textContent = curAsc.desc;
    document.getElementById('btn-asc-prev').onclick = () => { if (d.ascension > 0) { d.ascension--; STORE.save(); AUDIO.playSfx('coin', 0.55); renderPlay(); } };
    document.getElementById('btn-asc-next').onclick = () => { if (d.ascension < d.maxAscension) { d.ascension++; STORE.save(); AUDIO.playSfx('coin', 0.55); renderPlay(); } };

    const gGrid = document.getElementById('galaxy-grid'); gGrid.innerHTML = '';
    for (const g of CFG.GALAXIES) {
      const b = document.createElement('button');
      b.className = 'pick-btn' + (d.startGalaxy === g.id ? ' active' : '');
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
    chk.checked = !!d.dailyMutator;
    chk.onchange = () => { d.dailyMutator = chk.checked; STORE.save(); AUDIO.playSfx('coin', 0.6); };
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
        const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 50; cv.height = 50; cv.style.borderColor = c.color;
        PREV.register(cv, 'weapon', c.startWeapon, c.color, wep.icon);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title" style="color:${c.color}">${c.name} <span class="loadout-tag">MAST LV.${mast.lv}</span> <span class="loadout-tag">${wep.icon} ${wep.name}</span></div><div class="loadout-meta"><b>Passive:</b> ${c.passive}<br><b>[E] (${c.activeCd}s):</b> ${c.activeName} — ${c.activeDesc}</div>`;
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
        g.drawImage(img, (40 - nw * sc) / 2, (40 - nh * sc) / 2, nw * sc, nh * sc);
        sw.appendChild(cv);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title">${v.name} <span class="loadout-tag">HP:${v.hp} SHD:${v.shield} SPD:${Math.round(v.speed*100)}%</span></div><div class="loadout-meta">${v.trait}</div>`;
        const act = document.createElement('div'); act.className = 'loadout-act';
        const btn = document.createElement('button');
        if (eq) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ ACTIVE'; btn.disabled = true; }
        else if (owned) { btn.className = 'item-btn'; btn.textContent = 'SELECT'; btn.onclick = () => { d.equippedVehicle = v.id; STORE.save(); AUDIO.playSfx('coin', 0.7); renderHangar(); }; }
        else { btn.className = 'item-btn' + (d.credits >= v.cost ? '' : ' btn-locked'); btn.textContent = `${v.cost} ✦`; btn.disabled = d.credits < v.cost; btn.onclick = () => { d.credits -= v.cost; d.ownedVehicles.push(v.id); d.equippedVehicle = v.id; STORE.save(); AUDIO.playSfx('buy', 1.0); renderHangar(); }; }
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
        g.drawImage(img, (40 - nw * sc) / 2, (40 - nh * sc) / 2, nw * sc, nh * sc);
        sw.appendChild(cv);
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

  function renderTree() {
    PREV.clearAll();
    const d = STORE.get(); syncCredits();
    const tabs = document.getElementById('tree-tabs'); tabs.innerHTML = '';
    for (const br of CFG.SKILL_TREE.branches) {
      const b = document.createElement('button');
      b.className = 'tab-btn' + (curTreeBr === br.id ? ' active' : ''); b.style.color = curTreeBr === br.id ? br.color : '';
      b.textContent = br.name; b.onclick = () => { curTreeBr = br.id; AUDIO.playSfx('coin', 0.55); renderTree(); };
      tabs.appendChild(b);
    }
    const br = CFG.SKILL_TREE.branches.find(x => x.id === curTreeBr) || CFG.SKILL_TREE.branches[0];
    const list = document.getElementById('tree-nodes'); list.innerHTML = '';
    for (const nd of br.nodes) {
      const rk = d.skillNodes[nd.id] || 0, maxed = rk >= nd.max, reqOk = !nd.req || (d.skillNodes[nd.req] || 0) > 0;
      const cost = Math.round(nd.cost * (1 + rk * 0.55)), canBuy = !maxed && reqOk && d.credits >= cost;
      const row = document.createElement('div'); row.className = 'loadout-row' + (nd.keystone ? ' keystone' : (rk > 0 ? ' equipped' : ''));
      const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 46; cv.height = 46; cv.style.borderColor = br.color;
      PREV.register(cv, 'skill', nd.id, br.color, nd.keystone ? '★' : '✦');
      let pips = ''; for (let i = 0; i < nd.max; i++) pips += `<span class="pip ${i < rk ? 'on' : ''}"></span>`;
      const inf = document.createElement('div'); inf.className = 'loadout-body';
      inf.innerHTML = `<div class="loadout-title" style="color:${nd.keystone ? '#ffe44d' : br.color}">${nd.name} <span class="loadout-tag">LV.${rk}/${nd.max}</span></div><div class="loadout-meta">${nd.desc}</div><div class="pips">${pips}</div>`;
      const act = document.createElement('div'); act.className = 'loadout-act';
      const btn = document.createElement('button');
      if (maxed) { btn.className = 'item-btn btn-equipped'; btn.textContent = 'MAXED'; btn.disabled = true; }
      else if (!reqOk) { btn.className = 'item-btn btn-locked'; btn.textContent = 'LOCKED'; btn.disabled = true; }
      else { btn.className = 'item-btn' + (canBuy ? '' : ' btn-locked'); btn.textContent = `${cost} ✦`; btn.disabled = !canBuy; btn.onclick = () => { d.credits -= cost; d.skillNodes[nd.id] = rk + 1; STORE.save(); AUDIO.playSfx('buy', 1.0); renderTree(); }; }
      act.appendChild(btn); row.appendChild(cv); row.appendChild(inf); row.appendChild(act); list.appendChild(row);
    }
  }

  function renderMissions() {
    const d = STORE.get(); syncCredits();
    const ci = STORE.getClaimableInfo();
    const claimAllBtn = document.getElementById('btn-claim-all');
    claimAllBtn.disabled = ci.count === 0;
    claimAllBtn.textContent = ci.count > 0 ? `★ CLAIM ALL ${ci.count} READY REWARDS (+${ci.reward.toLocaleString()} ✦)` : 'NO REWARDS READY TO CLAIM YET';
    claimAllBtn.onclick = () => {
      const res = STORE.claimAllReady();
      if (res.claimedCount > 0) { AUDIO.playSfx('synergy', 1.0); renderMissions(); }
    };

    document.querySelectorAll('#mission-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.mtab === curMTab));
    const list = document.getElementById('missions-list'); list.innerHTML = '';

    if (curMTab === 'bounties') {
      for (const b of d.bounties) {
        const cur = Math.min(b.goalDelta, Math.max(0, (d.stats[b.stat] || 0) - b.startVal));
        const ready = cur >= b.goalDelta, pct = Math.min(100, (cur / b.goalDelta) * 100);
        const row = document.createElement('div'); row.className = 'loadout-row' + (ready ? ' ready' : '');
        row.innerHTML = `<div class="loadout-body"><div class="loadout-title">∞ ${b.title} <span class="loadout-tag">${cur}/${b.goalDelta}</span></div><div class="loadout-meta">${b.desc}</div><div class="m-prog-wrap"><div class="m-prog-fill" style="width:${pct}%"></div></div></div><div class="loadout-act"></div>`;
        const btn = document.createElement('button');
        btn.className = ready ? 'item-btn btn-claim' : 'item-btn btn-locked';
        btn.textContent = ready ? `CLAIM +${b.reward}✦` : `+${b.reward} ✦`; btn.disabled = !ready;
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

    if (curCTab === 'boss_vault') {
      document.getElementById('codex-count').textContent = `${d.unlockedBossRelics.length}/${CFG.BOSS_RELICS.length} TROPHIES`;
      for (const br of CFG.BOSS_RELICS) {
        const unlocked = d.unlockedBossRelics.includes(br.id);
        const bObj = CFG.BOSSES.find(b => b.id === br.bossId);
        const row = document.createElement('div'); row.className = 'loadout-row' + (unlocked ? ' keystone' : '');
        if (!unlocked) row.style.opacity = '0.58';
        row.innerHTML = `<div class="item-swatch" style="border-color:${br.color};font-size:19px;color:${br.color}">${unlocked ? '🏆' : '🔒'}</div><div class="loadout-body"><div class="loadout-title" style="color:${br.color}">${br.name} <span class="loadout-tag">${bObj ? bObj.name : br.bossId}</span></div><div class="loadout-meta">${br.desc}</div></div>`;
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
    } else if (curCTab === 'synergies') {
      document.getElementById('codex-count').textContent = `${d.discovered.synergies.length}/${CFG.SYNERGIES.length}`;
      for (const s of CFG.SYNERGIES) {
        const seen = d.discovered.synergies.includes(s.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' keystone' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${s.color};font-size:17px;color:${s.color}">⚡</div><div class="loadout-body"><div class="loadout-title" style="color:${s.color}">${s.name} <span class="loadout-tag">${s.req.join(' + ').toUpperCase()}</span></div><div class="loadout-meta">${s.desc}</div></div>`;
        list.appendChild(row);
      }
    } else {
      document.getElementById('codex-count').textContent = `${d.discovered.bosses.length}/${CFG.BOSSES.length}`;
      for (const b of CFG.BOSSES) {
        const seen = d.discovered.bosses.includes(b.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' equipped' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:#ff3355;font-size:14px;color:#ffd447">#${b.index}</div><div class="loadout-body"><div class="loadout-title" style="color:#ffd447">${b.name} <span class="loadout-tag">${b.bgm}</span></div><div class="loadout-meta">${b.subtitle} • Bounty: +${b.bounty}✦</div></div>`;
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

    document.getElementById('lbl-save-path').textContent = 'Save File: ' + (window.__SAVE_PATH__ || 'LocalStorage');
    const rstBtn = document.getElementById('btn-reset-save');
    rstBtn.textContent = '⚠ RESET ALL PROGRESS';
    rstBtn.onclick = () => {
      if (!resetArmed) { resetArmed = true; rstBtn.textContent = '⚠ CLICK AGAIN TO PERMANENTLY WIPE SAVE!'; AUDIO.playSfx('boss_warn', 0.6); }
      else { STORE.resetAll(); AUDIO.syncSettings(STORE.get().settings); if (onSettingsChangedCb) onSettingsChangedCb(); resetArmed = false; showScreen('home'); }
    };
  }

  // DEVELOPER DEBUG MENU (F9 or Settings)
  function toggleDebug(forceOpen = null) {
    const open = forceOpen !== null ? forceOpen : !dbgOverlay.classList.contains('visible');
    dbgOverlay.classList.toggle('visible', open);
    if (open) renderDebug();
  }

  function renderDebug() {
    if (!debugApi) return;
    const body = document.getElementById('debug-body'); body.innerHTML = '';
    const st = debugApi.getState();

    const addSec = (label) => { const el = document.createElement('div'); el.className = 'section-label'; el.style.marginTop = '6px'; el.textContent = label; body.appendChild(el); };
    const addGrid = (btns) => {
      const g = document.createElement('div'); g.className = 'dbg-grid';
      for (const b of btns) {
        const el = document.createElement('button');
        el.className = 'dbg-btn' + (b.on ? ' on' : '');
        el.textContent = b.label;
        el.onclick = () => { b.fn(); AUDIO.playSfx('coin', 0.5); renderDebug(); };
        g.appendChild(el);
      }
      body.appendChild(g);
    };

    addSec('SANDBOX CHEATS & RUN TOOLS');
    addGrid([
      { label: st.godMode ? '🛡 GOD MODE: ON' : '🛡 GOD MODE: OFF', on: st.godMode, fn: () => debugApi.toggleGodMode() },
      { label: '💀 KILL ALL ENEMIES', fn: () => { debugApi.killAll(); toggleDebug(false); } },
      { label: '✦ +5,000 STARLIGHT', fn: () => { STORE.addCredits(5000); STORE.save(); syncCredits(); } },
      { label: '🔓 UNLOCK ALL CONTENT', fn: () => { STORE.unlockEverythingDebug(); syncCredits(); } },
      { label: '⚡ TRIGGER 4-CARD DRAFT', fn: () => { toggleDebug(false); debugApi.triggerDraft(); } },
      { label: '🛒 OPEN BLACK MARKET', fn: () => { toggleDebug(false); debugApi.openMerchant(); } },
      { label: '🎲 GRANT +5 RANDOM POWERS', fn: () => debugApi.grantRandomPowers(5) },
      { label: '📡 PLAY ROVER TEASER', fn: () => { toggleDebug(false); playRoverTeaser(); } }
    ]);

    addSec('JUMP TO GALAXY (6 WORLDS)');
    addGrid(CFG.GALAXIES.map((gal, idx) => ({
      label: `${idx + 1}. ${gal.name}`,
      fn: () => { toggleDebug(false); debugApi.jumpGalaxy(idx); }
    })));

    addSec('INSTANTLY SPAWN ANY BOSS (#1–#11 ASTRAL ECLIPSE!)');
    addGrid(CFG.BOSSES.map((b, idx) => ({
      label: `#${b.index} ${b.name.split(' ')[0]}`,
      on: b.isSuperFinal,
      fn: () => { toggleDebug(false); debugApi.spawnBoss(idx); }
    })));
  }

  function playRoverTeaser() {
    AUDIO.playSfx('rover_ping', 0.9);
    CS.play({
      title: '📡 CLASSIFIED SIGNAL // HUGE NEXT UPDATE TEASER',
      accent: '#00ffdd',
      mode: 'rover',
      bgm: 'bgm_cutscene',
      force: true,
      lines: [
        { speaker: 'DEEP-SPACE RELAY 09', color: '#00ffdd', text: 'Encrypted telemetry received from Crater Prime... Orbital Drop Pods are coming online.' },
        { speaker: 'ROVER UNIT-01', color: '#ffd447', text: 'Surface traversal chassis initialized. Six-wheel suspension nominal. Subterranean alien vaults detected beneath the crust...' },
        { speaker: 'STARFORGE COMMAND', color: '#ff44ee', text: 'PREPARE FOR THE NEXT MAJOR EXPANSION: PLANETARY DESCENT — Deploy Rovers directly onto liberated worlds!' }
      ]
    }, () => { if (!overlay.classList.contains('visible')) return; AUDIO.playBgm('bgm_menu', 1.0); });
  }

  function showDraft(title, build, choices, onPick, onReroll, onBanish) {
    PREV.clearAll();
    draftChoices = choices; onDraftPickCb = onPick; onDraftRerollCb = onReroll; onDraftBanishCb = onBanish; banishArmed = false;
    document.getElementById('draft-title').textContent = title;
    document.getElementById('draft-sub').textContent = 'Live preview shows each effect! Click or press [1]–[4]';
    const bar = document.getElementById('draft-build-bar'); bar.innerHTML = '';
    for (const pill of ROGUE.getBuildPills(build)) { const sp = document.createElement('span'); sp.className = 'build-pill' + (pill.isSyn ? ' syn' : ''); sp.textContent = pill.text; bar.appendChild(sp); }

    const wrap = document.getElementById('draft-cards'); wrap.innerHTML = '';
    choices.forEach((c, idx) => {
      const btn = document.createElement('button'); btn.className = `draft-card rarity-${c.rarity}`;
      const dw = document.createElement('div'); dw.className = 'draft-demo-wrap';
      const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 54; cv.height = 54; cv.style.borderColor = c.color;
      PREV.register(cv, c.kind, c.id, c.color, c.icon);
      const kp = document.createElement('div'); kp.className = 'draft-key-pill'; kp.style.color = c.color; kp.style.borderColor = c.color; kp.textContent = String(idx + 1);
      dw.appendChild(cv); dw.appendChild(kp);
      const bd = document.createElement('div'); bd.className = 'draft-card-body';
      bd.innerHTML = `<div class="draft-card-top"><span class="draft-card-name" style="color:${c.color}">${c.icon} ${c.name}</span><span class="draft-badge">${c.badge}</span></div><div class="draft-card-desc">${c.desc}</div>${c.synHint ? `<div class="draft-syn-tag">${c.synHint}</div>` : ''}`;
      btn.appendChild(dw); btn.appendChild(bd);
      btn.onclick = () => { if (banishArmed) { if (build.banishes > 0 && c.kind !== 'synergy' && onDraftBanishCb) onDraftBanishCb(c); } else pickDraftIndex(idx); };
      wrap.appendChild(btn);
    });

    const rr = document.getElementById('btn-draft-reroll'); rr.textContent = `🎲 REROLL (${build.rerolls})`; rr.disabled = build.rerolls <= 0;
    rr.onclick = () => { if (build.rerolls > 0 && onDraftRerollCb) onDraftRerollCb(); };
    const bn = document.getElementById('btn-draft-banish'); bn.textContent = `🚫 BANISH (${build.banishes})`; bn.disabled = build.banishes <= 0; bn.classList.remove('active');
    bn.onclick = () => {
      if (build.banishes <= 0) return;
      banishArmed = !banishArmed; bn.classList.toggle('active', banishArmed);
      document.querySelectorAll('.draft-card').forEach(el => el.classList.toggle('banish-armed', banishArmed));
    };
    document.getElementById('draft-synergy-hint').textContent = `SYNERGIES: ${build.synergies.size}`;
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
    document.getElementById('event-title').textContent = title;
    document.getElementById('event-sub').textContent = sub;
    document.getElementById('ev-hp').textContent = `${player.lives}/${player.maxLives}`;
    document.getElementById('ev-shd').textContent = String(player.shieldHp);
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
    document.getElementById('go-title').textContent = summary.victory ? '★ ECLIPSE SHATTERED! ★' : (summary.newHigh ? 'NEW HIGH SCORE!' : 'MISSION ENDED');
    document.getElementById('go-title').style.color = summary.victory ? '#44ff66' : (summary.newHigh ? '#ffd447' : '#ff3355');
    document.getElementById('go-stats').innerHTML = `
      <div><span>SCORE</span><b>${summary.score.toLocaleString()}</b></div>
      <div><span>STAGE</span><b>${summary.stage} (ASC ${summary.ascension})</b></div>
      <div><span>KILLS</span><b>${summary.kills}</b></div>
      <div><span>MAX COMBO</span><b>${summary.maxCombo}x</b></div>
      <div><span>ADAPT MULT</span><b>x${summary.adaptMult.toFixed(2)}</b></div>
      <div><span>BOSSES SLAIN</span><b>${summary.bossesSlain}</b></div>
    `;
    const bw = document.getElementById('go-build'); bw.innerHTML = '';
    if (summary.build) for (const pill of ROGUE.getBuildPills(summary.build)) { const sp = document.createElement('span'); sp.className = 'build-pill' + (pill.isSyn ? ' syn' : ''); sp.textContent = pill.text; bw.appendChild(sp); }
    document.getElementById('go-credits').textContent = `+${summary.creditsEarned.toLocaleString()} ✦`;
    document.getElementById('go-xp').textContent = `+${summary.xpEarned.toLocaleString()} XP`;
    const ru = document.getElementById('go-rankup');
    if (summary.ascUnlocked) { ru.textContent = `🏆 ASCENSION ${summary.ascUnlocked} UNLOCKED!`; ru.classList.add('show'); }
    else if (summary.rankResult && summary.rankResult.leveledUp) { ru.textContent = `★ RANK UP! ${summary.rankResult.newRank.name} (+${summary.rankResult.bonusCredits}✦)`; ru.classList.add('show'); }
    else ru.classList.remove('show');
    showScreen('gameover');
  }

  function tickPreview(dt) {
    CS.tick(dt);
    if (!overlay.classList.contains('visible')) return;
    PREV.tick(dt, true);
    if (!screens.home.classList.contains('active')) return;
    previewPhase += dt;

    // 1. Ship / Swarm Pedestal Preview
    const pc = document.getElementById('preview-canvas'), g = pc.getContext('2d');
    g.clearRect(0, 0, pc.width, pc.height);
    const d = STORE.get(), cls = getActiveClass(), veh = getActiveVehicle();
    const skin = CFG.COSMETICS.skins.find(s => s.id === d.equipped.skins) || CFG.COSMETICS.skins[0];
    const cx = pc.width / 2, cy = pc.height / 2 + Math.sin(previewPhase * 3.5) * 3;
    if (cls.id === 'swarm') {
      const su = SPR.getSprite('enemies/swarm_unit');
      g.imageSmoothingEnabled = false;
      for (let k = 0; k < 5; k++) {
        const sx = cx + (k - 2) * 18, sy = cy + Math.abs(k - 2) * 7 + Math.sin(previewPhase * 6 + k) * 2;
        g.fillStyle = '#00ffdd'; g.fillRect(sx - 1, sy - 14 - ((previewPhase * 80 + k * 8) % 20), 2, 7);
        g.drawImage(su, sx - 9, sy - 8, 18, 15);
      }
    } else {
      const laser = CFG.COSMETICS.lasers.find(s => s.id === d.equipped.lasers) || CFG.COSMETICS.lasers[0];
      const ly = ((previewPhase * 110) % 34);
      g.fillStyle = laser.outer === 'PRISM' ? `hsl(${(previewPhase * 180) % 360},95%,62%)` : laser.outer;
      g.fillRect(cx - 2.5, cy - 18 - ly, 5, 11);
      const img = SPR.getActiveShipSprite(skin, veh);
      const nw = img.naturalWidth || img.width || 48, nh = img.naturalHeight || img.height || 44;
      g.imageSmoothingEnabled = nw > 96; const sc = Math.min(46 / nw, 42 / nh);
      g.drawImage(img, cx - (nw * sc) / 2, cy - (nh * sc) / 2, nw * sc, nh * sc);
    }

    // 2. Rolling Planetary Rover Mini-Teaser on Main Menu!
    const rc = document.getElementById('rover-mini-canvas'), rg = rc.getContext('2d');
    rg.fillStyle = '#060916'; rg.fillRect(0, 0, rc.width, rc.height);
    rg.fillStyle = '#1f1a38'; rg.fillRect(0, 30, rc.width, 10);
    const rx = ((previewPhase * 22) % (rc.width + 36)) - 18;
    const rv = SPR.getSprite('items/rover_teaser');
    rg.imageSmoothingEnabled = false;
    rg.drawImage(rv, rx, 11 + Math.sin(previewPhase * 12) * 0.8, 34, 22);
    if (Math.floor(previewPhase * 3) % 2 === 0) {
      rg.fillStyle = '#00ffdd'; rg.fillRect(rx + 23, 8, 3, 3);
    }
  }

  function init(onLaunch, onSettingsChanged, dbg) {
    onLaunchCb = onLaunch; onSettingsChangedCb = onSettingsChanged; debugApi = dbg;
    document.getElementById('btn-open-play').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('play'); };
    document.getElementById('btn-open-hangar').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('hangar'); };
    document.getElementById('btn-open-tree').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('tree'); };
    document.getElementById('btn-go-tree').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('tree'); };
    document.getElementById('btn-open-missions').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('missions'); };
    document.getElementById('btn-open-codex').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('codex'); };
    document.getElementById('btn-open-settings').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('settings'); };
    document.getElementById('btn-open-debug-top').onclick = () => toggleDebug(true);
    document.getElementById('btn-set-debug').onclick = () => toggleDebug(true);
    document.getElementById('btn-dbg-close').onclick = () => toggleDebug(false);
    document.getElementById('btn-rover-teaser').onclick = () => playRoverTeaser();
    document.getElementById('btn-go-home').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('home'); };
    document.getElementById('btn-launch').onclick = () => { AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); if (onLaunchCb) onLaunchCb(); };
    document.getElementById('btn-retry').onclick = () => { AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); if (onLaunchCb) onLaunchCb(); };
    document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { AUDIO.playSfx('coin', 0.55); showScreen('home'); }; });

    document.querySelectorAll('#hangar-tabs .tab-btn').forEach(b => { b.onclick = () => { curHTab = b.dataset.htab; AUDIO.playSfx('coin', 0.55); renderHangar(); }; });
    document.querySelectorAll('#mission-tabs .tab-btn').forEach(b => { b.onclick = () => { curMTab = b.dataset.mtab; AUDIO.playSfx('coin', 0.55); renderMissions(); }; });
    document.querySelectorAll('#codex-tabs .tab-btn').forEach(b => { b.onclick = () => { curCTab = b.dataset.ctab; AUDIO.playSfx('coin', 0.55); renderCodex(); }; });

    document.getElementById('btn-set-test-audio').onclick = () => {
      AUDIO.testAudio((info) => { document.getElementById('lbl-audio-status').textContent = info.ok ? `OK (${info.host} • ${info.count} files)` : `ERR: ${info.err}`; });
    };
    document.getElementById('btn-set-mods').onclick = () => AUDIO.openCustom();
    document.getElementById('btn-set-reload').onclick = () => AUDIO.reloadAssets();

    runBootSequence();
  }

  return {
    init, showScreen, hideOverlay, showDraft, pickDraftIndex, showEventScreen, showGameOver,
    tickPreview, toggleDebug, playRoverTeaser, getActiveClass, getActiveVehicle,
    isDraftOpen: () => overlay.classList.contains('visible') && screens.draft.classList.contains('active'),
    isDebugOpen: () => dbgOverlay.classList.contains('visible')
  };
})();
