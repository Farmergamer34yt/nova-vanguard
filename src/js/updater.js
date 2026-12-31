window.NV_UPDATER = (() => {
  const CURRENT_VERSION = '9.8.0';
  const REPO = 'Farmergamer34yt/nova-vanguard';
  const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
  const ISSUES_URL = `https://github.com/${REPO}/issues/new`;

  const errorRing = [];
  window.addEventListener('error', e => {
    errorRing.push(`[ERR] ${e.message} @ ${e.filename}:${e.lineno}`);
    if (errorRing.length > 20) errorRing.shift();
  });
  window.addEventListener('unhandledrejection', e => {
    errorRing.push(`[PROMISE] ${String(e.reason)}`);
    if (errorRing.length > 20) errorRing.shift();
  });

  let latestInfo = null;

  function cmpVer(a, b) {
    const pa = String(a).replace(/^v/i, '').split('.').map(x => parseInt(x, 10) || 0);
    const pb = String(b).replace(/^v/i, '').split('.').map(x => parseInt(x, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    }
    return 0;
  }

  function detectOS() {
    const ua = navigator.userAgent || '';
    if (window.__NATIVE_HOST__ === 'android' || /Android/i.test(ua)) return 'Android';
    if (window.__NATIVE_HOST__ === 'swift' || window.__NATIVE_HOST__ === 'jxa' || /Mac/i.test(ua)) return 'macOS';
    if (window.__NATIVE_HOST__ === 'windows-webview2' || /Win/i.test(ua)) return 'Windows';
    return 'Linux';
  }

  // Picks the native installer first (Setup.exe / .dmg / .deb), plus macOS .zip for silent self-update!
  function pickDownloadAssets(assets) {
    if (!Array.isArray(assets)) return { installer: null, autoZip: null };
    const os = detectOS();
    if (os === 'Android') return { installer: assets.find(a => /\.apk$/i.test(a.name)) || null, autoZip: null };
    if (os === 'macOS') {
      const dmg = assets.find(a => /\.dmg$/i.test(a.name)) || null;
      const zip = assets.find(a => /macOS.*\.zip$/i.test(a.name)) || null;
      return { installer: dmg || zip, autoZip: zip };
    }
    if (os === 'Windows') {
      const exe = assets.find(a => /Setup\.exe$/i.test(a.name)) || null;
      const zip = assets.find(a => /Windows.*\.zip$/i.test(a.name)) || null;
      return { installer: exe || zip, autoZip: null };
    }
    const deb = assets.find(a => /\.deb$/i.test(a.name)) || null;
    const tgz = assets.find(a => /Linux.*\.tar\.gz$/i.test(a.name)) || null;
    return { installer: deb || tgz, autoZip: null };
  }

  async function checkForUpdates() {
    try {
      const res = await fetch(API_URL, { headers: { 'Accept': 'application/vnd.github+json' } });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const json = await res.json();
      const tag = json.tag_name || 'v' + CURRENT_VERSION;
      const hasUpdate = cmpVer(tag, CURRENT_VERSION) > 0;
      const { installer, autoZip } = pickDownloadAssets(json.assets);
      latestInfo = {
        ok: true,
        current: 'v' + CURRENT_VERSION,
        latest: tag,
        hasUpdate,
        name: json.name || tag,
        notes: (json.body || 'New release available on GitHub!').slice(0, 650),
        htmlUrl: json.html_url || `https://github.com/${REPO}/releases`,
        assetUrl: (autoZip || installer) ? (autoZip || installer).browser_download_url : (json.html_url || `https://github.com/${REPO}/releases`),
        assetName: installer ? installer.name : 'GitHub Release'
      };
      return latestInfo;
    } catch (err) {
      return { ok: false, error: err ? String(err.message || err) : 'Offline' };
    }
  }

  function openExternalUrl(url) {
    if (window.NovaAndroid) { window.NovaAndroid.openUrl(url); return; }
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeAudio) {
      try { window.webkit.messageHandlers.nativeAudio.postMessage({ cmd: 'openUrl', url }); return; } catch (_) {}
    } else if (window.__BRIDGE__ === 'http') {
      fetch('/api/open-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) }).catch(() => {});
      return;
    }
    window.open(url, '_blank');
  }

  function triggerSelfUpdate(url) {
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeAudio && url.endsWith('.zip')) {
      try { window.webkit.messageHandlers.nativeAudio.postMessage({ cmd: 'selfUpdate', url }); return 'NATIVE_MAC_UPDATE'; } catch (_) {}
    }
    openExternalUrl(url);
    return 'OPENED_DOWNLOAD';
  }

  function buildDiagnostics(extraCtx = {}) {
    const d = window.NV_STORAGE ? window.NV_STORAGE.get() : {};
    return [
      `Nova Vanguard Version: v${CURRENT_VERSION}`,
      `OS / Host: ${detectOS()} (${window.__NATIVE_HOST__ || 'browser'})`,
      `Graphics Mode: ${d.settings ? d.settings.gfxMode : 0} | Live FPS: ${extraCtx.fps || 60}`,
      `Active Mode: ${extraCtx.mode || d.mode || 'MENU'} | Stage/Zone: ${extraCtx.stage || 1}`,
      `Class/Ship/Rover: ${d.equippedClass || 'vanguard'} / ${d.equippedVehicle || 'interceptor'} / ${d.equippedRover || 'pathfinder'}`,
      `Audio Files Loaded: ${window.__AUDIO_COUNT__ || 0}`,
      `Recent Errors (${errorRing.length}):`,
      errorRing.length ? errorRing.join('\n') : '(None recorded)'
    ].join('\n');
  }

  function submitBugToGitHub(category, title, description, extraCtx = {}) {
    const diag = buildDiagnostics(extraCtx);
    const fullTitle = `[${category}] ${title || 'Bug Report'}`;
    const body = `### Bug Description\n${description || '(No description provided)'}\n\n### Auto-Collected Diagnostics\n\`\`\`\n${diag}\n\`\`\`\n`;
    const url = `${ISSUES_URL}?title=${encodeURIComponent(fullTitle)}&body=${encodeURIComponent(body)}&labels=bug`;
    openExternalUrl(url);
    return { url, body };
  }

  return {
    CURRENT_VERSION, REPO, checkForUpdates, getLatest: () => latestInfo,
    openExternalUrl, triggerSelfUpdate, buildDiagnostics, submitBugToGitHub,
    getErrors: () => errorRing.slice()
  };
})();
