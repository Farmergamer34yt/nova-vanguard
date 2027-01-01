#!/usr/bin/env node
// Plays the game with real multi-finger touch events at phone and tablet sizes. No dependencies (Node 22+, Chrome).
//   node tools/touch-test.mjs [--apk FILE] [--shots DIR]
// With --apk it tests the files packed inside a finished Android app, answered the way MainActivity answers them.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { ROOT, serve } from './dev-server.mjs';

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; }, APK = arg('--apk'), SHOTS = arg('--shots'); if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => p && fs.existsSync(p)); if (!CHROME) { console.error('Chrome not found. Set CHROME=/path/to/chrome'); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nv-touch-')), sleep = (ms) => new Promise(r => setTimeout(r, ms)), missing = []; let srv, saved = '';
if (APK) {
  execFileSync('unzip', ['-q', path.resolve(ROOT, APK), 'assets/*', '-d', path.join(tmp, 'apk')]); const web = path.join(tmp, 'apk/assets/web'), T = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', ogg: 'audio/ogg', wav: 'audio/wav' };
  srv = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/+/, ''); if (p === 'save.js') { r.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' }); return r.end(`window.__NATIVE_SAVE_B64__='${Buffer.from(saved).toString('base64')}';`); } const f = path.join(web, p); if (!f.startsWith(web) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { if (p !== 'favicon.ico') missing.push(p); r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': T[p.split('.').pop()] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r); });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
} else srv = await serve(0);
const url = `http://127.0.0.1:${srv.address().port}/${APK ? 'index.html' : 'src/index.html?touch'}`;
const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${tmp}/chrome`, '--no-first-run', '--mute-audio', ...(process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
let port; for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = fs.readFileSync(path.join(tmp, 'chrome/DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
let id = 0, fails = 0; const wait = new Map(), errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') { const e = d.params.exceptionDetails; errors.push(e.exception?.description || e.text); } else if (d.method === 'Runtime.bindingCalled') saved = d.params.payload; };
const cdp = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (code) => { const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval failed'); return r.result.result.value; };
const shot = async (n) => { if (SHOTS) fs.writeFileSync(path.join(SHOTS, `t-${n}.png`), Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); };
const assert = (c, m) => { if (!c) throw new Error(m); };
async function test(name, fn) { const n = errors.length; let ok = true, msg = ''; try { await fn(); } catch (e) { ok = false; msg = e.message; } if (errors.length > n) { ok = false; msg += ' | ' + errors.slice(n, n + 2).join(' | '); } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${msg ? '  — ' + msg : ''}`); if (!ok) fails++; }

// Fingers: each has an id, so several can be down at once
const fingers = new Map(), send = (type) => cdp('Input.dispatchTouchEvent', { type, touchPoints: [...fingers].map(([i, p]) => ({ id: i, x: p[0], y: p[1] })) });
const down = async (i, x, y) => { fingers.set(i, [x, y]); await send('touchStart'); }, move = async (i, x, y) => { fingers.set(i, [x, y]); await send('touchMove'); await sleep(34); /* Chrome delivers moves once per frame */ }, up = async (i) => { fingers.delete(i); await send(fingers.size ? 'touchMove' : 'touchEnd'); if (fingers.size) { /* CDP lifts a finger when it is left out of the list */ await send('touchStart'); } };
const step = (n) => run(`step(${n})`), held = () => run(`return NV_TOUCH.held().sort().join('')`), mid = (sel) => run(`const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]`);

