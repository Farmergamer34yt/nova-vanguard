#!/usr/bin/env node
// Headless end-to-end test: boots the real game in Chrome and plays it. No npm dependencies (Node 22+).
// Usage: node tools/smoke-test.mjs [--shots DIR] [--only TEXT] [--mortal]      CHROME=/path/to/chrome to override
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { serve } from './dev-server.mjs';

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const SHOTS = arg('--shots'), ONLY = arg('--only');
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && fs.existsSync(p));
if (!CHROME) { console.error('Chrome not found. Set CHROME=/path/to/chrome'); process.exit(2); }
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}`;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'nv-smoke-'));
const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--mute-audio', '--window-size=700,920', ...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
const bye = (code) => { proc.kill(); srv.close(); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); } catch {} process.exit(code); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(path.join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
let id = 0; const wait = new Map(), errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') { const e = d.params.exceptionDetails; errors.push(e.exception?.description || e.text); } };
const cdp = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (code) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed'); return r.result.result.value; };
const shot = async (name) => { if (!SHOTS) return; await run(`if (!document.getElementById('still')) { const s = document.createElement('style'); s.id = 'still'; s.textContent = '*{animation:none!important;transition:none!important}'; document.head.appendChild(s); } render()`); const r = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64')); };

await cdp('Runtime.enable'); await cdp('Page.enable');
// Take over requestAnimationFrame so minutes of play simulate in moments
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
  let cb = null, now = performance.now(); window.requestAnimationFrame = (f) => { cb = f; return 1; };
  const down = new Set();
  window.key = (k, on) => { if (on === down.has(k)) return; on ? down.add(k) : down.delete(k); window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { key: k })); };
  window.tap = (k) => { key(k, true); step(1); key(k, false); };
  window.keysUp = () => { for (const k of [...down]) key(k, false); };
  window.hold = (want) => { for (const k of [...down]) if (!want.includes(k)) key(k, false); for (const k of want) key(k, true); };
  window.step = (n = 1) => { for (let i = 0; i < n; i++) { now += 1000 / 60; const f = cb; cb = null; if (f) f(now); } };
  window.render = () => step(2);
  window.pickDraft = () => { let n = 0; while (NV_UI.isDraftOpen() && n++ < 40) { document.querySelector('#draft-cards .draft-card').click(); step(2); } };
})();` });
await cdp('Page.navigate', { url: base + '/src/index.html' });
for (let i = 0; i < 100; i++) { await sleep(150); if (await run(`if (!window.NV_UI) return false; step(3); return document.getElementById('screen-home').classList.contains('active') && NV_SPRITES.getLoadProgress() >= 1;`).catch(() => false)) break; }

