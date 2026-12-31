#!/usr/bin/env node
// Builds the Android app: dist/NovaVanguard-<version>-Android.apk
//   node tools/build-android.mjs
// Needs a JDK (17+) and the Android SDK build tools. Finds the SDK through ANDROID_HOME, in Android Studio's
// default folder, or from the Debian/Ubuntu packages (aapt apksigner zipalign dalvik-exchange libandroid-23-java).
// Signs with android/beta.keystore unless NOVA_KEYSTORE, NOVA_KEYSTORE_PASS and NOVA_KEY_ALIAS name another key.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT, bootstrap } from './dev-server.mjs';

const WIN = process.platform === 'win32', MIN = 26, TARGET = 35, out = path.join(ROOT, 'dist/android'), A = path.join(ROOT, 'android');
const fail = (m) => { console.error(m); process.exit(1); };
const newest = (dir, has) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(d => /^(android-)?[\d.]+$/.test(d) && fs.existsSync(path.join(dir, d, has))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map(d => path.join(dir, d)).pop();
const which = (n) => (process.env.PATH || '').split(path.delimiter).map(d => path.join(d, n)).find(f => fs.existsSync(f));
const sh = (cmd, args) => { try { return execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: WIN && /\.bat$/.test(cmd) }); } catch (e) { fail(`${path.basename(cmd)} failed:\n${e.stdout || ''}${e.stderr || e.message}`); } };

// ---------------- TOOLS ----------------
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(os.homedir(), 'Library/Android/sdk'), path.join(os.homedir(), 'Android/Sdk'), path.join(process.env.LOCALAPPDATA || '/none', 'Android/Sdk')].find(d => d && newest(path.join(d, 'build-tools'), WIN ? 'aapt2.exe' : 'aapt2') && newest(path.join(d, 'platforms'), 'android.jar'));
const bt = sdk && newest(path.join(sdk, 'build-tools'), WIN ? 'aapt2.exe' : 'aapt2'), tool = (n, ext = '.exe') => (bt ? path.join(bt, n + (WIN ? ext : '')) : which(n));
const T = { aapt2: tool('aapt2'), zipalign: tool('zipalign'), apksigner: tool('apksigner', '.bat'), d8: bt ? tool('d8', '.bat') : null, dx: which('dalvik-exchange') };
const jar = sdk ? path.join(newest(path.join(sdk, 'platforms'), 'android.jar'), 'android.jar') : '/usr/lib/android-sdk/platforms/android-23/android.jar';
if (!T.aapt2 || !T.zipalign || !T.apksigner || !(T.d8 || T.dx) || !fs.existsSync(jar)) fail('Android SDK not found. Install Android Studio, or set ANDROID_HOME to your SDK folder.');

const version = fs.readFileSync(path.join(ROOT, 'src/js/updater.js'), 'utf8').match(/CURRENT_VERSION = '([^']+)'/)[1], [a, b, c] = version.split('.').map(Number), code = a * 10000 + b * 100 + c;
fs.rmSync(out, { recursive: true, force: true }); const web = path.join(out, 'apk/assets/web'); fs.mkdirSync(web, { recursive: true });

