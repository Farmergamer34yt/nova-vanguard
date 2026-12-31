// =====================================================================
// NV_DIRECTOR — the systems every mode shares:
//   Battlefield Conditions, the Style meter, Squad Link assists,
//   campaign difficulty, and mission grading (time / hits / style → 3 stars).
// =====================================================================
window.NV_DIRECTOR = (() => {
  'use strict';
  const CFG = window.NV_CONFIG, STORE = window.NV_STORAGE, AUDIO = window.NV_AUDIO, SPR = window.NV_SPRITES, FX = window.NV_FX;
  const RANKS = [['D', 0, '#7c8fb8'], ['C', 90, '#38a8ff'], ['B', 200, '#44ff66'], ['A', 330, '#ffd447'], ['S', 470, '#ff7a1a'], ['SS', 610, '#ff44ee']];
  const LINKS = {
    pilot:   { who: 'THE PILOT',   name: 'STRAFING RUN',    color: '#ff3355', after: null,  desc: 'Damages every enemy on screen, bosses included.' },
    soldier: { who: 'THE SOLDIER', name: 'COVERING FIRE',   color: '#00ffdd', after: null,  desc: 'Erases enemy shots and hits everything nearby.' },
    miner:   { who: 'THE MINER',   name: 'BEDROCK PLATING', color: '#ff9922', after: 'e06', desc: '+2 shields and a repair.' },
    driver:  { who: 'THE DRIVER',  name: 'SLIPSTREAM',      color: '#a855ff', after: 'e08', desc: 'A burst of speed and invulnerability.' },
    hacker:  { who: 'THE HACKER',  name: 'TIME HACK',       color: '#ffe038', after: 'e16', desc: 'Slows every enemy to a crawl.' }
  };
  const DIFF = {
    story:    { name: 'STORY',    hp: 0.75, shield: 2, pay: 1,   color: '#44ff66', desc: 'Bosses have 25% less HP. Start with +2 shields.' },
    standard: { name: 'STANDARD', hp: 1,    shield: 0, pay: 1,   color: '#38e8ff', desc: 'The intended challenge.' },
    hardcore: { name: 'HARDCORE', hp: 1.35, shield: 0, pay: 1.5, color: '#ff3355', desc: 'Bosses have 35% more HP. +50% Starlight and crimson stars.' }
  };

  let run = null, cond = null, val = 0, peak = 0, earned = 0, gauge = 0, rankI = 0, popT = 0, api = null;

  // ---------------- RUN LIFECYCLE ----------------
  // opts: { mode, campaign: level|null, condition: id|'none'|undefined, api }
  function begin(opts) {
    run = { mode: opts.mode, campaign: opts.campaign || null, fixed: opts.condition !== undefined, time: 0, hits: 0 }; val = 0; peak = 0; earned = 0; rankI = 0; gauge = 0.35; api = opts.api;
    FX.reset(); setCondition(opts.condition);
  }
  function setCondition(id, quiet) {
    const list = (CFG.CONDITIONS && CFG.CONDITIONS[run.mode]) || [];
    cond = id === 'none' ? null : (list.find(c => c.id === id) || (id === undefined && list.length && Math.random() < 0.72 ? list[(Math.random() * list.length) | 0] : null));
    if (cond && !quiet) FX.banner(`${cond.icon} ${cond.name}`, cond.desc, cond.color, 2.6);
    return cond;
  }
  // Endless modes roll new weather between floors; campaign and daily runs keep theirs
  function nextFloor() { if (run && !run.campaign && !run.fixed) setCondition(undefined); }
  const has = (id) => !!cond && cond.id === id;
  function end() { run = null; cond = null; api = null; FX.setLow(false); }

  // ---------------- STYLE ----------------
  function style(pts) {
    if (!run) return;
    val = Math.min(720, val + pts); peak = Math.max(peak, val); earned += pts; gauge = Math.min(1, gauge + pts / 760);
    let r = 0; for (let i = 0; i < RANKS.length; i++) if (val >= RANKS[i][1]) r = i;
    if (r > rankI) { popT = 0.5; if (r >= 2) AUDIO.playSfx('rank_up', 0.35); }
    rankI = r;
  }
  function hit() { if (!run) return; run.hits++; val *= 0.45; FX.hurt(); }
  function update(dt, hpLow) {
    if (!run) return; run.time += dt; val = Math.max(0, val - dt * (9 + val * 0.045)); if (popT > 0) popT -= dt; FX.setLow(hpLow);
    let r = 0; for (let i = 0; i < RANKS.length; i++) if (val >= RANKS[i][1]) r = i; rankI = r;
  }
  // Final grade: best moment, minus the damage you took
  function result() {
    if (!run) return { time: 0, hits: 0, rank: 'D', rankI: 0 };
    const v = peak - run.hits * 28; let r = 0; for (let i = 0; i < RANKS.length; i++) if (v >= RANKS[i][1]) r = i;
    return { time: run.time, hits: run.hits, rank: RANKS[r][0], rankI: r, color: RANKS[r][2], condition: cond ? cond.name : null };
  }
  const starsFor = (r) => ({ clear: true, tough: r.hits <= 4, style: r.rankI >= 3 });

  // ---------------- SQUAD LINK ----------------
  const unlocked = (id) => !LINKS[id].after || (STORE.get().campaignEchoesDone || []).includes(LINKS[id].after);
  const bondLv = (id) => Math.min(5, 1 + Math.floor(Math.sqrt(((STORE.get().bonds || {})[id] || 0) / 4)));
  function partner() { const d = STORE.get(), p = d.squadLink; let id = LINKS[p] && unlocked(p) ? p : 'soldier'; if (run && run.campaign && run.campaign.role === id) id = id === 'soldier' ? 'pilot' : 'soldier'; return id; }
  function assist() {
    if (!run || !api || gauge < 1) { if (run) AUDIO.playSfx('coin', 0.25); return false; }
    const id = partner(), L = LINKS[id], d = STORE.get(), pow = 1 + (bondLv(id) - 1) * 0.15; gauge = 0;
    if (!d.bonds) d.bonds = {}; const before = bondLv(id); d.bonds[id] = (d.bonds[id] || 0) + 1; STORE.save();
    AUDIO.playSfx('assist', 0.9); FX.cutIn({ hero: id, who: L.who, name: L.name, color: L.color });
    if (id === 'pilot') { api.strike(1 * pow); FX.shock(270, 330, L.color, 420, 0.6); } else if (id === 'soldier') { api.clear(); api.strike(0.45 * pow); FX.shock(270, 330, L.color, 340, 0.5); }
    else if (id === 'miner') api.guard(2, pow); else if (id === 'driver') api.rush(3.6 * pow); else api.slow(4.6 * pow);
    if (bondLv(id) > before) FX.banner(`BOND LEVEL ${bondLv(id)}`, `${L.who}'s assist grows stronger`, L.color, 1.8);
    return true;
  }

  // ---------------- HUD (identical in every mode) ----------------
  function drawHud(ctx) {
    if (!run) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); const R = RANKS[rankI], nx = RANKS[rankI + 1], x = 10, y = 462;
    ctx.globalAlpha = 0.85; ctx.textBaseline = 'alphabetic';
    const k = nx ? (val - R[1]) / (nx[1] - R[1]) : 1, z = 1 + Math.max(0, popT) * 0.9;
    ctx.textAlign = 'left'; ctx.font = `900 ${Math.round(24 * z)}px Menlo, monospace`; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(R[0], x + 1.5, y + 1.5); ctx.fillStyle = R[2]; ctx.fillText(R[0], x, y);
    ctx.fillStyle = 'rgba(6,10,26,0.8)'; ctx.fillRect(x, y + 6, 46, 4); ctx.fillStyle = R[2]; ctx.fillRect(x, y + 6, 46 * k, 4);
    const id = partner(), L = LINKS[id], cx = x + 23, cy = y + 42, full = gauge >= 1, img = SPR.getSprite(`portraits/${id}${full ? '_happy' : ''}`);
    ctx.fillStyle = 'rgba(6,10,26,0.82)'; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 6.2832); ctx.fill();
    ctx.imageSmoothingEnabled = false; ctx.globalAlpha = full ? 1 : 0.5; ctx.drawImage(img, cx - 14, cy - 14, 28, 28); ctx.globalAlpha = 0.95;
    ctx.lineWidth = 4; ctx.strokeStyle = '#1b2546'; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, 6.2832); ctx.stroke(); ctx.strokeStyle = L.color; ctx.beginPath(); ctx.arc(cx, cy, 22, -1.5708, -1.5708 + 6.2832 * gauge); ctx.stroke();
    if (full) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, 26 + Math.sin(run.time * 6) * 1.6, 0, 6.2832); ctx.stroke(); }
    ctx.textAlign = 'center'; ctx.font = '900 9px Menlo, monospace'; ctx.fillStyle = full ? '#fff' : '#8fa4ce'; ctx.fillText(full ? '[R] LINK!' : '[R]', cx, cy + 37);
    if (cond) { ctx.textAlign = 'left'; ctx.fillStyle = cond.color; ctx.font = '900 13px Menlo, monospace'; ctx.fillText(cond.icon, x + 34, y - 4); }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  }

  const diff = () => DIFF[STORE.get().campDiff] || DIFF.standard;
  const level = () => (run && run.campaign ? diff() : DIFF.standard); // free play is always standard
  // One fixed challenge per calendar day, the same for everyone
  function daily() {
    const modes = Object.keys(CFG.CONDITIONS || {}), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000), mode = modes[day % modes.length], list = CFG.CONDITIONS[mode];
    return { day, mode, cond: list[Math.floor(day / modes.length) % list.length], done: STORE.get().dailyDone === day, reward: 400 };
  }
  return { begin, end, setCondition, nextFloor, has, cond: () => cond, style, hit, update, result, starsFor, assist, drawHud, LINKS, DIFF, diff, level, unlocked, bondLv, partner, daily, isRunning: () => !!run, linkReady: () => !!run && gauge >= 1, fill: () => { gauge = 1; } };
})();
