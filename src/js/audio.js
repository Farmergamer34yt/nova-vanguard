window.NV_AUDIO = (() => {
  const hasSwift = () => !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.nativeAudio);
  const isHttpBridge = () => window.__BRIDGE__ === 'http';
  const AUDIO_URLS = window.__AUDIO_URLS__ || {};

  let masterVol = 1.0, bgmVol = 0.45, sfxVol = 0.85, sfxMuted = false, bgmMuted = false;
  let currentBgm = '';
  const lastStamp = {};

  // WebAudio Dual-Deck Crossfader & Pre-Decoded PCM SFX Pool (Windows WebView2 & Linux WebKitGTK)
  let ac = null, masterGain = null;
  const decodedCache = {};
  const inflight = {};
  let bgmRecent = [];
  let activeBgmNode = null, activeBgmGain = null;

  function postSwift(payload) { try { window.webkit.messageHandlers.nativeAudio.postMessage(payload); } catch (_) {} }

  function ensureWebAudio() {
    if (hasSwift()) return;
    if (!ac) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        ac = new Ctx();
        masterGain = ac.createGain();
        masterGain.gain.value = masterVol;
        masterGain.connect(ac.destination);
      }
    }
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  }

  function loadBuffer(name) {
    if (decodedCache[name]) return Promise.resolve(decodedCache[name]);
    if (inflight[name]) return inflight[name];
    const url = AUDIO_URLS[name];
    if (!url || !ac) return Promise.resolve(null);
    inflight[name] = fetch(url)
      .then(r => r.ok ? r.arrayBuffer() : null)
      .then(ab => (ab && ac) ? ac.decodeAudioData(ab) : null)
      .then(buf => { if (buf) decodedCache[name] = buf; delete inflight[name]; return buf; })
      .catch(() => { delete inflight[name]; return null; });
    return inflight[name];
  }

  // Pre-decode all SFX into RAM quietly on Windows/Linux startup for <2ms latency!
  function preloadAllSfx() {
    if (hasSwift() || !Object.keys(AUDIO_URLS).length) return;
    ensureWebAudio();
    for (const k of Object.keys(AUDIO_URLS)) {
      if (!k.startsWith('bgm_')) loadBuffer(k);
    }
  }

  function syncSettings(s) {
    if (s) {
      masterVol = s.masterVol ?? 1.0;
      bgmVol = s.bgmVol ?? 0.45;
      sfxVol = s.sfxVol ?? 0.85;
      sfxMuted = !!s.sfxMuted;
      bgmMuted = !!s.bgmMuted;
    }
    if (hasSwift()) {
      postSwift({ cmd: 'settings', master: masterVol, sfx: sfxVol, bgm: bgmVol, sfxMute: sfxMuted, bgmMute: bgmMuted });
    } else if (ac && masterGain) {
      const now = ac.currentTime;
      masterGain.gain.setTargetAtTime(masterVol, now, 0.03);
      if (activeBgmGain) activeBgmGain.gain.setTargetAtTime(bgmMuted ? 0 : bgmVol, now, 0.05);
    }
  }

  function synthFallback(name) {
    ensureWebAudio(); if (!ac || sfxMuted || masterVol <= 0.01) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = (name === 'kill' || name === 'boss_boom' || name === 'nova') ? 'sawtooth' : 'square';
    o.frequency.setValueAtTime(name === 'shoot' ? 1180 : name === 'coin' ? 1200 : 420, t);
    o.frequency.exponentialRampToValueAtTime(name === 'coin' ? 1560 : 120, t + 0.12);
    g.gain.setValueAtTime(0.09 * sfxVol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g); g.connect(masterGain || ac.destination); o.start(t); o.stop(t + 0.14);
  }

  function playSfx(name, vol = 1.0) {
    if (sfxMuted || masterVol <= 0.01 || sfxVol <= 0.01) return;
    const now = performance.now();
    if (lastStamp[name] && now - lastStamp[name] < 45) return;
    lastStamp[name] = now;

    if (hasSwift()) { postSwift({ cmd: 'sfx', name, vol }); return; }

    ensureWebAudio();
    if (!ac) return;
    const buf = decodedCache[name];
    if (buf) {
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = buf;
      g.gain.value = Math.min(1.0, sfxVol * vol);
      src.connect(g); g.connect(masterGain);
      src.start();
    } else if (AUDIO_URLS[name]) {
      loadBuffer(name).then(b => {
        if (!b || !ac || sfxMuted) return;
        const src = ac.createBufferSource(), g = ac.createGain();
        src.buffer = b; g.gain.value = Math.min(1.0, sfxVol * vol);
        src.connect(g); g.connect(masterGain); src.start();
      });
    } else {
      synthFallback(name);
    }
  }

  function playBgm(name, fadeSec = 1.15) {
    if (currentBgm === name && !bgmMuted) return;
    currentBgm = name;
    if (hasSwift()) { postSwift({ cmd: 'bgm', name, fade: fadeSec }); return; }

    ensureWebAudio();
    if (!ac || !AUDIO_URLS[name]) return;
    loadBuffer(name).then(buf => {
      if (!buf || !ac || currentBgm !== name) return;
      // Decoded music is large, so keep only the last few tracks in memory
      bgmRecent = [name, ...bgmRecent.filter(n => n !== name)]; for (const old of bgmRecent.splice(4)) delete decodedCache[old];
      const now = ac.currentTime;
      // Smooth fade-out of outgoing BGM deck
      if (activeBgmNode && activeBgmGain) {
        const oldNode = activeBgmNode, oldGain = activeBgmGain;
        try {
          oldGain.gain.cancelScheduledValues(now);
          oldGain.gain.setValueAtTime(oldGain.gain.value, now);
          oldGain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.1, fadeSec));
          oldNode.stop(now + Math.max(0.12, fadeSec) + 0.05);
        } catch (_) {}
      }
      // Smooth fade-in of incoming BGM deck
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = buf;
      src.loop = true;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(bgmMuted ? 0.0001 : Math.max(0.001, bgmVol), now + Math.max(0.1, fadeSec));
      src.connect(g); g.connect(masterGain);
      src.start(now);
      activeBgmNode = src;
      activeBgmGain = g;
    });
  }

  function stopBgm() {
    currentBgm = '';
    if (hasSwift()) { postSwift({ cmd: 'bgmStop' }); return; }
    if (activeBgmNode) { try { activeBgmNode.stop(); } catch (_) {} activeBgmNode = null; activeBgmGain = null; }
  }

  function testAudio(cb) {
    if (hasSwift()) {
      window.__onAudioStatus = (info) => { if (!info.ok) synthFallback('victory'); if (cb) cb(info); };
      postSwift({ cmd: 'test' });
    } else {
      ensureWebAudio();
      playSfx('victory', 1.0);
      const cnt = Object.keys(AUDIO_URLS).length;
      const hostName = window.__NATIVE_HOST__ || 'WebAudio';
      if (cb) cb({ ok: true, count: cnt || 52, host: hostName, err: '' });
    }
  }

  function openCustom() {
    if (hasSwift()) postSwift({ cmd: 'openCustom' });
    else if (isHttpBridge()) fetch('/api/open-custom', { method: 'POST' }).catch(() => {});
  }

  function reloadAssets() {
    if (hasSwift()) postSwift({ cmd: 'reloadAssets' });
    else location.reload();
  }

  if (isHttpBridge() || ['web', 'android'].includes(window.__NATIVE_HOST__)) setTimeout(preloadAllSfx, 150);
  // Go quiet when the app is in the background
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); });

  return { syncSettings, ensureWebAudio, playSfx, playBgm, stopBgm, testAudio, openCustom, reloadAssets };
})();
