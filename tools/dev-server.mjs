#!/usr/bin/env node
// Serves the game in a normal browser with the same bootstrap data the native hosts inject.
// Usage: node tools/dev-server.mjs [port]     (no dependencies)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.wav': 'audio/wav', '.json': 'application/json' };

function walk(dir, exts, base = dir, out = {}) {
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, exts, base, out);
    else if (exts.includes(path.extname(e.name))) out[path.relative(base, f).split(path.sep).join('/').replace(/\.\w+$/, '')] = '/' + path.relative(ROOT, f).split(path.sep).join('/');
  }
  return out;
}
export function bootstrap() {
  const data = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'assets/data'))) if (f.endsWith('.json')) data[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/data', f), 'utf8'));
  const audio = { ...walk(path.join(ROOT, 'assets/audio/sfx'), ['.wav']), ...walk(path.join(ROOT, 'assets/audio/bgm'), ['.wav']) };
  return `window.__NATIVE_HOST__='dev';window.__ASSET_URLS__=${JSON.stringify(walk(path.join(ROOT, 'assets/sprites'), ['.png']))};window.__AUDIO_URLS__=${JSON.stringify(audio)};window.__DATA_JSON__=${JSON.stringify(data)};window.__CUSTOM_MODS__=[];`;
}
export function serve(port = 0) {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (u === '/api/bootstrap.js') { r.writeHead(200, { 'Content-Type': 'text/javascript' }); return r.end(bootstrap()); }
    if (u === '/') { r.writeHead(302, { Location: '/src/index.html' }); return r.end(); }
    const f = path.join(ROOT, u);
    if (!f.startsWith(ROOT + path.sep) || u.includes('/.git') || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r);
  });
  return new Promise(ok => srv.listen(port, '127.0.0.1', () => ok(srv)));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await serve(Number(process.argv[2]) || 8787); console.log(`Nova Vanguard dev server: http://localhost:${s.address().port}/`);
}