await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Runtime.addBinding', { name: '__save' });
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let cb = null, now = performance.now(); window.requestAnimationFrame = (f) => { cb = f; return 1; }; window.step = (n = 1) => { for (let i = 0; i < n; i++) { now += 1000 / 60; const f = cb; cb = null; if (f) f(now); } }; navigator.vibrate = (n) => { window.buzzes = (window.buzzes || 0) + 1; return true; }; ${APK ? "window.links = []; window.NovaAndroid = { save: (j) => window.__save(j), openUrl: (u) => window.links.push(u) };" : ''} })();` });
async function load(w, h) {
  fingers.clear(); await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await cdp('Page.navigate', { url }); await sleep(600);
  for (let i = 0; i < 100; i++) { await sleep(120); if (await run(`if (!window.NV_UI) return false; step(3); return document.getElementById('screen-home').classList.contains('active') && NV_SPRITES.getLoadProgress() >= 1;`).catch(() => false)) break; }
  await run(`for (const m of [NV_SUBTERRA, NV_DRIFT, NV_CROSSING, NV_ROVER, NV_LABYRINTH]) m.setGodMode(true); window.quit = () => { for (const m of [NV_SUBTERRA, NV_DRIFT, NV_CROSSING, NV_ROVER, NV_LABYRINTH]) m.stop(); NV_DIRECTOR.end(); NV_FX.reset(); NV_CUTSCENES.finish(); NV_CAMPAIGN.clearActiveLevel(); NV_UI.showScreen('home'); step(2); };
    window.go = (id) => { if (id === 'crossing') NV_UI.launchMode('CROSSING'); else NV_CAMPAIGN.startCampaignLevel(NV_CONFIG.CAMPAIGN_ECHOES.levels.find(l => l.id === id), true); step(3); let n = 0; while (NV_UI.isDraftOpen() && n++ < 9) { document.querySelector('#draft-cards .draft-card').click(); step(2); } step(20); };`);
}
const LEVELS = [['ORBITAL', 'e01'], ['ROVER', 'e04'], ['LABYRINTH', 'e13'], ['SUBTERRA', 'e05'], ['DRIFT', 'e07'], ['CROSSING', 'crossing']];

for (const [w, h, name] of [[360, 640, 'small phone'], [393, 852, 'tall phone'], [800, 1280, 'tablet'], [915, 412, 'sideways phone']]) {
  await load(w, h);
  await test(`${name} ${w}x${h}: every control is on screen, big enough and clear of the others`, async () => {
    for (const [m, lv] of LEVELS) {
      const bad = await run(`go('${lv}'); step(2); const out = [], g = document.getElementById('game').getBoundingClientRect(), B = [...document.querySelectorAll('.tc-btn, .tc-pause')].map(e => { const r = e.getBoundingClientRect(); return { n: e.textContent || 'pause', x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; });
        if (B.length < 4) out.push('only ' + B.length + ' buttons'); if (Math.abs(g.width / g.height - 0.75) > .02) out.push('game stretched ' + g.width + 'x' + g.height); if (g.width < Math.min(innerWidth, innerHeight) * .6) out.push('game too small ' + g.width);
        for (const b of B) { if (b.x - b.r < 0 || b.y - b.r < 0 || b.x + b.r > innerWidth || b.y + b.r > innerHeight) out.push(b.n + ' off screen'); if (b.r < 21) out.push(b.n + ' too small'); if (b.x + b.r * .7 > g.left && b.x - b.r * .7 < g.right && b.y + b.r * .7 > g.top && b.y - b.r * .7 < g.bottom) out.push(b.n + ' covers the game'); for (const c of B) if (c !== b && Math.hypot(b.x - c.x, b.y - c.y) < b.r + c.r) out.push(b.n + ' touches ' + c.n); }
        return out;`);
      await shot(`${w}-${m}`); await run('quit()'); assert(!bad.length, `${m}: ${[...new Set(bad)].join(', ')}`);
    }
  });
}
await load(393, 852);
await test('two thumbs work at once in every mode, and lifting them releases everything', async () => {
  for (const [m, lv] of LEVELS) {
    await run(`go('${lv}')`); const x = 90, y = 700; await down(1, x, y); await move(1, x + 40, y); await step(2);
    const auto = m === 'ORBITAL' ? ' ' : '', dir = m === 'ORBITAL' ? '' : 'd'; assert(await held() === [auto, dir].filter(Boolean).join(''), `${m}: stick right holds "${await held()}"`);
    const [bx, by] = await mid('.tc-btn.n0'), key = { ORBITAL: 'e', ROVER: 'k', LABYRINTH: 'e', SUBTERRA: ' ', DRIFT: ' ', CROSSING: ' ' }[m]; await down(2, bx, by); await step(2); assert(await held() === [auto, dir, key].filter(Boolean).sort().join(''), `${m}: stick and button hold "${await held()}"`);
    if (dir) { await move(1, x - 60, y); await step(2); assert((await held()).includes('a') && !(await held()).includes('d'), `${m}: stick did not turn back, holds "${await held()}"`); }
    fingers.clear(); await send('touchEnd'); await step(2); assert(await held() === auto, `${m}: still holding "${await held()}"`); await run('quit()');
  }
  assert(await run('return window.buzzes > 0'), 'no vibration');
});
await test('dragging flies the ship, and it follows the thumb both ways', async () => {
  const shipX = () => run(`return NV_TOUCH.probe()`); await run(`go('e01'); step(60)`); const a = await shipX(); await down(1, 120, 700); for (let i = 1; i <= 10; i++) { await move(1, 120 + i * 9, 700); await step(3); } await step(20); const b = await shipX(); for (let i = 1; i <= 20; i++) { await move(1, 210 - i * 9, 700); await step(3); } await step(20); const c = await shipX(); fingers.clear(); await send('touchEnd'); await run('quit()');
  assert(b > a + 60 && c < b - 120, `ship went ${a} → ${b} → ${c}`);
});
await test('the controls stay put through a whole Orbital run, deaths and all', async () => {
  const r = await run(`go('e01'); let lost = 0, runT = 0; for (let i = 0; i < 2400; i++) { step(1); if (NV_UI.isDraftOpen()) { document.querySelector('#draft-cards .draft-card').click(); step(2); continue; } if (NV_UI.isMenuOpen() || NV_CUTSCENES.isActive()) break; runT++; if (!document.body.classList.contains('touch-play')) lost++; } quit(); return [runT, lost];`); assert(r[0] > 300 && r[1] <= 2, `gone for ${r[1]} of ${r[0]} frames`);
});
await test('rover aims itself, and touching the game takes over', async () => {
  await run(`go('e04')`); let auto = null; for (let i = 0; i < 40 && auto === null; i++) auto = await run(`step(15); return NV_ROVER.autoAim()`); assert(auto !== null, 'never found a target'); const g = await run(`const r = document.getElementById('game').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]`); await down(3, g[0] + g[2] * .9, g[1] + g[3] * .1); await step(3); assert(await held() === '', 'aiming moved the rover'); await shot('aim'); fingers.clear(); await send('touchEnd'); await run('quit()');
});
await test('pause button, resume, quit and the Android back gesture', async () => {
  const st = () => run(`return [document.querySelector('.tc-paused').classList.contains('on'), NV_SUBTERRA.isActive()].join()`), tap = async (sel) => { const [x, y] = await mid(sel); await down(7, x, y); fingers.clear(); await send('touchEnd'); await sleep(60); await step(3); };
  await run(`go('e05')`); await tap('.tc-pause'); assert(await st() === 'true,true', 'pause: ' + await st()); await shot('paused'); await tap('.tc-paused [data-a=p]'); assert(await st() === 'false,true', 'resume: ' + await st());
  assert(await run('const r = NV_TOUCH.back(); step(3); return r') === true && await st() === 'true,true', 'back should pause'); await tap('.tc-paused [data-a=escape]'); assert(await st() === 'false,false', 'quit: ' + await st());
  const r = await run(`const out = []; for (const s of ['settings', 'controls', 'hangar', 'campaign', 'codex', 'tree', 'missions', 'link', 'updater', 'bug', 'savecode', 'play', 'rover', 'subterra', 'drift', 'crossing', 'nexus']) { NV_UI.showScreen(s); step(2); let n = 0; while (NV_TOUCH.back() && n++ < 4) step(2); if (!document.getElementById('screen-home').classList.contains('active')) out.push(s); } return out;`); assert(!r.length, 'back never gets home from ' + r.join(', '));
});
await test('leaving the app pauses the run', async () => { const p = await run(`go('e07'); window.dispatchEvent(new Event('blur')); step(3); const r = NV_DRIFT.isPaused(); quit(); return r;`); assert(p, 'still running'); });
await test('cutscenes, title cards and draft cards work by tapping', async () => {
  await run(`NV_STORAGE.get().campaignEchoesDone = []; NV_CAMPAIGN.startCampaignLevel(NV_CONFIG.CAMPAIGN_ECHOES.levels[0]); step(30)`); const line = () => run(`return document.getElementById('cs-text').textContent.length + '|' + document.querySelectorAll('#cs-dots .past').length`); const a = await line(); for (let i = 0; i < 2; i++) { await down(1, 196, 420); fingers.clear(); await send('touchEnd'); await sleep(60); await step(3); } assert(await line() !== a, 'tap did not advance the cutscene'); await shot('cutscene');
  await run(`NV_CUTSCENES.finish(); step(30)`); assert(await run('return NV_FX.isBusy()'), 'no title card, ' + await run(`return [NV_CUTSCENES.isActive(), document.getElementById('cs-title').textContent, NV_UI.isMenuOpen(), document.body.className].join()`)); await shot('card'); await down(1, 196, 300); fingers.clear(); await send('touchEnd'); await step(90); assert(!await run('return NV_FX.isBusy()'), 'tap did not skip the title card'); await run('quit()');
});
await test('menus never scroll sideways', async () => { const r = await run(`const out = []; for (const s of ['home', 'campaign', 'play', 'rover', 'subterra', 'drift', 'crossing', 'nexus', 'hangar', 'tree', 'missions', 'codex', 'settings', 'link', 'controls', 'savecode', 'updater', 'bug', 'mods', 'story']) { NV_UI.showScreen(s); step(2); const e = document.querySelector('.screen.active'); if (e.scrollWidth > e.clientWidth + 1) out.push(e.id + ' ' + e.scrollWidth + '>' + e.clientWidth); for (const b of e.querySelectorAll('button')) { const r = b.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1 || r.left < -1)) out.push(e.id + ': ' + b.textContent.trim().slice(0, 20)); } } NV_UI.showScreen('home'); return out;`); assert(!r.length, r.slice(0, 8).join('; ')); });
if (APK) {
  await test('the app saves, reloads the save, plays its audio and opens links outside', async () => {
    await run(`localStorage.clear(); NV_STORAGE.get().credits = 4321; NV_STORAGE.save()`); await sleep(150); assert(JSON.parse(saved).credits === 4321, 'save was not handed to the app'); await run('localStorage.clear()'); await load(393, 852); assert(await run('return NV_STORAGE.get().credits') === 4321, 'save did not come back');
    const r = await run(`const ac = new OfflineAudioContext(1, 48000, 48000), bad = []; for (const [k, u] of Object.entries(__AUDIO_URLS__)) try { const b = await ac.decodeAudioData(await (await fetch(u)).arrayBuffer()); if (b.duration < .02) bad.push(k); } catch (e) { bad.push(k); } NV_UPDATER.openExternalUrl('https://github.com/'); return [Object.keys(__AUDIO_URLS__).length, bad.join(), links.length, __NATIVE_HOST__];`); assert(r[0] > 90 && !r[1] && r[2] === 1 && r[3] === 'android', JSON.stringify(r)); assert(!missing.length, 'missing files: ' + missing.slice(0, 5).join(', '));
  });
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); proc.kill(); srv.close(); await sleep(200); try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch {} process.exit(fails ? 1 : 0);