let fails = 0;
async function test(name, fn) {
  if (ONLY && !name.toLowerCase().includes(ONLY.toLowerCase())) return;
  const before = errors.length; let msg = '', ok = true;
  try { msg = (await fn()) || ''; } catch (e) { ok = false; msg = e.message; }
  if (errors.length > before) { ok = false; msg += ' | ' + errors.slice(before, before + 2).join(' | '); }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${msg ? '  — ' + msg : ''}`); if (!ok) fails++;
}
const assert = (c, m) => { if (!c) throw new Error(m); };

await test('boot reaches the home screen', async () => { assert(await run(`return document.getElementById('screen-home').classList.contains('active')`), 'home not active'); await shot('home'); });
await test('every sprite and sound named in data exists', async () => {
  const miss = await run(`const u = __ASSET_URLS__, a = __AUDIO_URLS__, C = NV_CONFIG, m = [];
    const s = [...C.VEHICLES, ...C.ROVERS, ...C.BOSSES, ...C.LABYRINTH.bosses, ...C.SUBTERRA.rigs, ...C.SUBTERRA.bosses, ...C.DRIFT.cars, ...C.DRIFT.bosses, ...C.CROSSING.kits, ...C.CROSSING.bosses].map(x => x.sprite).concat(C.CAMPAIGN_ECHOES.levels.map(l => l.bossSprite).filter(Boolean));
    for (const k of s) if (!u[k]) m.push(k); for (const b of C.BOSSES) if (!a[b.bgm]) m.push(b.bgm);
    for (const src of ['subterra', 'drift', 'crossing', 'rover', 'labyrinth', 'engine', 'campaign', 'fx', 'director', 'ui']) { const t = await (await fetch('js/' + src + '.js')).text(); for (const x of t.matchAll(/(?:playSfx|playBgm)\\('([a-z_0-9]+)'/g)) if (!a[x[1]]) m.push(x[1]); }
    return [...new Set(m)];`); assert(!miss.length, 'missing: ' + miss.join(', '));
});
await test('every power-up and skill effect key is read by its engine', async () => {
  const dead = await run(`const C = NV_CONFIG, out = [];
    for (const [m, f, tree] of [['SUBTERRA', 'subterra', 'subterra'], ['DRIFT', 'drift', 'drift'], ['CROSSING', 'crossing', 'crossing']]) { const t = await (await fetch('js/' + f + '.js')).text(); const ks = new Set();
      for (const o of [...C[m].powerups, ...(C[m].rigs || C[m].cars || C[m].kits), ...C.SKILL_TREE[tree].nodes]) for (const k of Object.keys(o.fx || {})) ks.add(k); for (const k of ks) if (!t.includes("'" + k + "'")) out.push(k); }
    return out;`); assert(!dead.length, 'unused: ' + dead.join(', '));
});
await test('skill nodes, mastery and gems survive a restart', async () => {
  const r = await run(`const d = NV_STORAGE.get(); d.skillNodes.sa1 = 2; d.skillNodes.lv1 = 1; d.classMastery.vanguard = 777; d.gemVault = { aqua: 5 }; NV_STORAGE.save();
    const t = await (await fetch('js/storage.js')).text(); const w = { NV_CONFIG, }; const S = new Function('window', t + ';return window.NV_STORAGE')(w).get(); return [S.skillNodes.sa1, S.skillNodes.lv1, S.classMastery.vanguard, S.gemVault.aqua];`);
  assert(JSON.stringify(r) === '[2,1,777,5]', JSON.stringify(r));
});
await test('save code round-trips and rejects junk', async () => {
  assert(await run(`const c = NV_STORAGE.exportCode(), before = NV_STORAGE.get().credits; NV_STORAGE.get().credits = 1; const ok = NV_STORAGE.importCode(c); return ok && NV_STORAGE.get().credits === before && !NV_STORAGE.importCode('NV1:zzzz') && !NV_STORAGE.importCode('{"credits":"x"}') && !NV_STORAGE.importCode('')`), 'mismatch');
});
await test('all menus render', async () => {
  for (const s of ['play', 'rover', 'story', 'hangar', 'tree', 'missions', 'codex', 'settings', 'nexus', 'campaign', 'subterra', 'drift', 'crossing', 'link', 'controls', 'mods', 'savecode']) { await run(`NV_UI.showScreen('${s}'); step(4)`); await shot('menu-' + s); }
  for (const t of ['subterra', 'drift', 'crossing']) { await run(`NV_UI.showScreen('tree'); document.querySelector('[data-stree=${t}]').click(); step(3)`); await shot('web-' + t); }
  await run(`NV_UI.showScreen('campaign'); document.querySelector('[data-ctab=effort]').click(); step(3)`); await shot('campaign-effort');
  await run(`document.querySelector('[data-ctab=missions]').click(); step(2); document.querySelector('[data-ctab=map]').click(); step(40); NV_CAMPAIGN.playCredits(); step(400)`); await shot('credits');
  await run(`NV_UI.toggleDebug(true); step(2); NV_UI.toggleDebug(false); NV_UI.showScreen('home')`);
});
await test('key rebinding remaps, swaps clashes and resets', async () => {
  const r = await run(`NV_UI.showScreen('controls'); const s = NV_STORAGE.get().settings; const btn = (i) => document.querySelectorAll('#bind-list button')[i];
    btn(7).click(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' })); const a = s.keyBinds.e;
    btn(7).click(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' })); const b = [s.keyBinds.e, s.keyBinds.b];
    btn(7).click(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f8' })); const c = s.keyBinds.e; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.getElementById('btn-bind-reset').click(); return [a, b, c, Object.keys(s.keyBinds).length];`);
  assert(JSON.stringify(r) === '["r",["b","r"],"b",0]', JSON.stringify(r));
});
await test('gamepad drives menus and gameplay', async () => {
  const r = await run(`const pad = { connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad];
    const hit = (i) => { pad.buttons[i].pressed = true; step(2); pad.buttons[i].pressed = false; step(2); };
    NV_UI.showScreen('drift'); step(3); hit(13); const foc = document.querySelector('.pad-focus').id; hit(0); step(100);
    const on = NV_DRIFT.isActive(); pad.axes[0] = 1; step(30); const x = NV_DRIFT.inspect().p.x; pad.axes[0] = 0; hit(9); const paused = NV_DRIFT.isPaused(); hit(8); pad.connected = false; step(2); navigator.getGamepads = () => [];
    return [foc, on, x > 0.1, paused, NV_DRIFT.isActive()];`);
  assert(JSON.stringify(r) === '["btn-launch-drift",true,true,true,false]', JSON.stringify(r));
});

const MODES = { ORBITAL: 'orbital', ROVER: 'rover', LABYRINTH: 'labyrinth', SUBTERRA: 'subterra', DRIFT: 'drift', CROSSING: 'crossing' };
await run(`window.quit = () => { for (const m of [NV_SUBTERRA, NV_DRIFT, NV_CROSSING, NV_ROVER, NV_LABYRINTH]) m.stop(); NV_DIRECTOR.end(); NV_FX.reset(); keysUp(); NV_CUTSCENES.finish(); NV_CAMPAIGN.clearActiveLevel(); NV_UI.showScreen('home'); step(2); };
  window.mash = (sec) => { for (let f = 0; f < sec * 60; f++) { if (NV_UI.isDraftOpen()) pickDraft(); if (document.getElementById('screen-gameover').classList.contains('active')) break; hold([' ', ['a', 'd', 'w', 's'][(f / 25 | 0) % 4]]); step(1); } keysUp(); };
  for (const m of [NV_SUBTERRA, NV_DRIFT, NV_CROSSING, NV_ROVER, NV_LABYRINTH]) m.setGodMode(true);`);
for (const [M, m] of Object.entries(MODES)) await test(`${m}: all 5 conditions and all 5 squad links`, async () => {
  const r = await run(`const out = []; NV_STORAGE.get().campaignEchoesDone = ['e06', 'e08', 'e16']; for (const c of NV_CONFIG.CONDITIONS['${M}']) { NV_UI.launchMode('${M}'); step(3); pickDraft(); NV_DIRECTOR.setCondition(c.id); mash(2); if (!NV_DIRECTOR.has(c.id)) out.push('lost ' + c.id); mash(9);
      quit(); }
    let i = 0; for (const p of Object.keys(NV_DIRECTOR.LINKS)) { NV_STORAGE.get().squadLink = p; NV_UI.launchMode('${M}'); step(3); pickDraft(); mash(3); const b = NV_STORAGE.get().bonds[p] || 0; NV_DIRECTOR.fill(); tap('r'); step(20); if ((NV_STORAGE.get().bonds[p] || 0) !== b + 1) out.push('no assist ' + p); mash(2); quit(); }
    NV_STORAGE.get().campaignEchoesDone = []; NV_STORAGE.get().squadLink = 'soldier'; return out;`); assert(!r.length, r.join(', '));
});
await test('chapter card, war map, difficulty and grades', async () => {
  const r = await run(`const L = NV_CONFIG.CAMPAIGN_ECHOES.levels, d = NV_STORAGE.get(); NV_UI.showScreen('campaign'); step(3); document.querySelector('[data-diff=hardcore]').click(); NV_CAMPAIGN.startCampaignLevel(L[0]); step(5); const pro = NV_CUTSCENES.isActive() && !NV_FX.isBusy(); NV_CUTSCENES.finish(); step(30); const busy = NV_FX.isBusy(); step(240); const cs = NV_CUTSCENES.isActive(); NV_CUTSCENES.finish(); step(3); quit();
    NV_CAMPAIGN.handleCampaignVictory(L[0], { time: 71, hits: 2, rank: 'A', rankI: 3, color: '#ffd447' }); NV_CUTSCENES.finish(); step(60); const g = d.campGrades.e01, stars = NV_CAMPAIGN.totalStars(), on = document.querySelectorAll('#cv-grade .on').length; return [pro, busy, cs, d.campDiff, g.hard, g.tough, g.style, stars, on];`);
  assert(JSON.stringify(r) === '[true,true,true,"hardcore",true,true,true,3,3]', JSON.stringify(r)); await shot('victory'); await run(`const d = NV_STORAGE.get(); d.campDiff = 'standard'; d.campaignEchoesDone = []; d.campGrades = {}; quit()`);
});
await test('the whole story plays from prologue to after the credits', async () => {
  const r = await run(`const C = NV_CONFIG.CAMPAIGN_ECHOES, u = __ASSET_URLS__, bad = []; const ch = NV_STAGE.chapters(C);
    for (const id of NV_SCENES.list()) if (!ch.some(c => c.lines.some(l => l.backdrop === id))) bad.push('unused scene ' + id);
    for (const h of ['pilot', 'soldier', 'hacker', 'miner', 'driver', 'rook']) for (const e of ['', '_talk', '_blink', '_happy', '_angry', '_shock', '_sad']) for (const d of ['busts', 'portraits']) if (!u[d + '/' + h + e]) bad.push(d + '/' + h + e);
    for (const c of ch) for (const l of c.lines) { if (!l.backdrop || !NV_SCENES.has(l.backdrop)) bad.push(c.id + ' backdrop ' + l.backdrop); if (l.text.length > 185) bad.push(c.id + ' line too long'); }
    const d = NV_STORAGE.get(); d.campaignEchoesDone = C.levels.map(l => l.id); NV_UI.showScreen('campaign'); step(2); document.querySelector('[data-ctab=story]').click(); step(2); const rows = document.querySelectorAll('.story-row').length; document.querySelector('.story-watch').click();
    let n = 0, titles = new Set(); while (NV_CUTSCENES.isActive() && n < 900) { titles.add(document.getElementById('cs-title').textContent); step(2); NV_CUTSCENES.advance(); step(2); NV_CUTSCENES.advance(); n++; }
    const back = document.getElementById('screen-campaign').classList.contains('active'); d.settings.csAuto = true; NV_CAMPAIGN.playInterlude(C.interludes.find(x => x.id === 'signal')); step(60 * 60); const auto = !NV_CUTSCENES.isActive(); d.settings.csAuto = false;
    NV_CAMPAIGN.playCredits(); let sig = 0; for (let i = 0; i < 90 && !sig; i++) { step(60); sig = NV_CUTSCENES.isActive() ? 1 : 0; } NV_CUTSCENES.finish(); d.campaignEchoesDone = []; quit(); return [bad.join(', '), rows === ch.length, titles.size === ch.length, n === ch.reduce((a, c) => a + c.lines.length, 0), back, auto, sig];`);
  assert(JSON.stringify(r) === '["",true,true,true,true,true,1]', JSON.stringify(r));
});
await test('every power-up has a live demo that runs', async () => {
  const r = await run(`const C = NV_CONFIG, all = [...C.POWERUPS, ...C.LABYRINTH.powerups.map(p => ({ ...p, category: 'LABYRINTH' })), ...C.SUBTERRA.powerups.map(p => ({ ...p, category: 'SUBTERRA' })), ...C.DRIFT.powerups.map(p => ({ ...p, category: 'DRIFT' })), ...C.CROSSING.powerups.map(p => ({ ...p, category: 'CROSSING' }))], bad = [];
    for (const p of all) { for (const k in p.fx) if (!NV_POWERLAB.KNOWN.has(k)) bad.push(p.id + ' has no demo for ' + k); const cv = document.createElement('canvas'); cv.width = 120; cv.height = 75; try { const d = NV_POWERLAB.create(cv, p); for (let i = 0; i < 240; i++) d.step(1 / 30); d.setOn(false); for (let i = 0; i < 60; i++) d.step(1 / 30); } catch (e) { bad.push(p.id + ': ' + e.message); } } return bad;`);
  assert(!r.length, r.join('; '));
});
await test('daily gauntlet: every mode applies its condition and pays once', async () => {
  const modes = await run(`return Object.keys(NV_CONFIG.CONDITIONS)`);
  for (let day = 0; day < modes.length; day++) { // pretend it is the next few days, so the result never depends on today's date
    const r = await run(`const D = NV_DIRECTOR, d = NV_STORAGE.get(), real = Date.now; Date.now = () => real.call(Date) + ${day} * 864e5; for (const m of [NV_SUBTERRA, NV_DRIFT, NV_CROSSING, NV_ROVER, NV_LABYRINTH]) m.setGodMode(true); d.dailyDone = 0; const dy = D.daily(), out = [];
      for (let k = 0; k < 2; k++) { document.getElementById('btn-daily').click(); step(5); pickDraft(); mash(3); out.push(D.has(dy.cond.id)); D.style(700); const A = { ROVER: NV_ROVER, LABYRINTH: NV_LABYRINTH, SUBTERRA: NV_SUBTERRA, DRIFT: NV_DRIFT, CROSSING: NV_CROSSING }[dy.mode]; if (!A) { quit(); break; } A.endRun(); step(30); out.push(document.getElementById('go-grade').textContent.includes('DAILY')); quit(); }
      Date.now = real; return [dy.mode, ...out];`);
    assert(JSON.stringify(r.slice(1)) === (r[0] === 'ORBITAL' ? '[true]' : '[true,true,true,false]'), JSON.stringify(r)); modes.seen = (modes.seen || new Set()).add(r[0]);
  }
  assert(modes.seen.size === modes.length, 'not every mode was tested');
});

// ---------- Bots that win with real controls (god mode only stops deaths, so hits still show difficulty) ----------
await run(`window.BRAVE = ${!process.argv.includes('--mortal')};
window.digBot = (maxSec) => { // walks to gems, opens the gate, then fights by each boss's own rule
  const S = NV_SUBTERRA, DX = [0,1,-1,0,0], DY = [0,0,0,-1,1], K = ['', 'd', 'a', 'w', 's']; let f = 0, arenaF = 0, path = [], replan = 0;
  const route = (I, goal, ok) => { const C = I.COLS, R = I.ROWS, cost = new Float32Array(C * R).fill(1e9), from = new Int16Array(C * R).fill(-1), q = [[0, I.p.r * C + I.p.c]]; cost[I.p.r * C + I.p.c] = 0;
    while (q.length) { q.sort((a, b) => a[0] - b[0]); const [d, i] = q.shift(); if (d > cost[i]) continue; const c = i % C, r = (i / C) | 0; if (goal(c, r)) { const out = []; let j = i; while (from[j] >= 0) { out.unshift(j); j = from[j]; } return out; }
      for (let k = 1; k <= 4; k++) { const nc = c + DX[k], nr = r + DY[k], v = I.tile(nc, nr); if (v === 4 || v === 9 || I.boulders.some(b => b.c === nc && b.r === nr)) continue; const w = v === 5 ? 60 : v === 3 ? 6 : v === 2 ? 3.5 : v === 0 ? 1 : 2, j = nr * C + nc; if (d + w < cost[j]) { cost[j] = d + w; from[j] = i; q.push([d + w, j]); } } } return []; };
  while (S.isActive() && f < maxSec * 60) {
    f++; if (NV_UI.isDraftOpen()) { keysUp(); pickDraft(); continue; }
    const I = S.inspect(), p = I.p, b = I.boss; let go = 0, extra = [];
    if (!I.arena || I.bossDead) {
      if (--replan <= 0 || !path.length) { replan = 30; const L = I.lift; path = I.bossDead ? route(I, (c, r) => c === Math.floor(L.x / I.T) && r === Math.floor(L.y / I.T)) : I.gateOpen ? route(I, (c, r) => c === I.GATE_C && r === I.GATE_R + 1) : route(I, (c, r) => I.tile(c, r) === 6); }
      while (path.length && path[0] === p.r * I.COLS + p.c) path.shift();
      if (path.length) { const c = path[0] % I.COLS, r = (path[0] / I.COLS) | 0; go = c > p.c ? 1 : c < p.c ? 2 : r < p.r ? 3 : 4; if (Math.abs(c - p.c) + Math.abs(r - p.r) !== 1) replan = 0; }
      if (I.mobs.some(m => Math.hypot(m.x - p.x, m.y - p.y) < 130)) extra.push(' ');
    } else {
      arenaF++; const d = I.drops.find(q => !q.fix || p.hp < p.maxHp), T = I.T; let t = b;
      if (b.id === 'memory') t = b.nodes.find(n => n.hp > 0) || b; if (b.id === 'leviathan') t = b.segs[Math.min(4, Math.ceil(b.hp / b.maxHp * 9) - 1)];
      const fetch1 = d && (d.fix || !p.coolant) ? d : null, dx = t.x - p.x, dy = t.y - p.y, face = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 2) : (dy > 0 ? 4 : 3);
      if (window.BRAVE) { // can't die in god mode: walk straight at the target and swing
        const al = Math.min(Math.abs(dx), Math.abs(dy)) < 26, far = Math.hypot(dx, dy), g2 = fetch1 || t, gx = g2.x - p.x, gy = g2.y - p.y;
        if (fetch1) go = Math.abs(gx) > 18 ? (gx > 0 ? 1 : 2) : (gy > 0 ? 4 : 3);
        else if (!al) go = Math.abs(dx) < Math.abs(dy) ? (dx > 0 ? 1 : 2) : (dy > 0 ? 4 : 3);
        else if (far > 95 || p.dir !== face || I.tile(p.c + DX[face], p.r + DY[face]) !== 0) go = face; else if (t === b && far < 70) go = [0, 2, 1, 4, 3][face];
      } else if (p.moving <= 0) { // weigh each step: dodge first, then line up a shot from range
        let best = -1e9; for (let k = 0; k <= 4; k++) { const c = p.c + DX[k], r = p.r + DY[k], v = I.tile(c, r); if (k && (v === 4 || v === 5 || I.boulders.some(q => q.c === c && q.r === r))) continue;
          let s = 0; const x = (c + 0.5) * T, y = (r + 0.5) * T;
          for (const h of [0.08, 0.2, 0.35, 0.5]) for (const q of I.shots) { const e = Math.hypot(q.x + q.vx * h - x, q.y + q.vy * h + (q.g || 0) * h * h / 2 - y); if (e < 40) s -= (40 - e) / 6; }
          for (const q of [b, ...b.segs]) { const e = Math.hypot(q.x - x, q.y - y), near = q === b ? 125 : 70; if (e < near) s -= (near - e) / 7; }
          if (b.id === 'crusher' && (b.st === 'aim' || b.st === 'slam' || b.st === 'track') && Math.abs(b.x - x) < 70) s -= 5; if (b.id === 'excavator' && (b.st === 'aim' || b.st === 'charge') && (b.dir <= 2 ? Math.abs(b.y - y) : Math.abs(b.x - x)) < 56) s -= 8;
          if (b.id === 'gloom' && b.st === 'lunge' && Math.hypot(b.x + b.vx * 0.3 - x, b.y + b.vy * 0.3 - y) < 80) s -= 6; if (b.id === 'magma' && b.st === 'lava' && r > 43 - (b.phase + 1)) s -= 9;
          for (const q of I.boulders) if (q.st !== 'rest' && q.c === c && r > q.r) s -= 2; for (const q of I.echoes) if (Math.hypot(q.x - x, q.y - y) < 46) s -= 6;
          if (v !== 0) s -= 0.5;
          if (fetch1) s -= Math.hypot(fetch1.x - x, fetch1.y - y) / 60; else { s -= Math.min(Math.abs(t.x - x), Math.abs(t.y - y)) / 40; s -= Math.max(0, Math.hypot(t.x - x, t.y - y) - 210) / 60; }
          if (s > best + 0.01) { best = s; go = k; } }
        const al = Math.min(Math.abs(dx), Math.abs(dy)) < 26, ah = I.tile(p.c + DX[face], p.r + DY[face]); if (!go && al && p.dir !== face && !fetch1) go = face; else if (!go && al && ah !== 0 && ah !== 4 && ah !== 5) go = face;
      } else go = p.dir;
      if (p.dashCd <= 0 && p.dir && b.segs.length === 0 && Math.hypot(b.x - p.x, b.y - p.y) < 88 && Math.hypot(p.x + DX[p.dir] * 120 - b.x, p.y + DY[p.dir] * 120 - b.y) > 100) extra.push('shift'); // dash out of trouble
      extra.push(' '); if (b.id === 'gloom' && p.sonarCd <= 0) extra.push('e');
    }
    hold([K[go], ...extra].filter(Boolean)); step(1);
  }
  keysUp(); return { sec: Math.round(f / 60), arena: Math.round(arenaF / 60), won: !S.isActive() };
};
window.driveBot = (maxSec) => {
  const S = NV_DRIFT; let f = 0, bossF = 0, dir = 1;
  while (S.isActive() && f < maxSec * 60) {
    f++; if (NV_UI.isDraftOpen()) { keysUp(); pickDraft(); continue; }
    const I = S.inspect(), p = I.p, b = I.boss, k = []; const zn = p.pos + I.PZ; let tgt = p.x, best = -1e9;
    if (b && !b.dead) bossF++;
    for (let x = -0.8; x <= 0.81; x += 0.16) { let s = -Math.abs(x - p.x) * 0.6 - Math.abs(x) * 0.2;
      for (const o of I.objs) { const d = o.z - zn; if (d < -100 || d > 6500 || o.done) continue; const near = Math.abs(o.x - x) < o.w + 0.24; if (near) { if (o.kind === 'solid' || o.kind === 'gap') s -= 8 * (1 - d / 7000); else if (o.kind === 'traffic' && !p.boosting && d < 3500) s -= 5; else if (o.kind === 'phantom') s += 9; else if (o.kind === 'nitro') s += 1.5; } }
      for (const z of I.zones) { if (z.kind === 'fire') { if (Math.abs(x - z.gap) > z.half - 0.1) s -= 9; } else if (z.w && Math.abs(x - z.x) < z.w + 0.1) s -= 7; }
      for (const q of I.shots) if (q.kind === 'orb' && q.dz < 2600 && Math.abs(q.x - x) < 0.36) s -= 6;
      if (b && !b.dead && (p.nitro > 30 || p.boosting) && !I.shielded) { const bx = b.id === 'hydra' ? I.LANES[b.slots[0]] : b.x; s += 3 - Math.abs(x - bx) * 5; }
      if (s > best) { best = s; tgt = x; } }
    const e = tgt - p.x, drifty = (I.shielded || (!b && p.nitro < 80)) && p.spd > 6000;
    if (drifty) { k.push(' '); if (Math.abs(e) > 0.1) dir = e > 0 ? 1 : -1; else if (Math.abs(p.x) > 0.3) dir = p.x > 0 ? -1 : 1; else if (f % 20 === 0) dir = -dir; if (p.drift < 1.95) k.push(dir > 0 ? 'd' : 'a'); else k.splice(0); }
    else if (Math.abs(e) > 0.06) k.push(e > 0 ? 'd' : 'a');
    if (b && !b.dead) { if ((p.boosting || p.nitro > 35) && !I.shielded && b.intro <= 0) k.push('shift'); if (p.emp <= 0 && b.dz < 6000) k.push('e'); if (p.rockets > 0 && f % 24 === 0 && !I.shielded) k.push('b'); }
    else if (I.event === 'collapse' || I.event === 'rescue') { if (p.nitro > 20 || p.boosting) k.push('shift'); }
    hold(k); step(1);
  }
  keysUp(); return { sec: Math.round(f / 60), boss: Math.round(bossF / 60), won: !S.isActive() };
};
window.crossRun = (id, n = 1) => { const o = NV_CROSSING.start; NV_CROSSING.start = (x) => { NV_CROSSING.start = o; o({ ...x, single: true, bossId: id, district: n }); }; NV_UI.launchMode("CROSSING"); };
// Looks a fraction of a second ahead, hops when the landing is clear, and waits for the line to calm down
window.crossBot = (maxSec) => {
  const S = NV_CROSSING; let f = 0, bossF = 0, wait = 0;
  while (S.isActive() && f < maxSec * 60) {
    f++; if (NV_UI.isDraftOpen()) { keysUp(); pickDraft(); continue; }
    const I = S.inspect(), p = I.p, s = p.spot, x = I.spotX(s), b = I.boss; if (b && !b.dead) bossF++; if (wait-- > 0 || I.phase === 'win') { hold([]); step(1); continue; }
    const safe = (r, px, T = 0.5) => { const row = I.rows[r]; if (!row || px < 6 || px > I.W - 6) return false; const to = I.landing(r, px); if (!to || to.wet) return false; const fz = I.freeze > T;
      if (row.cars) for (let t = 0; t <= T; t += 0.05) if (row.cars.some(c => { const cx = c.x + (fz ? 0 : row.spd * t) + c.w / 2; return Math.abs(cx - (to.c * I.C + I.C / 2)) < c.w / 2 + 15; })) return false;
      if (row.rafts) { const q = I.spotX(to) + row.spd * 0.7; if (q < 20 || q > I.W - 20) return false; } if (row.kind === 'rail' && row.t < T + 0.2 && !fz) return false; if (row.tiles && (row.tiles[to.c] < 0 || (row.tiles[to.c] > 0 && row.tiles[to.c] < 0.4))) return false;
      for (const z of I.zones) if (z.warn < T + 0.2 && (z.kind === 'col' ? z.c === I.toCol(px) : z.r === r && (z.kind === 'row' || z.c === I.toCol(px)))) return false;
      return !I.ghosts.some(g => Math.abs(g.r - r) < 1 && Math.abs(g.x - px) < 50); };
    const here = safe(s.r, x, 0.35), M = [['w', s.r + 1, x], ['a', s.r, x - 45], ['d', s.r, x + 45], ['s', s.r - 1, x]], ok = M.filter(m => safe(m[1], m[2])); let go = null, T = null;
    if (b && !b.dead) T = I.lamps.filter(l => !l.lit).sort((q, w) => Math.abs(q.r - s.r) - Math.abs(w.r - s.r))[0];
    const row = I.rows[s.r], ppl = !T && I.line.length < 7 && row.people.filter(q => !(q.scared > 0) && !row.blocks.some(k => (k - q.c) * (k - s.c) < 0)).sort((q, w) => Math.abs(q.c - s.c) - Math.abs(w.c - s.c))[0]; if (ppl && s.r - I.wall > 3) T = { r: s.r, c: ppl.c };
    const score = (m) => T ? -Math.abs(T.r - m[1]) * 3 - Math.abs(T.c * 45 + 22 - m[2]) / 45 : m[1] * 2 - Math.abs(m[2] - 270) / 900 + (m[0] === window.__bias ? 0.3 : 0);
    if (f % 90 === 0) window.__bias = Math.random() < 0.5 ? 'a' : 'd'; const calm = I.nerve > 32 || !I.line.length, cur = score(['', s.r, x]);
    if (ok.length && (calm || !here)) { ok.sort((q, w) => score(w) - score(q)); if (!here || score(ok[0]) > cur || (!T && f % 40 === 0)) go = ok[0][0]; }
    const k = []; if (!here && p.flare <= 0 && !ok.length) k.push('e'); if (!here && p.dash <= 0 && !ok.length) k.push('shift'); if (I.line.length > 1 && p.whistle <= 0 && row.kind === 'walk' && I.line.some(q => q.spot.r < s.r - 1)) k.push(' '); if (b && b.ph === 2 && p.flare <= 0) k.push('e');
    hold(go ? [...k, go] : k); step(1); hold([]); if (go) { step(1); wait = 7; }
  }
  keysUp(); const I = S.inspect(); return { sec: Math.round(f / 60), boss: Math.round(bossF / 60), won: !S.isActive() && I.p.hp > 0, saved: I.saved, lost: I.lost, hp: I.p.hp, row: I.p.spot.r, len: I.routeLen, phase: I.phase, district: I.district };
};
NV_UI.showScreen('home');`);

const levels = await run(`return NV_CONFIG.CAMPAIGN_ECHOES.levels.map(l => ({ id: l.id, mode: l.mode, title: l.title, boss: l.bossName }))`);
for (const lv of levels.filter(l => l.mode === 'SUBTERRA' || l.mode === 'DRIFT')) await test(`campaign ${lv.id} won with real controls: ${lv.title}`, async () => {
  const bot = lv.mode === 'SUBTERRA' ? 'digBot' : 'driveBot', E = lv.mode === 'SUBTERRA' ? 'NV_SUBTERRA' : 'NV_DRIFT';
  const r = await run(`${E}.setGodMode(${!process.argv.includes('--mortal')}); const lv = NV_CONFIG.CAMPAIGN_ECHOES.levels.find(l => l.id === '${lv.id}'); NV_CAMPAIGN.startCampaignLevel(lv, true); step(2); const r = ${bot}(200); r.cleared = (NV_STORAGE.get().campaignEchoesDone || []).includes('${lv.id}'); if (!r.cleared && ${E}.isActive()) { const I = ${E}.inspect(); r.state = JSON.stringify(I.boss ? { hp: I.boss.hp, st: I.boss.st, id: I.boss.id } : { gems: I.gems, q: I.quota, c: I.p.c, r: I.p.r, pos: I.p.pos, c2: I.collapse, paused: ${E}.isPaused(), heat: I.p.heat, dir: I.p.dir, near: I.tile && [I.tile(I.p.c+1,I.p.r),I.tile(I.p.c-1,I.p.r),I.tile(I.p.c,I.p.r-1),I.tile(I.p.c,I.p.r+1)], bl: I.boulders && I.boulders.filter(b=>Math.abs(b.c-I.p.c)+Math.abs(b.r-I.p.r)<3).map(b=>[b.c,b.r,b.st]) }); ${E}.stop(); } NV_CUTSCENES.finish(); step(2); NV_CUTSCENES.finish(); step(2); NV_CAMPAIGN.clearActiveLevel(); return r;`);
  assert(r.cleared, 'not cleared ' + JSON.stringify(r)); return `${r.sec}s total, boss ${r.arena ?? r.boss}s`;
});
for (const lv of levels.filter(l => l.mode === 'ROVER')) await test(`campaign ${lv.id} boss fight: ${lv.boss}`, async () => {
  const r = await run(`NV_ROVER.setGodMode(true); const lv = NV_CONFIG.CAMPAIGN_ECHOES.levels.find(l => l.id === '${lv.id}'); NV_CAMPAIGN.startCampaignLevel(lv, true); step(20); NV_ROVER.jumpToBoss(); let f = 0, haz = 0;
    while (NV_ROVER.isActive() && f < 240 * 60) { f++; const I = NV_ROVER.inspect(); if (I.bossFx.length) haz++; const k = [' ']; if (I.bossDefeated) k.push('d'); else if (I.SURFACE_Y - I.rov.y > 40) k.push('s'); if (f % 400 === 0) k.push('e'); hold(k); step(1); if (f === 400) window.__mid = 1; }
    keysUp(); const ok = NV_STORAGE.get().campaignEchoesDone.includes(lv.id); NV_CUTSCENES.finish(); step(2); NV_CUTSCENES.finish(); step(2); NV_CAMPAIGN.clearActiveLevel(); NV_ROVER.stop(); const Z = NV_ROVER.inspect(); return { ok, sec: Math.round(f / 60), haz, hp: Z.boss && Z.boss.hp, max: Z.boss && Z.boss.maxHp, wep: Z.rov.wep, x: Z.rov.x - Z.bossGateX, y: Z.SURFACE_Y - Z.rov.y, aim: Z.rov.aimAng };`);
  assert(r.ok, 'not cleared ' + JSON.stringify(r)); return `${r.sec}s`;
});
for (const lv of levels.filter(l => l.mode === 'ORBITAL' || l.mode === 'LABYRINTH')) await test(`campaign ${lv.id} runs: ${lv.title}`, async () => {
  await run(`const lv = NV_CONFIG.CAMPAIGN_ECHOES.levels.find(l => l.id === '${lv.id}'); NV_CAMPAIGN.startCampaignLevel(lv, true); for (let f = 0; f < 1500; f++) { if (NV_UI.isDraftOpen()) pickDraft(); hold([' ', f % 90 < 45 ? 'a' : 'd', ...(f % 300 === 0 ? ['e'] : [])]); step(1); if (document.getElementById('screen-gameover').classList.contains('active')) break; } keysUp(); NV_LABYRINTH.stop(); NV_CUTSCENES.finish(); NV_CAMPAIGN.clearActiveLevel(); NV_UI.showScreen('home'); step(2);`);
});
await test('free play: 8 depths of Subterra', async () => { const r = await run(`NV_SUBTERRA.setGodMode(true); document.getElementById('btn-launch-subterra').click(); step(2); let n = 0, f = 0; while (NV_SUBTERRA.isActive() && n < 8 && f++ < 40000) { pickDraft(); const I = NV_SUBTERRA.inspect(); if (!I.arena) NV_SUBTERRA.jumpToBoss(); else if (!I.bossDead) { step(200); NV_SUBTERRA.killAll(); n++; } else digBot(6); } NV_SUBTERRA.stop(); NV_UI.showScreen('home'); return n;`); assert(r === 8, r + ' depths'); });
await test('free play: 8 sectors of Drift', async () => { const r = await run(`NV_DRIFT.setGodMode(true); document.getElementById('btn-launch-drift').click(); step(2); let n = 0, f = 0; while (NV_DRIFT.isActive() && n < 8 && f++ < 40000) { pickDraft(); const I = NV_DRIFT.inspect(); if (I.phase === 'race') { NV_DRIFT.jumpToBoss(); step(3); } else if (I.phase === 'boss') { step(200); NV_DRIFT.killAll(); n++; } else step(10); } NV_DRIFT.stop(); NV_UI.showScreen('home'); return n;`); assert(r === 8, r + ' sectors'); });

for (const b of await run(`return NV_CONFIG.CROSSING.bosses`)) await test(`crossing ${b.id}: route and boss won with real controls`, async () => {
  const r = await run(`NV_CROSSING.setGodMode(${!process.argv.includes('--mortal')}); crossRun('${b.id}'); step(2); const r = crossBot(240); quit(); return r;`); assert(r.won, 'not cleared ' + JSON.stringify(r)); return JSON.stringify(r);
});
await test('bosses and kills count in every mode, and First Sortie too', async () => {
  const r = await run(`const d = NV_STORAGE.get(), s = d.stats, out = []; s.maxStageCleared = 0; let b = s.totalBossKills; NV_UI.launchMode('CROSSING'); step(3); pickDraft(); NV_CROSSING.jumpToBoss(); step(200); NV_CROSSING.killAll(); out.push(s.totalBossKills - b, s.maxStageCleared); quit();
    const lv = NV_CONFIG.CAMPAIGN_ECHOES.levels.find(l => l.mode === 'ROVER'); b = s.totalBossKills; NV_CAMPAIGN.startCampaignLevel(lv, true); step(20); NV_ROVER.jumpToBoss(); let f = 0; while (NV_ROVER.isActive() && f++ < 14400 && s.totalBossKills === b) { const I = NV_ROVER.inspect(); hold([' ', ...(I.SURFACE_Y - I.rov.y > 40 ? ['s'] : []), ...(f % 400 === 0 ? ['e'] : [])]); step(1); } out.push(s.totalBossKills - b); quit(); d.campaignEchoesDone = [];
    NV_STORAGE.resetAll(); out.push(new Set(NV_STORAGE.get().bounties.map(q => q.stat)).size); return out;`); assert(JSON.stringify(r) === '[1,1,1,3]', JSON.stringify(r));
});
await test('crossing: rushing scatters the line, calling gathers it, the static takes the slow', async () => {
  const r = await run(`NV_CROSSING.setGodMode(false); NV_UI.launchMode('CROSSING'); NV_DIRECTOR.setCondition('none'); step(90); const S = NV_CROSSING, I = () => S.inspect(), st = (q) => ({ shirt: '#fff', skin: '#fff', small: false, spot: { r: 1, c: q }, px: q * 45 + 22, py: 1, inv: 0 });
    for (let i = 0; i < 4; i++) I().line.push(st(2)); for (const q of I().rows.slice(0, 3)) q.blocks.length = q.people.length = 0; tap(' '); const near = I().line.every(f => f.spot.r === I().p.spot.r && f.spot.c === I().p.spot.c);
    let n = 0; while (I().line.length === 4 && n++ < 60) { hold([n % 2 ? 'a' : 'd']); step(10); } keysUp(); const ran = I().line.length; let hp = I().p.hp, k = 0; while (S.isActive() && I().p.hp === hp && k++ < 3000) step(1); const hit = I().p.hp < hp; quit(); return [near, ran, hit];`);
  assert(r[0] && r[1] < 4 && r[2], JSON.stringify(r));
});
await test('free play: 8 districts of Crossing', async () => { const r = await run(`NV_CROSSING.setGodMode(true); document.getElementById('btn-launch-crossing').click(); step(2); let n = 0, f = 0; while (NV_CROSSING.isActive() && n < 8 && f++ < 40000) { pickDraft(); const I = NV_CROSSING.inspect(); if (I.phase === 'route') { NV_CROSSING.jumpToBoss(); step(3); } else if (I.phase === 'boss') { step(200); NV_CROSSING.killAll(); n++; } else step(10); } NV_CROSSING.stop(); NV_UI.showScreen('home'); return n;`); assert(r === 8, r + ' districts'); });

if (SHOTS) await test('crossing screenshots', async () => {
  for (const [i, b] of ['gridlock', 'conductor', 'undertow', 'faultline', 'deadsignal'].entries()) { await run(`NV_CROSSING.setGodMode(false); crossRun('${b}', ${i + 1}); step(2); NV_CROSSING.setGodMode(true); crossBot(14)`); await shot('cross-' + b); await run(`NV_CROSSING.jumpToBoss(); crossBot(8)`); await shot('cross-boss-' + b); await run(`quit()`); }
});
if (SHOTS) await test('gameplay screenshots', async () => {
  const go = (id) => run(`NV_CAMPAIGN.startCampaignLevel(NV_CONFIG.CAMPAIGN_ECHOES.levels.find(l => l.id === '${id}'), true); step(2); pickDraft();`), end = () => run(`for (const m of [NV_SUBTERRA, NV_DRIFT, NV_CROSSING, NV_ROVER, NV_LABYRINTH]) m.stop(); keysUp(); NV_CAMPAIGN.clearActiveLevel(); NV_UI.showScreen('home'); step(2)`);
  for (const l of levels.filter(l => l.mode === 'SUBTERRA' || l.mode === 'DRIFT')) {
    const E = l.mode === 'SUBTERRA' ? 'NV_SUBTERRA' : 'NV_DRIFT', bot = l.mode === 'SUBTERRA' ? 'digBot' : 'driveBot';
    await go(l.id); await run(`${E}.setGodMode(false); ${E}.setGodMode(true); ${bot}(8)`); await shot('play-' + l.id); if (l.id !== 'e36') { await run(`${E}.jumpToBoss(); ${bot}(7)`); await shot('boss-' + l.id); } await end();
  }
  for (const l of levels.filter(l => l.mode === 'ROVER')) { await go(l.id); await run(`step(10); NV_ROVER.jumpToBoss(); hold([' ']); step(260)`); await shot('boss-' + l.id); await end(); }
  for (const id of ['e32', 'e33', 'e38']) { await go(id); await run(`for (let i = 0; i < 900; i++) { pickDraft(); hold([' ', i % 100 < 50 ? 'a' : 'd']); step(1); } hold(['a']); step(40); keysUp(); tap('e'); step(12)`); await shot('orbital-' + id); await end(); }
});

console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); bye(fails ? 1 : 0);
