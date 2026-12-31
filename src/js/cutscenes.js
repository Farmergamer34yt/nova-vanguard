window.NV_CUTSCENES = (() => {
  const AUDIO = window.NV_AUDIO;
  const SPR   = window.NV_SPRITES;
  const STORE = window.NV_STORAGE;
  const STAGE = window.NV_STAGE;
  STAGE.setSprites((k) => SPR.getSprite(k)); window.NV_SCENES.setSprites((k) => SPR.getSprite(k));

  const box = document.getElementById('cutscene-overlay');
  const titleEl = document.getElementById('cs-title');
  const speakerEl = document.getElementById('cs-speaker');
  const textEl = document.getElementById('cs-text');
  const lootEl = document.getElementById('cs-loot-card');
  const stageCv = document.getElementById('cs-canvas');
  const portCv = document.getElementById('cs-portrait-canvas');
  const btnNext = document.getElementById('btn-cs-next');
  const btnSkip = document.getElementById('btn-cs-skip'), btnExit = document.getElementById('btn-cs-exit'), btnAuto = document.getElementById('btn-cs-auto'), dotsEl = document.getElementById('cs-dots');
  const csStageEl = document.querySelector('.cs-stage');
  const csDialEl  = document.querySelector('.cs-dialogue');

  let active = false, lines = [], idx = 0, charIdx = 0, typeTimer = 0, animT = 0;
  let meta = {}, onDoneCb = null, auto = false;
  const SFX = { flash: 'thunder', shake: 'rock_fall' };

  let lineT = 0;

  function play(opts, onDone) {
    const d = STORE.get();
    if (opts.cutsceneId && d.settings.skipSeenCutscenes && d.seenCutscenes.includes(opts.cutsceneId) && !opts.force) {
      if (onDone) onDone();
      return;
    }
    if (opts.cutsceneId && !d.seenCutscenes.includes(opts.cutsceneId)) {
      d.seenCutscenes.push(opts.cutsceneId);
      STORE.save();
    }

    active = true;
    lines = opts.lines || [];
    idx = 0; charIdx = 0; typeTimer = 0; animT = 0;
    meta = opts;
    onDoneCb = onDone;

    titleEl.textContent = opts.title || 'INCOMING TRANSMISSION';
    titleEl.style.color = opts.accent || '#ffe44d';

    if (opts.lootRelic) {
      lootEl.style.display = 'block';
      lootEl.style.borderColor = opts.lootRelic.color;
      lootEl.innerHTML = `<div style="color:${opts.lootRelic.color};font-weight:900;font-size:12px;">🏆 BOSS-EXCLUSIVE RELIC OBTAINED: ${opts.lootRelic.name}</div><div style="color:#cfe0ff;font-size:10.5px;margin-top:2px;">${opts.lootRelic.desc}</div>`;
    } else {
      lootEl.style.display = 'none';
    }

    if (opts.bgm) AUDIO.playBgm(opts.bgm, 0.9);
    if (opts.sfx) AUDIO.playSfx(opts.sfx, 0.9);

    auto = !!d.settings.csAuto; syncAuto(); btnExit.style.display = opts.onExit ? '' : 'none'; btnSkip.textContent = opts.onExit ? 'NEXT CHAPTER ⏭' : 'SKIP ⏭';
    dotsEl.innerHTML = lines.map(() => '<i></i>').join('');
    box.classList.add('visible');
    showLine(0);
  }

  function showLine(i) {
    idx = i; lineT = 0;
    const ln = lines[idx];
    if (!ln) { finish(); return; }
    const narr = /NARRATOR/.test(ln.speaker); box.classList.toggle('narration', narr); box.classList.toggle('echo', !!ln.echo);
    speakerEl.textContent = narr ? '' : ln.speaker + (ln.echo ? '  ·  RECORDING' : '');
    if (SFX[ln.fx]) AUDIO.playSfx(SFX[ln.fx], 0.6); if (ln.clash) AUDIO.playSfx('boss_hit', 0.7);
    [...dotsEl.children].forEach((e, k) => { e.className = k < idx ? 'past' : (k === idx ? 'on' : ''); });
    speakerEl.style.color = ln.color || '#38e8ff';
    textEl.textContent = '';
    charIdx = 0; typeTimer = 0;
    btnNext.textContent = idx >= lines.length - 1 ? 'CONTINUE ▶' : 'NEXT ▶';
  }

  function advance() {
    if (!active) return;
    const ln = lines[idx];
    if (ln && charIdx < ln.text.length) {
      charIdx = ln.text.length;
      textEl.textContent = ln.text;
      return;
    }
    AUDIO.playSfx('coin', 0.45);
    if (idx + 1 < lines.length) showLine(idx + 1);
    else finish();
  }

  function finish() {
    if (!active) return;
    active = false;
    box.classList.remove('visible');
    const cb = onDoneCb; onDoneCb = null;
    if (cb) cb();
  }

  function tick(dt) {
    if (!active) return;
    animT += dt; lineT += dt;
    const ln = lines[idx];
    if (ln && charIdx < ln.text.length) {
      typeTimer += dt;
      while (typeTimer >= 0.020 && charIdx < ln.text.length) {
        typeTimer -= 0.020;
        charIdx++;
        textEl.textContent = ln.text.slice(0, charIdx);
        if (charIdx % 4 === 0) AUDIO.playSfx('cutscene_blip', 0.24);
      }
    }

    if (!ln) return; const talking = charIdx < ln.text.length;
    if (auto && !talking && lineT > (ln.clash ? 2.2 : 1.3 + ln.text.length * 0.052)) { advance(); return; }
    // Speaker close-up beside the dialogue
    const pg = portCv.getContext('2d'), hero = STAGE.heroOf(ln), key = ln.portrait || (hero ? STAGE.face('portraits', hero, ln, animT, talking) : (/ECLIPSE/.test(ln.speaker) ? 'bosses/astral_eclipse' : (/SQUAD|VEX|COMMAND/i.test(ln.speaker) ? 'portraits/squad' : (meta.sprite || 'portraits/squad'))));
    if (stageCv.width !== 960) { stageCv.width = 960; stageCv.height = 680; portCv.width = 128; portCv.height = 128; }
    const im = SPR.getSprite(key), nw = im.naturalWidth || im.width || 64, nh = im.naturalHeight || im.height || 64, sc = Math.min(116 / nw, 116 / nh); pg.clearRect(0, 0, 128, 128); pg.imageSmoothingEnabled = false;
    pg.drawImage(im, (128 - nw * sc) / 2, (128 - nh * sc) / 2 + (talking ? Math.sin(animT * 14) * 2 : 0), nw * sc, nh * sc); portCv.style.borderColor = ln.color || '#38e8ff';
    const g = stageCv.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.globalAlpha = 1;
    STAGE.frame(g, 480, 340, { lines, idx, lineT, animT, talking, cast: meta.cast, backdrop: meta.backdrop, sprite: meta.sprite, kind: meta.kind });
  }

  // Click anywhere on dialogue box or stage to advance smoothly!
  btnNext.onclick = (e) => { e.stopPropagation(); advance(); };
  btnSkip.onclick = (e) => { e.stopPropagation(); finish(); };
  function syncAuto() { btnAuto.classList.toggle('on', auto); btnAuto.textContent = auto ? 'AUTO ON' : 'AUTO'; btnAuto.setAttribute('aria-pressed', auto); }
  btnAuto.onclick = (e) => { e.stopPropagation(); auto = !auto; STORE.get().settings.csAuto = auto; STORE.save(); syncAuto(); };
  function exit() { if (!active) return; const cb = meta.onExit; if (!cb) { finish(); return; } active = false; onDoneCb = null; box.classList.remove('visible'); cb(); }
  btnExit.onclick = (e) => { e.stopPropagation(); exit(); };
  if (csStageEl) csStageEl.onclick = () => advance();
  if (csDialEl)  csDialEl.onclick  = () => advance();

  return { play, advance, finish, exit, tick, isActive: () => active };
})();
