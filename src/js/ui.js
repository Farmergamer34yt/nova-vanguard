window.NV_UI = (() => {
  const CFG   = window.NV_CONFIG;
  const STORE = window.NV_STORAGE;
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const PREV  = window.NV_PREVIEWS;
  const ROGUE = window.NV_ROGUELIKE;

  const overlay = document.getElementById('menu-overlay');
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

  let curHTab = 'classes', curTreeBr = 'warfare', curMTab = 'bounties', curCTab = 'powerups';
  let onLaunchCb = null, onSettingsChangedCb = null;
  let draftChoices = [], onDraftPickCb = null, onDraftRerollCb = null, onDraftBanishCb = null, banishArmed = false;
  let previewPhase = 0, resetArmed = false;

  function showScreen(name) {
    PREV.clearAll();
    banishArmed = false;
    resetArmed = false;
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

  // 1. BOOT LOADING SCREEN SEQUENCE
  function runBootSequence(onDone) {
    const bar = document.getElementById('boot-bar');
    const st = document.getElementById('boot-status');
    const steps = [
      [25, 'Pre-baking 6 Galaxy Nebulae & Starfields...'],
      [55, 'Loading 16 Classes, 18 Vehicles & 104 Power-Ups...'],
      [82, 'Syncing 52 Native macOS Audio Tracks & Crossfader...'],
      [100, 'Ready for Launch!']
    ];
    let idx = 0;
    function step() {
      const sp = Math.round(SPR.getLoadProgress() * 100);
      const pct = Math.min(100, Math.max(steps[idx][0], sp));
      bar.style.width = pct + '%';
      st.textContent = steps[idx][1];
      idx++;
      if (idx < steps.length) setTimeout(step, 240);
      else setTimeout(() => { showScreen('home'); if (onDone) onDone(); }, 220);
    }
    setTimeout(step, 120);
  }

  // 2. HOME SCREEN
  function renderHome() {
    const d = STORE.get(); syncCredits();
    const rInfo = STORE.getRankInfo();
    document.getElementById('home-rank').textContent = `RANK ${rInfo.rankNum} • ${rInfo.name}`;
    document.getElementById('home-xp-fill').style.width = `${rInfo.pct.toFixed(1)}%`;

    const cls = getActiveClass(), veh = getActiveVehicle(), mast = STORE.getClassMastery(cls.id);
    document.getElementById('home-ship-name').textContent = `${cls.name.toUpperCase()} • ${veh.name.toUpperCase()}`;
    document.getElementById('home-loadout-sub').textContent = `Class Mastery Lv.${mast.lv} (+${mast.bonusPct}%) • [E] ${cls.activeName}`;
    document.getElementById('home-cos-sub').textContent = `6 Galaxies • 10 Bosses • 104 Power-Ups • 52 Relics`;

    const claimable = STORE.getClaimableCount();
    const mBadge = document.getElementById('badge-missions');
    mBadge.textContent = claimable; mBadge.classList.toggle('show', claimable > 0);

    const canBuyHangar = CFG.CLASSES.some(c => !d.ownedClasses.includes(c.id) && d.credits >= c.cost)
                      || CFG.VEHICLES.some(v => !d.ownedVehicles.includes(v.id) && d.credits >= v.cost);
    document.getElementById('badge-hangar').classList.toggle('show', canBuyHangar);

    let canBuyTree = false;
    for (const br of CFG.SKILL_TREE.branches) {
      for (const nd of br.nodes) {
        const rk = d.skillNodes[nd.id] || 0;
        const reqOk = !nd.req || (d.skillNodes[nd.req] || 0) > 0;
        if (rk < nd.max && reqOk && d.credits >= Math.round(nd.cost * (1 + rk * 0.55))) canBuyTree = true;
      }
    }
    document.getElementById('badge-tree').classList.toggle('show', canBuyTree);

    document.getElementById('home-best').textContent = d.highScore.toLocaleString();
    document.getElementById('home-bosses').textContent = d.stats.totalBossKills || 0;
    document.getElementById('home-syn').textContent = d.stats.synergiesBuilt || 0;
    document.getElementById('home-bounties').textContent = d.stats.bountiesDone || 0;
  }

  // 3. PLAY LAUNCHPAD (Mode + Galaxy + Difficulty + Daily Mutator)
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
    const curMode = CFG.MODES.find(x => x.id === d.mode) || CFG.MODES[0];
    document.getElementById('mode-desc').textContent = curMode.desc;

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

  // 4. HANGAR (16 Classes w/ Mastery + 18 Vehicles + Skins + Laser/Trail/Kill FX)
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
        const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 52; cv.height = 52; cv.style.borderColor = c.color;
        PREV.register(cv, 'weapon', c.startWeapon, c.color, wep.icon);
        const inf = document.createElement('div'); inf.className = 'loadout-body';
        inf.innerHTML = `<div class="loadout-title" style="color:${c.color}">${c.name} <span class="loadout-tag">MASTERY LV.${mast.lv}</span> <span class="loadout-tag">${wep.icon} ${wep.name}</span></div><div class="loadout-meta"><b>Passive:</b> ${c.passive}<br><b>[E] (${c.activeCd}s):</b> ${c.activeName} — ${c.activeDesc}</div>`;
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
        const cv = document.createElement('canvas'); cv.width = 42; cv.height = 42;
        const g = cv.getContext('2d'), img = SPR.getSprite(v.sprite);
        const nw = img.naturalWidth || img.width || 42, nh = img.naturalHeight || img.height || 42;
        g.imageSmoothingEnabled = nw > 96; const sc = Math.min(36 / nw, 36 / nh);
        g.drawImage(img, (42 - nw * sc) / 2, (42 - nh * sc) / 2, nw * sc, nh * sc);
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
        const owned = d.owned.skins.includes(s.id), eq = d.equipped.skins === s.id;
        const rLock = s.minRank && rInfo.rankNum < s.minRank && !owned;
        const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
        const sw = document.createElement('div'); sw.className = 'item-swatch';
        const cv = document.createElement('canvas'); cv.width = 42; cv.height = 42;
        const g = cv.getContext('2d'), img = SPR.getActiveShipSprite(s, getActiveVehicle());
        const nw = img.naturalWidth || img.width || 42, nh = img.naturalHeight || img.height || 42;
        g.imageSmoothingEnabled = nw > 96; const sc = Math.min(36 / nw, 36 / nh);
        g.drawImage(img, (42 - nw * sc) / 2, (42 - nh * sc) / 2, nw * sc, nh * sc);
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
        const hdr = document.createElement('div'); hdr.className = 'section-label'; hdr.style.marginTop = '4px'; hdr.textContent = label;
        body.appendChild(hdr);
        for (const item of CFG.COSMETICS[cat]) {
          const owned = d.owned[cat].includes(item.id), eq = d.equipped[cat] === item.id;
          const row = document.createElement('div'); row.className = 'loadout-row' + (eq ? ' equipped' : '');
          const sw = document.createElement('div'); sw.className = 'item-swatch';
          if (cat === 'lasers') sw.innerHTML = `<div style="width:8px;height:28px;border-radius:4px;background:${item.outer === 'PRISM' ? 'linear-gradient(#38e8ff,#ff44ee,#ffe44d)' : item.outer}"></div>`;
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

  // 5. CONSTELLATION SKILL TREE (4 Branches × 6 Nodes + Capstones + Visual Demos!)
  function renderTree() {
    PREV.clearAll();
    const d = STORE.get(); syncCredits();
    const tabs = document.getElementById('tree-tabs'); tabs.innerHTML = '';
    for (const br of CFG.SKILL_TREE.branches) {
      const b = document.createElement('button');
      b.className = 'tab-btn' + (curTreeBr === br.id ? ' active' : '');
      b.style.color = curTreeBr === br.id ? br.color : '';
      b.textContent = br.name;
      b.onclick = () => { curTreeBr = br.id; AUDIO.playSfx('coin', 0.55); renderTree(); };
      tabs.appendChild(b);
    }

    const br = CFG.SKILL_TREE.branches.find(x => x.id === curTreeBr) || CFG.SKILL_TREE.branches[0];
    const list = document.getElementById('tree-nodes'); list.innerHTML = '';
    for (const nd of br.nodes) {
      const rk = d.skillNodes[nd.id] || 0, maxed = rk >= nd.max;
      const reqOk = !nd.req || (d.skillNodes[nd.req] || 0) > 0;
      const cost = Math.round(nd.cost * (1 + rk * 0.55));
      const canBuy = !maxed && reqOk && d.credits >= cost;

      const row = document.createElement('div');
      row.className = 'loadout-row' + (nd.keystone ? ' keystone' : (rk > 0 ? ' equipped' : ''));

      const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 48; cv.height = 48; cv.style.borderColor = br.color;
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

  // 6. INFINITE BOUNTIES & MILESTONES
  function renderMissions() {
    const d = STORE.get(); syncCredits();
    document.querySelectorAll('#mission-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.mtab === curMTab));
    const list = document.getElementById('missions-list'); list.innerHTML = '';

    if (curMTab === 'bounties') {
      for (const b of d.bounties) {
        const cur = Math.min(b.goalDelta, Math.max(0, (d.stats[b.stat] || 0) - b.startVal));
        const ready = cur >= b.goalDelta, pct = Math.min(100, (cur / b.goalDelta) * 100);
        const row = document.createElement('div'); row.className = 'loadout-row' + (ready ? ' ready' : '');
        row.innerHTML = `<div class="loadout-body"><div class="loadout-title">∞ ${b.title} <span class="loadout-tag">${cur}/${b.goalDelta}</span></div><div class="loadout-meta">${b.desc} (Auto-replaces infinitely when claimed!)</div><div class="m-prog-wrap"><div class="m-prog-fill" style="width:${pct}%"></div></div></div><div class="loadout-act"></div>`;
        const btn = document.createElement('button');
        btn.className = ready ? 'item-btn btn-claim' : 'item-btn btn-locked';
        btn.textContent = ready ? `CLAIM +${b.reward}✦` : `+${b.reward} ✦`;
        btn.disabled = !ready;
        btn.onclick = () => { STORE.claimBounty(b.uid); AUDIO.playSfx('victory', 0.95); renderMissions(); };
        row.querySelector('.loadout-act').appendChild(btn); list.appendChild(row);
      }
    } else {
      for (const m of CFG.MISSIONS) {
        const cur = Math.min(m.goal, d.stats[m.stat] || 0), claimed = d.claimedMissions.includes(m.id), ready = !claimed && cur >= m.goal;
        const pct = Math.min(100, (cur / m.goal) * 100);
        const row = document.createElement('div'); row.className = 'loadout-row' + (ready ? ' ready' : '');
        if (claimed) row.style.opacity = '0.55';
        row.innerHTML = `<div class="loadout-body"><div class="loadout-title">${m.title} <span class="loadout-tag">${cur}/${m.goal}</span></div><div class="loadout-meta">${m.desc}</div><div class="m-prog-wrap"><div class="m-prog-fill" style="width:${pct}%"></div></div></div><div class="loadout-act"></div>`;
        const btn = document.createElement('button');
        if (claimed) { btn.className = 'item-btn btn-equipped'; btn.textContent = '✓ CLAIMED'; btn.disabled = true; }
        else if (ready) { btn.className = 'item-btn btn-claim'; btn.textContent = `CLAIM +${m.reward}✦`; btn.onclick = () => { d.claimedMissions.push(m.id); STORE.addCredits(m.reward); STORE.save(); AUDIO.playSfx('victory', 0.95); renderMissions(); }; }
        else { btn.className = 'item-btn btn-locked'; btn.textContent = `+${m.reward} ✦`; btn.disabled = true; }
        row.querySelector('.loadout-act').appendChild(btn); list.appendChild(row);
      }
    }
  }

  // 7. GALACTIC CODEX (104 Power-Ups, 52 Relics, 20 Synergies, 10 Bosses!)
  function renderCodex() {
    const d = STORE.get();
    document.querySelectorAll('#codex-tabs .tab-btn').forEach(b => b.classList.toggle('active', b.dataset.ctab === curCTab));
    const list = document.getElementById('codex-list'); list.innerHTML = '';

    if (curCTab === 'powerups') {
      document.getElementById('codex-count').textContent = `${d.discovered.powerups.length}/${CFG.POWERUPS.length} SEEN`;
      for (const p of CFG.POWERUPS) {
        const seen = d.discovered.powerups.includes(p.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' equipped' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${p.color};font-size:18px;color:${p.color}">${p.icon}</div><div class="loadout-body"><div class="loadout-title" style="color:${p.color}">${p.name} <span class="loadout-tag">${p.category}</span></div><div class="loadout-meta">${p.desc}</div></div>`;
        list.appendChild(row);
      }
    } else if (curCTab === 'relics') {
      document.getElementById('codex-count').textContent = `${d.discovered.relics.length}/${CFG.RELICS.length} SEEN`;
      for (const r of CFG.RELICS) {
        const seen = d.discovered.relics.includes(r.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' equipped' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${r.color};font-size:18px;color:${r.color}">◆</div><div class="loadout-body"><div class="loadout-title" style="color:${r.color}">${r.name} <span class="loadout-tag">${r.rarity}</span></div><div class="loadout-meta">${r.desc}</div></div>`;
        list.appendChild(row);
      }
    } else if (curCTab === 'synergies') {
      document.getElementById('codex-count').textContent = `${d.discovered.synergies.length}/${CFG.SYNERGIES.length} FORGED`;
      for (const s of CFG.SYNERGIES) {
        const seen = d.discovered.synergies.includes(s.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' keystone' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:${s.color};font-size:18px;color:${s.color}">⚡</div><div class="loadout-body"><div class="loadout-title" style="color:${s.color}">${s.name} <span class="loadout-tag">${s.req.join(' + ').toUpperCase()}</span></div><div class="loadout-meta">${s.desc}</div></div>`;
        list.appendChild(row);
      }
    } else {
      document.getElementById('codex-count').textContent = `${d.discovered.bosses.length}/${CFG.BOSSES.length} SLAIN`;
      for (const b of CFG.BOSSES) {
        const seen = d.discovered.bosses.includes(b.id);
        const row = document.createElement('div'); row.className = 'loadout-row' + (seen ? ' equipped' : '');
        row.innerHTML = `<div class="item-swatch" style="border-color:#ff1a3c;font-size:15px;color:#ff1a3c">#${b.index}</div><div class="loadout-body"><div class="loadout-title" style="color:#ffe44d">${b.name} <span class="loadout-tag">THEME: ${b.bgm}</span></div><div class="loadout-meta">${b.subtitle} • Bounty: +${b.bounty} ✦</div></div>`;
        list.appendChild(row);
      }
    }
  }

  // 8. FULL SETTINGS MENU (AUDIO, GPU/TOASTER TIER, RESET PROGRESS!)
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
    const chkPure = document.getElementById('chk-pure'); chkPure.checked = !!d.pureMode;

    const applySet = () => {
      s.gfxMode = Number(selGfx.value); s.shakeMult = Number(selShake.value);
      s.crtOn = chkCrt.checked; s.showFps = chkFps.checked; s.showPopups = chkPop.checked;
      d.pureMode = chkPure.checked;
      STORE.save(); if (onSettingsChangedCb) onSettingsChangedCb();
    };
    selGfx.onchange = applySet; selShake.onchange = applySet;
    chkCrt.onchange = applySet; chkFps.onchange = applySet; chkPop.onchange = applySet; chkPure.onchange = applySet;

    document.getElementById('lbl-save-path').textContent = 'Save File: ' + (window.__SAVE_PATH__ || 'LocalStorage');
    const rstBtn = document.getElementById('btn-reset-save');
    rstBtn.textContent = '⚠ RESET ALL PROGRESS';
    rstBtn.onclick = () => {
      if (!resetArmed) {
        resetArmed = true;
        rstBtn.textContent = '⚠ CLICK AGAIN TO PERMANENTLY WIPE SAVE!';
        AUDIO.playSfx('boss_warn', 0.6);
      } else {
        STORE.resetAll();
        AUDIO.syncSettings(STORE.get().settings);
        if (onSettingsChangedCb) onSettingsChangedCb();
        resetArmed = false;
        showScreen('home');
      }
    };
  }

  // 9. 4-CARD DRAFT WITH REROLL, BANISH & LIVE VISUAL DEMOS
  function showDraft(title, build, choices, onPick, onReroll, onBanish) {
    PREV.clearAll();
    draftChoices = choices; onDraftPickCb = onPick; onDraftRerollCb = onReroll; onDraftBanishCb = onBanish; banishArmed = false;

    document.getElementById('draft-title').textContent = title;
    document.getElementById('draft-sub').textContent = 'Live previews show each effect! Click or press [1]-[4]';

    const bar = document.getElementById('draft-build-bar'); bar.innerHTML = '';
    for (const pill of ROGUE.getBuildPills(build)) {
      const sp = document.createElement('span'); sp.className = 'build-pill' + (pill.isSyn ? ' syn' : ''); sp.textContent = pill.text; bar.appendChild(sp);
    }

    const wrap = document.getElementById('draft-cards'); wrap.innerHTML = '';
    choices.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.className = `draft-card rarity-${c.rarity}`;
      const dw = document.createElement('div'); dw.className = 'draft-demo-wrap';
      const cv = document.createElement('canvas'); cv.className = 'mini-demo'; cv.width = 56; cv.height = 56; cv.style.borderColor = c.color;
      PREV.register(cv, c.kind, c.id, c.color, c.icon);
      const kp = document.createElement('div'); kp.className = 'draft-key-pill'; kp.style.color = c.color; kp.style.borderColor = c.color; kp.textContent = String(idx + 1);
      dw.appendChild(cv); dw.appendChild(kp);

      const bd = document.createElement('div'); bd.className = 'draft-card-body';
      bd.innerHTML = `<div class="draft-card-top"><span class="draft-card-name" style="color:${c.color}">${c.icon} ${c.name}</span><span class="draft-badge">${c.badge}</span></div><div class="draft-card-desc">${c.desc}</div>${c.synHint ? `<div class="draft-syn-tag">${c.synHint}</div>` : ''}`;
      btn.appendChild(dw); btn.appendChild(bd);
      btn.onclick = () => {
        if (banishArmed) {
          if (build.banishes > 0 && c.kind !== 'synergy' && onDraftBanishCb) onDraftBanishCb(c);
        } else pickDraftIndex(idx);
      };
      wrap.appendChild(btn);
    });

    const rr = document.getElementById('btn-draft-reroll');
    rr.textContent = `🎲 REROLL (${build.rerolls})`; rr.disabled = build.rerolls <= 0;
    rr.onclick = () => { if (build.rerolls > 0 && onDraftRerollCb) onDraftRerollCb(); };

    const bn = document.getElementById('btn-draft-banish');
    bn.textContent = `🚫 BANISH (${build.banishes})`; bn.disabled = build.banishes <= 0;
    bn.classList.remove('active');
    bn.onclick = () => {
      if (build.banishes <= 0) return;
      banishArmed = !banishArmed;
      bn.classList.toggle('active', banishArmed);
      document.querySelectorAll('.draft-card').forEach(el => el.classList.toggle('banish-armed', banishArmed));
      document.getElementById('draft-sub').textContent = banishArmed ? 'BANISH ARMED: Click a card to remove it from this run!' : 'Click a card or press [1]-[4]';
    };

    document.getElementById('draft-synergy-hint').textContent = `SYNERGIES: ${build.synergies.size}`;
    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === 'draft');
  }

  function pickDraftIndex(idx) {
    if (!screens.draft.classList.contains('active') || !draftChoices[idx]) return;
    const chosen = draftChoices[idx]; draftChoices = [];
    hideOverlay();
    if (onDraftPickCb) onDraftPickCb(chosen);
  }

  // 10. INTERMISSION ROUTE / BLACK MARKET MERCHANT / VOID SHRINE
  function showEventScreen(title, sub, player, cards, showContinue, onContinue) {
    PREV.clearAll();
    syncCredits();
    document.getElementById('event-title').textContent = title;
    document.getElementById('event-sub').textContent = sub;
    document.getElementById('ev-hp').textContent = `${player.lives}/${player.maxLives}`;
    document.getElementById('ev-shd').textContent = String(player.shieldHp);

    const body = document.getElementById('event-body'); body.innerHTML = '';
    for (const c of cards) {
      const row = document.createElement('div'); row.className = 'loadout-row';
      if (c.borderColor) row.style.borderColor = c.borderColor;
      row.innerHTML = `<div class="item-swatch" style="border-color:${c.color};font-size:20px;color:${c.color}">${c.icon || '✦'}</div><div class="loadout-body"><div class="loadout-title" style="color:${c.color}">${c.name} ${c.badge ? `<span class="loadout-tag">${c.badge}</span>` : ''}</div><div class="loadout-meta">${c.desc}</div></div><div class="loadout-act"></div>`;
      const btn = document.createElement('button');
      btn.className = c.disabled ? 'item-btn btn-locked' : 'item-btn';
      btn.textContent = c.btnText || 'SELECT';
      btn.disabled = !!c.disabled;
      btn.onclick = () => { if (c.onClick) c.onClick(); };
      row.querySelector('.loadout-act').appendChild(btn);
      body.appendChild(row);
    }

    const cont = document.getElementById('btn-event-continue');
    cont.style.display = showContinue ? 'block' : 'none';
    cont.onclick = () => { hideOverlay(); if (onContinue) onContinue(); };

    overlay.classList.add('visible');
    for (const k of Object.keys(screens)) screens[k].classList.toggle('active', k === 'event');
  }

  function showGameOver(summary) {
    document.getElementById('go-title').textContent = summary.newHigh ? 'NEW HIGH SCORE!' : 'MISSION ENDED';
    document.getElementById('go-title').style.color = summary.newHigh ? '#ffe44d' : '#ff1a3c';
    document.getElementById('go-stats').innerHTML = `
      <div><span>SCORE</span><b>${summary.score.toLocaleString()}</b></div>
      <div><span>STAGE</span><b>${summary.stage} (${summary.mode})</b></div>
      <div><span>KILLS</span><b>${summary.kills}</b></div>
      <div><span>MAX COMBO</span><b>${summary.maxCombo}x</b></div>
      <div><span>THREAT LV</span><b>LV.${summary.threatLv}</b></div>
      <div><span>BOSSES SLAIN</span><b>${summary.bossesSlain}</b></div>
    `;
    const bw = document.getElementById('go-build'); bw.innerHTML = '';
    if (summary.build) for (const pill of ROGUE.getBuildPills(summary.build)) { const sp = document.createElement('span'); sp.className = 'build-pill' + (pill.isSyn ? ' syn' : ''); sp.textContent = pill.text; bw.appendChild(sp); }
    document.getElementById('go-credits').textContent = `+${summary.creditsEarned.toLocaleString()} ✦`;
    document.getElementById('go-xp').textContent = `+${summary.xpEarned.toLocaleString()} XP`;
    const ru = document.getElementById('go-rankup');
    if (summary.rankResult && summary.rankResult.leveledUp) {
      ru.textContent = `★ RANK UP! ${summary.rankResult.newRank.name} (+${summary.rankResult.bonusCredits} ✦ BONUS!)`;
      ru.classList.add('show');
    } else ru.classList.remove('show');
    showScreen('gameover');
  }

  function tickPreview(dt) {
    if (!overlay.classList.contains('visible')) return;
    PREV.tick(dt, true);
    if (!screens.home.classList.contains('active')) return;
    previewPhase += dt;
    const pc = document.getElementById('preview-canvas');
    const g = pc.getContext('2d');
    g.clearRect(0, 0, pc.width, pc.height);
    const d = STORE.get();
    const skin = CFG.COSMETICS.skins.find(s => s.id === d.equipped.skins) || CFG.COSMETICS.skins[0];
    const veh = getActiveVehicle(), trail = CFG.COSMETICS.trails.find(s => s.id === d.equipped.trails) || CFG.COSMETICS.trails[0];
    const laser = CFG.COSMETICS.lasers.find(s => s.id === d.equipped.lasers) || CFG.COSMETICS.lasers[0];
    const cx = pc.width / 2, cy = pc.height / 2 + Math.sin(previewPhase * 3.5) * 3;
    const ly = ((previewPhase * 110) % 36);
    g.fillStyle = laser.outer === 'PRISM' ? `hsl(${(previewPhase * 180) % 360},95%,62%)` : laser.outer;
    g.fillRect(cx - 2.5, cy - 18 - ly, 5, 11); g.fillStyle = '#fff'; g.fillRect(cx - 1, cy - 17 - ly, 2, 7);
    for (let i = 0; i < 4; i++) { g.fillStyle = trail.colors[(Math.floor(previewPhase * 12) + i) % trail.colors.length]; g.fillRect(cx - 4 + (i - 1.5) * 3, cy + 17 + ((previewPhase * 50 + i * 6) % 11), 3, 4); }
    const img = SPR.getActiveShipSprite(skin, veh);
    const nw = img.naturalWidth || img.width || 48, nh = img.naturalHeight || img.height || 44;
    g.imageSmoothingEnabled = nw > 96; const sc = Math.min(46 / nw, 42 / nh);
    g.drawImage(img, cx - (nw * sc) / 2, cy - (nh * sc) / 2, nw * sc, nh * sc);
  }

  function init(onLaunch, onSettingsChanged) {
    onLaunchCb = onLaunch; onSettingsChangedCb = onSettingsChanged;
    document.getElementById('btn-open-play').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('play'); };
    document.getElementById('btn-open-hangar').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('hangar'); };
    document.getElementById('btn-open-tree').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('tree'); };
    document.getElementById('btn-go-tree').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('tree'); };
    document.getElementById('btn-open-missions').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('missions'); };
    document.getElementById('btn-open-codex').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('codex'); };
    document.getElementById('btn-open-settings').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('settings'); };
    document.getElementById('btn-go-home').onclick = () => { AUDIO.playSfx('coin', 0.65); showScreen('home'); };
    document.getElementById('btn-launch').onclick = () => { AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); if (onLaunchCb) onLaunchCb(); };
    document.getElementById('btn-retry').onclick = () => { AUDIO.ensureWebAudio(); AUDIO.playSfx('stage_start', 0.9); hideOverlay(); if (onLaunchCb) onLaunchCb(); };
    document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { AUDIO.playSfx('coin', 0.55); showScreen('home'); }; });

    document.querySelectorAll('#hangar-tabs .tab-btn').forEach(b => { b.onclick = () => { curHTab = b.dataset.htab; AUDIO.playSfx('coin', 0.55); renderHangar(); }; });
    document.querySelectorAll('#mission-tabs .tab-btn').forEach(b => { b.onclick = () => { curMTab = b.dataset.mtab; AUDIO.playSfx('coin', 0.55); renderMissions(); }; });
    document.querySelectorAll('#codex-tabs .tab-btn').forEach(b => { b.onclick = () => { curCTab = b.dataset.ctab; AUDIO.playSfx('coin', 0.55); renderCodex(); }; });

    document.getElementById('btn-set-test-audio').onclick = () => {
      AUDIO.testAudio((info) => {
        document.getElementById('lbl-audio-status').textContent = info.ok ? `OK (${info.host} • ${info.count} files)` : `ERR: ${info.err}`;
      });
    };
    document.getElementById('btn-set-mods').onclick = () => AUDIO.openCustom();
    document.getElementById('btn-set-reload').onclick = () => AUDIO.reloadAssets();

    runBootSequence();
  }

  return {
    init, showScreen, hideOverlay, showDraft, pickDraftIndex, showEventScreen, showGameOver, tickPreview,
    getActiveClass, getActiveVehicle,
    isDraftOpen: () => overlay.classList.contains('visible') && screens.draft.classList.contains('active')
  };
})();