// ---------------- GAME FILES ----------------
fs.cpSync(path.join(ROOT, 'src'), web, { recursive: true }); fs.cpSync(path.join(ROOT, 'assets/sprites'), path.join(web, 'assets/sprites'), { recursive: true });
let boot = bootstrap().replace("__NATIVE_HOST__='dev'", "__NATIVE_HOST__='android'").replaceAll('"/assets/', '"assets/') + ";window.__SAVE_PATH__='On this device';";
const ff = which(WIN ? 'ffmpeg.exe' : 'ffmpeg'); // Ogg Vorbis is about a tenth the size of WAV and loops without a gap
for (const d of ['sfx', 'bgm']) for (const f of fs.readdirSync(path.join(ROOT, 'assets/audio', d))) {
  if (!f.endsWith('.wav')) continue; const src = path.join(ROOT, 'assets/audio', d, f), dst = path.join(web, 'assets/audio', d, ff ? f.replace('.wav', '.ogg') : f); fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (ff) sh(ff, ['-v', 'error', '-y', '-i', src, '-c:a', 'libvorbis', '-q:a', '5', '-map_metadata', '-1', '-fflags', '+bitexact', dst]); else fs.copyFileSync(src, dst);
}
if (ff) boot = boot.replace(/("assets\/audio\/[^"]+)\.wav"/g, '$1.ogg"'); else console.warn('ffmpeg not found: using WAV audio, so the app will be about 25 MB larger.');
fs.writeFileSync(path.join(web, 'bootstrap.js'), boot);
const page = path.join(web, 'index.html'), html = fs.readFileSync(page, 'utf8'), tag = '<script src="/api/bootstrap.js" onerror="void(0)"></script>'; if (!html.includes(tag)) fail('bootstrap tag not found in src/index.html');
fs.writeFileSync(page, html.replace(tag, '<script src="bootstrap.js"></script>\n<script src="save.js"></script>')); // save.js is answered by MainActivity

// ---------------- APP ----------------
const res = path.join(out, 'res.zip'), base = path.join(out, 'base.apk'), cls = path.join(out, 'classes'); fs.mkdirSync(cls, { recursive: true });
sh(T.aapt2, ['compile', '--dir', path.join(A, 'res'), '-o', res]);
sh(T.aapt2, ['link', '-I', jar, '--manifest', path.join(A, 'AndroidManifest.xml'), '--min-sdk-version', `${MIN}`, '--target-sdk-version', `${TARGET}`, '--version-code', `${code}`, '--version-name', version, '-A', path.join(out, 'apk/assets'), '-0', 'ogg', '-0', 'png', '-0', 'wav', '--auto-add-overlay', '-o', base, res]);
const java = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f.endsWith('.java')) java.push(f); } })(path.join(A, 'java'));
sh('javac', ['-source', '8', '-target', '8', '-Xlint:-options', '-bootclasspath', jar, '-encoding', 'UTF-8', '-d', cls, ...java]);
const classes = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else classes.push(f); } })(cls);
if (T.d8) sh(T.d8, ['--release', '--min-api', `${MIN}`, '--lib', jar, '--output', out, ...classes]); else sh(T.dx, ['--dex', `--min-sdk-version=${MIN}`, `--output=${path.join(out, 'classes.dex')}`, cls]);
sh('jar', ['-uf0M', base, '-C', out, 'classes.dex']);

const aligned = path.join(out, 'aligned.apk'), apk = path.join(ROOT, `dist/NovaVanguard-${version}-Android.apk`), E = process.env, own = E.NOVA_KEYSTORE; sh(T.zipalign, ['-f', '-p', '4', base, aligned]);
const pass = own ? E.NOVA_KEYSTORE_PASS : 'novavanguard'; E.NOVA_KS_PASS = pass;
sh(T.apksigner, ['sign', '--ks', own || path.join(A, 'beta.keystore'), '--ks-pass', 'env:NOVA_KS_PASS', '--ks-key-alias', own ? E.NOVA_KEY_ALIAS : 'beta', '--min-sdk-version', `${MIN}`, '--out', apk, aligned]);
const v = spawnSync(T.apksigner, ['verify', '--min-sdk-version', `${MIN}`, '-v', apk], { encoding: 'utf8', shell: WIN }); if (v.status) fail(`The finished app failed signature checks:\n${v.stdout}${v.stderr}`);
fs.rmSync(apk + '.idsig', { force: true });
console.log(`Built ${path.relative(ROOT, apk)} (${(fs.statSync(apk).size / 1e6).toFixed(1)} MB, version code ${code}, Android ${MIN === 26 ? '8.0' : 'API ' + MIN}+${own ? '' : ', beta key'})`);
