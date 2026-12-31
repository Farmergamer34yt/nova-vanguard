#!/usr/bin/env node
// Builds the public website: the docs plus a playable browser copy of the game.
//   node tools/build-web.mjs [outDir]      (default: site/)   → site/index.html, site/play/
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, bootstrap } from './dev-server.mjs';

const out = path.resolve(process.argv[2] || path.join(ROOT, 'site')), play = path.join(out, 'play');
if (out === ROOT || ROOT.startsWith(out + path.sep)) { console.error('Refusing to build over the project folder.'); process.exit(1); }
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'docs'), out, { recursive: true });
fs.cpSync(path.join(ROOT, 'src'), play, { recursive: true });
for (const d of ['audio', 'sprites']) fs.cpSync(path.join(ROOT, 'assets', d), path.join(play, 'assets', d), { recursive: true });
fs.writeFileSync(path.join(play, 'bootstrap.js'), bootstrap().replace("__NATIVE_HOST__='dev'", "__NATIVE_HOST__='web'").replaceAll('"/assets/', '"assets/'));
const page = path.join(play, 'index.html'), html = fs.readFileSync(page, 'utf8');
if (!html.includes('src="/api/bootstrap.js"')) throw new Error('bootstrap tag not found in src/index.html');
fs.writeFileSync(page, html.replace('src="/api/bootstrap.js"', 'src="bootstrap.js"'));
console.log(`Website built in ${path.relative(process.cwd(), out) || '.'} (game at play/index.html)`);
