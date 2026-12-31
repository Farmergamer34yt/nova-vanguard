// Copied from src/js/stage.js by tools/build-docs.mjs. Edit it there.
// =====================================================================
// NV_STAGE — acts out one line of the story: backdrop, dissolves, characters, effects.
// Shared by the in-game cutscene player and the story player on the website.
// =====================================================================
window.NV_STAGE = (() => {
  'use strict';
  const HEROES = ['pilot', 'soldier', 'hacker', 'miner', 'driver', 'rook'], cache = new Map();
  let sprite = () => null;
  const heroOf = (ln) => { const s = String((ln && ln.speaker) || '').toUpperCase(); return HEROES.find(h => s.includes(h.toUpperCase())) || null; };

  // Reads the mood of a line so portraits act instead of just bobbing. A line can force one with "mood".
  function moodOf(ln) {
    if (ln.mood) return ln.mood; if (ln.backdrop) return 'neutral'; const s = ln.text.toLowerCase();
    if (/\b(sorry|lost|regret|miss(ed)?|blame|couldn't|alone|never even|gone|used to|haunt|afraid|scared)\b/.test(s)) return 'sad';
    if (/\b(haha|heh|toast|proud|thanks|thank you|together|tomorrow|home|friends|team|squad|laugh)\b/.test(s)) return 'happy';
    if (/(\?!|!\?|what the|no way|impossible|wait|look out|incoming|warning)/.test(s)) return 'shock';
    return /!\s*$/.test(s) ? 'angry' : 'neutral';
  }
  function face(dir, hero, ln, t, talking) {
    const k = `${dir}/${hero}`; if (!ln) return k + ((t + hero.length * .7) % 3.4 > 3.26 ? '_blink' : '');
    const m = moodOf(ln); if (talking && Math.floor(t * 9) % 2 === 0) return k + '_talk';
    if (m === 'neutral') return k + ((t % 3.1) > 2.96 ? '_blink' : ''); return `${k}_${m}`;
  }
  // Darkened copy for whoever is listening
  function shaded(key, tint) {
    const im = sprite(key), w = im && (im.naturalWidth || im.width); if (!w) return null; const id = key + tint; const hit = cache.get(id); if (hit && hit.from === im) return hit;
    const cv = document.createElement('canvas'); cv.from = im; cv.width = w; cv.height = im.naturalHeight || im.height; const q = cv.getContext('2d'); q.drawImage(im, 0, 0); q.globalCompositeOperation = 'source-atop'; q.fillStyle = tint; q.fillRect(0, 0, w, cv.height);
    if (cache.size > 80) cache.clear(); cache.set(id, cv); return cv;
  }
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  function put(g, im, x, y, s, a = 1) { if (!im) return; g.globalAlpha = a; g.imageSmoothingEnabled = false; g.drawImage(im, Math.round(x - s / 2), Math.round(y - s), s, s); g.globalAlpha = 1; }
  function hologram(g, key, x, y, s, t) { // Rook, or something using his voice
    const im = shaded(key, 'rgba(90,210,255,.55)'); if (!im) return; g.imageSmoothingEnabled = false; const n = 32, tick = Math.floor(t * 12);
    for (let i = 0; i < n; i++) { const j = Math.sin(i * 12.9 + tick * 78.2) * 43758.5, r = j - Math.floor(j), dx = r > .93 ? (r - .96) * 320 : 0; g.globalAlpha = (i + tick) % 3 === 0 ? .42 : .82; g.drawImage(im, 0, i * im.height / n, im.width, im.height / n, x - s / 2 + dx, y - s + i * s / n, s, s / n + .5); }
    g.globalAlpha = 1;
  }
  function boss(g, w, h, key, t, o = {}) {
    const im = sprite(key), iw = im && (im.naturalWidth || im.width); if (!iw) return; const ih = im.naturalHeight || im.height, wall = key.includes('astral_eclipse'), k = wall ? (w - 16) / iw : Math.min(w * .44 / iw, h * .5 / ih), bw = iw * k, bh = ih * k;
    const sh = o.dying ? (Math.random() - .5) * 9 : 0, e = ease((o.t ?? 9) / .5); g.globalAlpha = o.dying ? Math.max(0, 1 - t * .42) : (o.quiet ? .6 : 1); g.imageSmoothingEnabled = false;
    g.drawImage(im, (wall ? (w - bw) / 2 : w * .72 - bw / 2) + sh + (1 - e) * w * .5 + (o.dx || 0), h * .43 - bh / 2 + Math.sin(t * 2.4) * 5 + sh, bw, bh); g.globalAlpha = 1;
    if (o.dying) for (let i = 0; i < 6; i++) { const q = (t * 1.6 + i / 6) % 1; g.globalAlpha = (1 - q) * Math.max(0, 1 - t * .3); g.strokeStyle = i % 2 ? '#ffe44d' : '#ff4a3c'; g.lineWidth = 3; g.beginPath(); g.arc(w * (.6 + (i * .37 % .26)), h * (.3 + (i * .53 % .28)), 4 + q * 34, 0, 6.283); g.stroke(); } g.globalAlpha = 1;
  }

  // S: { lines, idx, lineT, animT, talking, cast, backdrop, sprite, kind }
  function frame(g, w, h, S) {
    const ln = S.lines[S.idx], prev = S.lines[S.idx - 1], t = S.animT, lt = S.lineT, bd = (ln && ln.backdrop) || S.backdrop || 'orbit_static', pbd = prev ? (prev.backdrop || S.backdrop || bd) : bd, SC = window.NV_SCENES; if (!ln) return;
    g.save(); g.fillStyle = '#03030b'; g.fillRect(0, 0, w, h); const shake = ln.fx === 'shake' ? Math.max(0, .7 - lt) * 16 : (ln.clash ? 3 : 0); if (shake) g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    if (pbd !== bd && lt < .8) { SC.draw(g, w, h, pbd, t); SC.draw(g, w, h, bd, lt, lt / .8); } else SC.draw(g, w, h, bd, bd === pbd && S.idx ? t : Math.max(lt, S.idx ? lt : t));
    const vg = g.createLinearGradient(0, h * .55, 0, h); vg.addColorStop(0, 'rgba(3,3,14,0)'); vg.addColorStop(1, 'rgba(3,3,14,.72)'); g.fillStyle = vg; g.fillRect(-10, h * .55, w + 20, h * .5);

    const hero = heroOf(ln), narr = /NARRATOR/.test(ln.speaker), all = /SQUAD/.test(ln.speaker), B = h + 4;
    if (ln.clash) {
      const k = Math.sin(lt * 9), hit = Math.abs(k) > .86; boss(g, w, h, S.sprite, lt, { t: lt, dx: hit ? 14 : 0 }); put(g, sprite(`busts/${ln.role}_angry`), w * .26 + k * 22, B, h * .56);
      for (let i = 0; i < 9; i++) { const q = (lt * 2.4 + i / 9) % 1, y = h * (.34 + (i % 5) * .07), r = i % 2; g.globalAlpha = 1 - q * .5; g.fillStyle = r ? '#ff5a4a' : (ln.color || '#fff'); g.fillRect(r ? w * (.68 - q * .36) : w * (.32 + q * .36), y, 22, 4); } g.globalAlpha = 1;
      if (hit) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(-10, -10, w + 20, h + 20); }
    } else if (S.sprite && ((S.kind === 'defeat' && S.idx === 0) || (prev && prev.clash))) { boss(g, w, h, S.sprite, lt, { dying: true }); if (hero) put(g, sprite(face('busts', hero, ln, t, S.talking)), w * .26, B, h * .54); }
    else if (ln.echo) { g.fillStyle = 'rgba(2,8,24,.28)'; g.fillRect(-10, -10, w + 20, h + 20); hologram(g, face('busts', hero || 'rook', ln, t, S.talking), w / 2 + Math.sin(t * .7) * 4, B - 6, h * .62 * ease(lt / .3 + .4), t); }
    else if (narr) { /* the picture tells it */ }
    else if (S.cast && S.cast.length && (all || S.cast.includes(hero))) {
      const n = S.cast.length, gap = Math.min(w * .3, (w - 30) / n);
      S.cast.map((id, i) => ({ id, i, on: all || id === hero })).sort((a, b) => a.on - b.on).forEach(({ id, i, on }) => {
        const x = w / 2 + (i - (n - 1) / 2) * gap, e = S.idx ? 1 : ease((t - i * .12) / .45), big = on ? h * (n > 3 && all ? .38 : .52) : h * (n > 3 ? .33 : .4), up = on ? Math.abs(Math.sin(t * 7)) * (S.talking ? 3 : 0) : 0;
        put(g, on ? sprite(face('busts', id, ln, t, S.talking)) : shaded(face('busts', id, null, t + i), 'rgba(6,8,30,.5)'), x, B - up + (1 - e) * h * .5, big);
      });
    } else {
      const first = S.sprite && S.kind !== 'defeat' ? S.lines.findIndex(l => l.boss || (!l.backdrop && !heroOf(l))) : -1, bossOn = first >= 0 && first <= S.idx && !S.lines.slice(0, S.idx).some(l => l.clash);
      if (bossOn) boss(g, w, h, S.sprite, t, { t: S.idx === first ? lt : 9, quiet: !!hero });
      if (hero) {
        let other = null; if (!bossOn) for (let i = S.idx - 1; i >= 0 && !other; i--) { const o = heroOf(S.lines[i]); if (o && o !== hero && !S.lines[i].echo && !S.lines[i].clash && (S.lines[i].backdrop || '') === (ln.backdrop || '')) other = o; }
        const same = prev && heroOf(prev) === hero && !prev.echo, right = other && HEROES.indexOf(other) < HEROES.indexOf(hero), x = right ? w * .74 : w * .26, e = same ? 1 : ease(lt / .32);
        if (other) put(g, shaded(face('busts', other, null, t), 'rgba(6,8,30,.55)'), right ? w * .26 : w * .74, B, h * .42);
        put(g, sprite(face('busts', hero, ln, t, S.talking)), x + (right ? 1 : -1) * (1 - e) * w * .4, B - (S.talking ? Math.abs(Math.sin(t * 7)) * 3 : 0), h * .56);
      }
    }
    if (/ECLIPSE/.test(ln.speaker) && ln.speaker.length < 16) { g.globalAlpha = .1 + .07 * Math.sin(t * 5); g.fillStyle = '#ffd447'; g.fillRect(-10, -10, w + 20, h + 20); g.globalAlpha = 1; }
    if (ln.fx === 'flash' && lt < .9) { g.globalAlpha = 1 - lt / .9; g.fillStyle = '#ffffff'; g.fillRect(-10, -10, w + 20, h + 20); g.globalAlpha = 1; }
    if (t < .5) { g.globalAlpha = 1 - t / .5; g.fillStyle = '#03030b'; g.fillRect(-10, -10, w + 20, h + 20); }
    g.restore();
  }

  // ---------------- THE WHOLE STORY, IN ORDER ----------------
  // One chapter per scene or mission. A mission runs briefing, fight, aftermath.
  function chapters(camp) {
    const out = [], add = (s) => out.push({ id: s.id, act: s.act, kind: 'scene', scene: s, title: s.title, sub: s.subtitle, color: s.color, backdrop: s.backdrop, cast: s.cast, lines: s.lines, level: s.beforeLevel || s.afterLevel, before: !!s.beforeLevel });
    for (const l of camp.levels) {
      for (const s of camp.interludes) if (s.beforeLevel === l.id) add(s);
      const hero = camp.squad.find(q => q.id === l.role), clash = { speaker: 'NARRATOR', clash: true, role: l.role, color: hero.color, backdrop: l.intro[l.intro.length - 1].backdrop, text: `${hero.name} vs ${l.bossName.replace(/ \(.*| \/\/.*/, '').toUpperCase()}` };
      out.push({ id: l.id, act: l.act, kind: 'mission', title: l.title, sub: `${hero.name} vs ${l.bossName.replace(/ \(.*| \/\/.*/, '')}`, color: hero.color, backdrop: l.backdrop, cast: [], lines: [...l.intro, clash, ...l.outro], level: l.id });
      for (const s of camp.interludes) if (s.afterLevel === l.id) add(s);
    }
    return out;
  }
  return { frame, chapters, heroOf, moodOf, face, setSprites: (fn) => { sprite = fn; } };
})();
