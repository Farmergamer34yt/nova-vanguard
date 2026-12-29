window.NV_BOSSES = (() => {
  const CFG = window.NV_CONFIG;

  function createBoss(bossIdx, diffCfg, W, scaleLoop = 0) {
    const catalog = CFG.BOSSES;
    const spec = catalog[bossIdx % catalog.length];
    const loopTier = scaleLoop + Math.floor(bossIdx / catalog.length);
    const hpMult = diffCfg.bossHp * (1 + loopTier * 0.78);
    const maxHp = Math.round(spec.baseHp * hpMult);

    const b = {
      spec, mkTier: loopTier + 1,
      x: W / 2, y: -100, targetY: 142,
      hp: maxHp, maxHp, phase: 1, flash: 0, t: 0,
      dying: false, dyingTimer: 0,
      fireCd: 1.0, specialCd: 2.8, minionCd: 4.5,
      beams: [], parts: [], decoys: [], blinkAlpha: 1,
      swoopTimer: 0, swoopActive: false, tractorOn: false, tractorTimer: 0,
      gravityActive: false, spiralAng: 0,
      burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0,
      chronoFreeze: 0
    };

    const p = spec.pattern;
    if (p === 'dreadnought' || p === 'ignis' || p === 'archon') {
      const thp = Math.round(30 * hpMult);
      b.parts = [
        { kind: 'turret', ox: -50, oy: 22, hp: thp, maxHp: thp, fireCd: 1.1 },
        { kind: 'turret', ox:  50, oy: 22, hp: thp, maxHp: thp, fireCd: 1.5 }
      ];
    } else if (p === 'singularity' || p === 'kraken') {
      const php = Math.round(28 * hpMult);
      for (let k = 0; k < 4; k++) {
        b.parts.push({
          kind: 'pylon', angle: (k / 4) * 6.283185, radius: p === 'kraken' ? 80 : 74,
          ox: 0, oy: 0, hp: php, maxHp: php, fireCd: 1.1 + k * 0.32
        });
      }
    } else if (p === 'queen' || p === 'empress') {
      const php = Math.round(32 * hpMult);
      b.parts = [
        { kind: 'pylon', ox: -54, oy: 8, hp: php, maxHp: php, fireCd: 1.3 },
        { kind: 'pylon', ox:  54, oy: 8, hp: php, maxHp: php, fireCd: 1.7 }
      ];
    }
    return b;
  }

  function hasShieldedPylons(b) {
    return b.spec.pattern === 'singularity' && b.parts.some(p => p.hp > 0);
  }

  function updateBoss(b, dt, edt, api) {
    const { W, H, player, diffCfg, fireBullet, fireRadial, spawnMinion, spawnPowerup, spawnParticles, spawnRing, addShake, screenFlash, spawnPopup, playSfx } = api;

    if (b.dying) {
      b.dyingTimer -= dt;
      if (Math.random() < dt * 16) {
        const rx = b.x + (Math.random() - 0.5) * 120, ry = b.y + (Math.random() - 0.5) * 60;
        spawnParticles(rx, ry, ['#ff1a3c', '#ff7700', '#38e8ff', '#ff44ee', '#ffffff'], 10, 230, 3.8);
        spawnRing(rx, ry, 60, 'ringGold', 0.26);
        playSfx('kill', 0.7);
      }
      return b.dyingTimer <= 0 ? 'DEAD' : 'DYING';
    }

    if (b.flash > 0) b.flash -= dt;
    if (b.chillTimer > 0) b.chillTimer = Math.max(0, b.chillTimer - dt);
    if (b.markedTimer > 0) b.markedTimer = Math.max(0, b.markedTimer - dt);
    if (b.acidTimer > 0) { b.acidTimer = Math.max(0, b.acidTimer - dt); b.hp -= dt * 4.2; }
    if (b.burnTimer > 0) { b.burnTimer = Math.max(0, b.burnTimer - dt); b.hp -= dt * 4.5; }
    if (b.hp <= 0) { api.onBossKilled(); return 'DYING'; }

    const bdt = edt * (b.chillTimer > 0 ? 0.80 : 1.0);
    b.t += bdt;

    const hpFrac = b.hp / b.maxHp;
    const newPhase = hpFrac <= 0.34 ? 3 : (hpFrac <= 0.67 ? 2 : 1);
    if (newPhase > b.phase) {
      b.phase = newPhase; b.beams.length = 0; b.decoys.length = 0; b.tractorOn = false; b.swoopActive = false;
      playSfx('boss_warn', 1.0); addShake(10, 0.4);
      screenFlash(b.phase === 3 ? '#ff1a3c' : '#ff7700', 0.35);
      spawnRing(b.x, b.y, 175, b.phase === 3 ? 'ringRed' : 'ringGold', 0.48);
      spawnPopup(W / 2, b.y - 46, b.phase === 3 ? 'PHASE 3 // OVERDRIVE!' : 'PHASE 2 ENGAGED!', b.phase === 3 ? '#ff1a3c' : '#ffaa33', 15, 1.3);
      spawnPowerup(b.x, b.y + 20);
    }

    for (let i = b.beams.length - 1; i >= 0; i--) {
      const bm = b.beams[i]; bm.timer -= bdt;
      if (bm.followBoss) bm.x = b.x + (bm.ox || 0);
      if (bm.sweepVx) bm.x += bm.sweepVx * bdt;
      if (bm.state === 'CHARGE' && bm.timer <= 0) { bm.state = 'FIRE'; bm.timer = bm.fireDur || 0.9; addShake(6, 0.4); playSfx('nova', 0.6); }
      else if (bm.state === 'FIRE') {
        const hw = (player.dual ? 26 : player.hitbox) + bm.width * 0.42;
        if (Math.abs(player.x - bm.x) < hw && player.y > b.y) api.hitPlayer();
        if (bm.timer <= 0) b.beams.splice(i, 1);
      }
    }

    for (const p of b.parts) {
      if (p.hp <= 0) continue;
      if (p.radius) { p.angle += bdt * (b.phase === 3 ? 2.1 : 1.35); p.ox = Math.cos(p.angle) * p.radius; p.oy = Math.sin(p.angle) * p.radius * 0.62; }
      p.fireCd -= bdt * diffCfg.fireRate;
      if (p.fireCd <= 0) {
        p.fireCd = (b.phase === 3 ? 1.1 : 1.6) + Math.random() * 0.35;
        fireBullet(b.x + p.ox, b.y + p.oy + 10, 1.0, 0, b.spec.pattern === 'kraken' ? 2 : 0);
      }
    }

    const pat = b.spec.pattern;
    b.fireCd -= bdt * diffCfg.fireRate;
    b.specialCd -= bdt;
    b.minionCd -= bdt;

    if (pat === 'biomass') {
      b.x = W / 2 + Math.sin(b.t * (b.phase === 3 ? 1.45 : 1.0)) * 150;
      b.y = b.targetY + Math.sin(b.t * 2.5) * 20;
      if (b.fireCd <= 0) {
        b.fireCd = b.phase === 3 ? 0.68 : 1.05;
        const cnt = b.phase === 3 ? 7 : 5;
        for (let k = 0; k < cnt; k++) {
          const ang = Math.PI * 0.2 + (k / (cnt - 1)) * Math.PI * 0.6;
          fireRadial(b.x, b.y + 26, ang, 210 * diffCfg.bulletSpeed, 6, { bounce: b.phase >= 2 });
        }
      }
      if (b.specialCd <= 0) {
        b.specialCd = 3.6;
        for (let k = -1; k <= 1; k++) spawnMinion('acid_blob', b.x + k * 48, b.y + 24);
      }
    } else if (pat === 'dreadnought' || pat === 'ignis') {
      b.x = W / 2 + Math.sin(b.t * (b.phase === 3 ? 1.35 : 0.9)) * 140;
      b.y = b.targetY + Math.sin(b.t * 2.1) * 14;
      if (b.fireCd <= 0) {
        if (b.phase === 1) { b.fireCd = 1.15; for (let k = -2; k <= 2; k++) fireBullet(b.x, b.y + 34, 0.95, k * 0.19, pat === 'ignis' ? 1 : 0); }
        else if (b.phase === 2) { b.fireCd = 0.88; for (let k = 0; k < 7; k++) fireRadial(b.x, b.y + 30, Math.PI * 0.2 + (k / 6) * Math.PI * 0.6, 225 * diffCfg.bulletSpeed, 4); }
        else { b.fireCd = 0.23; b.spiralAng += 0.36; fireRadial(b.x, b.y + 24, Math.PI * 0.5 + Math.sin(b.spiralAng) * 0.95, 250 * diffCfg.bulletSpeed, 0); fireRadial(b.x, b.y + 24, Math.PI * 0.5 - Math.sin(b.spiralAng) * 0.95, 250 * diffCfg.bulletSpeed, 1); }
      }
      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 3 ? 2.9 : 3.5;
        if (b.phase === 1) b.beams.push({ x: b.x, ox: 0, followBoss: true, state: 'CHARGE', timer: 0.9, fireDur: 0.9, width: 32, color: '#ff1a3c' });
        else if (b.phase === 2) { b.beams.push({ x: 85, sweepVx: 60, state: 'CHARGE', timer: 0.85, fireDur: 1.2, width: 22, color: '#ff5500' }); b.beams.push({ x: W - 85, sweepVx: -60, state: 'CHARGE', timer: 0.85, fireDur: 1.2, width: 22, color: '#ff5500' }); }
        else { b.beams.push({ x: b.x - 42, ox: -42, followBoss: true, state: 'CHARGE', timer: 0.78, fireDur: 0.95, width: 26, color: '#ff1a3c' }); b.beams.push({ x: b.x + 42, ox: 42, followBoss: true, state: 'CHARGE', timer: 0.78, fireDur: 0.95, width: 26, color: '#ff1a3c' }); }
        playSfx('boss_warn', 0.8);
      }
      if (b.minionCd <= 0) { b.minionCd = 5.2; spawnMinion('cinder_wasp', b.x - 56, b.y + 20); spawnMinion('cinder_wasp', b.x + 56, b.y + 20); }
    } else if (pat === 'empress' || pat === 'archon') {
      b.x = W / 2 + Math.sin(b.t * 1.1) * 145;
      b.y = b.targetY + Math.cos(b.t * 2.0) * 16;
      if (b.fireCd <= 0) {
        b.fireCd = b.phase === 3 ? 0.55 : 0.95;
        b.spiralAng += 0.45;
        const cnt = b.phase === 3 ? 10 : 8;
        for (let k = 0; k < cnt; k++) fireRadial(b.x, b.y + 12, b.spiralAng + (k / cnt) * 6.283185, 200 * diffCfg.bulletSpeed, pat === 'empress' ? 5 : 4);
      }
      if (b.specialCd <= 0) {
        b.specialCd = 3.2;
        const cols = b.phase === 3 ? [player.x, player.x - 105, player.x + 105] : [player.x - 65, player.x + 65];
        for (const cx of cols) b.beams.push({ x: Math.max(30, Math.min(W - 30, cx)), state: 'CHARGE', timer: 0.82, fireDur: 0.8, width: 22, color: pat === 'empress' ? '#ff0099' : '#ff5500' });
        playSfx('boss_warn', 0.85);
      }
      if (b.minionCd <= 0) { b.minionCd = 5.4; spawnMinion(pat === 'empress' ? 'frost_wraith' : 'solar_cherub', b.x - 55, b.y + 22); spawnMinion(pat === 'empress' ? 'hail_prism' : 'seraph_lance', b.x + 55, b.y + 22); }
    } else if (pat === 'queen') {
      if (b.swoopActive) {
        b.swoopTimer += bdt; const p = b.swoopTimer / 2.4;
        b.x = W / 2 + Math.sin(p * 6.283185) * 185; b.y = b.targetY + Math.sin(p * Math.PI) * 210;
        if (Math.random() < bdt * 5) fireRadial(b.x, b.y + 28, Math.PI * 0.5 + (Math.random() - 0.5) * 0.7, 130 * diffCfg.bulletSpeed, 6, { bounce: true });
        if (p >= 1) { b.swoopActive = false; b.y = b.targetY; }
      } else { b.x = W / 2 + Math.sin(b.t * 1.15) * 145; b.y = b.targetY + Math.cos(b.t * 2.4) * 16; }
      if (b.fireCd <= 0) {
        b.fireCd = b.phase === 3 ? 0.72 : 1.05;
        for (let k = -2; k <= 2; k++) fireRadial(b.x, b.y + 28, Math.PI * 0.5 + k * 0.34, 230 * diffCfg.bulletSpeed, 6, { bounce: true });
      }
      if (b.specialCd <= 0) {
        if (b.phase === 2) { b.specialCd = 4.2; b.tractorOn = true; b.tractorTimer = 2.0; playSfx('dive', 0.9); }
        else if (b.phase === 3) { b.specialCd = 4.4; b.swoopActive = true; b.swoopTimer = 0; playSfx('boss_warn', 0.85); }
        else { b.specialCd = 4.4; for (let k = -1; k <= 1; k++) spawnMinion('acid_spitter', b.x + k * 48, b.y + 26); }
      }
      if (b.tractorOn) { b.tractorTimer -= bdt; if (Math.abs(player.x - b.x) < 70) player.x += (b.x - player.x) * 2.5 * dt; if (b.tractorTimer <= 0) b.tractorOn = false; }
    } else if (pat === 'phantom' || pat === 'chrono') {
      b.blinkAlpha = Math.min(1, b.blinkAlpha + dt * 2.5);
      b.x = Math.max(95, Math.min(W - 95, b.x + Math.sin(b.t * 1.45) * 58 * bdt));
      b.y = b.targetY + Math.sin(b.t * 2.4) * 18;
      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 3 ? 2.5 : 3.3;
        spawnRing(b.x, b.y, 75, 'ringMagenta', 0.35);
        b.x = 95 + Math.random() * (W - 190); b.blinkAlpha = 0.2;
        spawnRing(b.x, b.y, 75, 'ringRed', 0.35); playSfx('dive', 0.9);
        if (b.phase >= 2) {
          b.decoys = [{ x: Math.max(80, Math.min(W - 80, W - b.x)), y: b.y + 12, life: 2.2 }];
          b.beams.push({ x: player.x, state: 'CHARGE', timer: 0.78, fireDur: 0.65, width: 18, color: '#ff0099' });
        }
        if (b.phase === 3) {
          const off = Math.random() * 0.5;
          for (let k = 0; k < 14; k++) fireRadial(b.x, b.y + 10, off + (k / 14) * 6.283185, 205 * diffCfg.bulletSpeed, 5, { curve: pat === 'chrono' ? 0.6 : 0 });
        }
      }
      for (let i = b.decoys.length - 1; i >= 0; i--) { b.decoys[i].life -= bdt; if (b.decoys[i].life <= 0) b.decoys.splice(i, 1); }
      if (b.fireCd <= 0) {
        b.fireCd = b.phase === 3 ? 0.70 : 1.02;
        fireBullet(b.x - 24, b.y + 24, 1.12, -0.1, 2); fireBullet(b.x + 24, b.y + 24, 1.12, 0.1, 2);
        if (b.phase >= 2) fireRadial(b.x, b.y + 26, Math.PI * 0.5, 165 * diffCfg.bulletSpeed, 7, { homing: true, hp: 1 });
      }
      if (b.minionCd <= 0) { b.minionCd = 5.2; spawnMinion('glitch_dart', b.x - 50, b.y + 20); spawnMinion('glitch_dart', b.x + 50, b.y + 20); }
    } else {
      // KRAKEN & OMEGA SINGULARITY
      b.x = W / 2 + Math.sin(b.t * 0.8) * 115; b.y = b.targetY + 12 + Math.cos(b.t * 1.4) * 16;
      b.gravityActive = (pat === 'singularity' && b.phase >= 2);
      if (b.gravityActive) player.x += Math.sign(b.x - player.x) * (b.phase === 3 ? 44 : 26) * dt;
      if (b.fireCd <= 0) {
        b.spiralAng += (b.phase === 3 ? 0.28 : 0.36);
        if (b.phase === 1) { b.fireCd = 0.80; for (let k = 0; k < 6; k++) fireRadial(b.x, b.y, b.spiralAng + (k / 6) * 6.283185, 190 * diffCfg.bulletSpeed, 4); }
        else if (b.phase === 2) { b.fireCd = 0.40; for (let k = 0; k < 4; k++) fireRadial(b.x, b.y, b.spiralAng + (k / 4) * 6.283185, 210 * diffCfg.bulletSpeed, 5, { curve: 0.6 }); }
        else { b.fireCd = 0.26; for (let k = 0; k < 5; k++) fireRadial(b.x, b.y, b.spiralAng + (k / 5) * 6.283185, 225 * diffCfg.bulletSpeed, k % 2 === 0 ? 0 : 1); }
      }
      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 3 ? 2.7 : 3.6;
        b.beams.push({ x: player.x, state: 'CHARGE', timer: 0.82, fireDur: 0.82, width: 24, color: '#ff0099' });
        if (b.phase === 3) {
          b.beams.push({ x: b.x - 85, ox: -85, followBoss: true, state: 'CHARGE', timer: 0.88, fireDur: 0.88, width: 20, color: '#ff1a3c' });
          b.beams.push({ x: b.x + 85, ox:  85, followBoss: true, state: 'CHARGE', timer: 0.88, fireDur: 0.88, width: 20, color: '#ff1a3c' });
        }
        playSfx('boss_warn', 0.9);
      }
      if (b.minionCd <= 0) { b.minionCd = 5.5; spawnMinion('void_eye', b.x - 68, b.y + 30); spawnMinion('void_leech', b.x + 68, b.y + 30); }
    }
    return 'ALIVE';
  }

  function drawBoss(ctx, b, globalTime, SPR, drawSpriteFitted, queueGlow, W, H) {
    const TEX = SPR.TEX;
    if (b.gravityActive) {
      ctx.strokeStyle = 'rgba(255,45,160,0.26)'; ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) { const rad = 140 - ((globalTime * 85 + r * 45) % 120); ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(12, rad), 0, 6.283185); ctx.stroke(); }
    }
    if (b.tractorOn) {
      ctx.fillStyle = 'rgba(125,255,43,0.14)';
      ctx.beginPath(); ctx.moveTo(b.x - 16, b.y + 24); ctx.lineTo(b.x + 16, b.y + 24); ctx.lineTo(b.x + 85, H); ctx.lineTo(b.x - 85, H); ctx.closePath(); ctx.fill();
    }
    for (const bm of b.beams) {
      if (bm.state === 'CHARGE') {
        ctx.strokeStyle = Math.floor(globalTime * 22) % 2 === 0 ? bm.color : '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bm.x, b.y + 24); ctx.lineTo(bm.x, H); ctx.stroke();
        queueGlow(TEX.glowRed, bm.x, b.y + 28, 36, 0.78);
      } else {
        ctx.fillStyle = bm.color; ctx.globalAlpha = 0.76; ctx.fillRect((bm.x - bm.width * 0.5) | 0, (b.y + 24) | 0, bm.width | 0, (H - b.y) | 0);
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect((bm.x - bm.width * 0.2) | 0, (b.y + 24) | 0, (bm.width * 0.4) | 0, (H - b.y) | 0);
      }
    }

    const baseImg = SPR.getSprite(b.spec.sprite);
    const drawImg = b.flash > 0 ? SPR.getFlashSprite(b.spec.sprite) : baseImg;
    for (const d of b.decoys) { ctx.globalAlpha = 0.36; drawSpriteFitted(baseImg, d.x, d.y, 118, 66, 0); ctx.globalAlpha = 1; }
    ctx.globalAlpha = b.blinkAlpha;
    queueGlow(TEX[b.spec.glow] || TEX.glowRed, b.x, b.y, 90, 0.42);
    drawSpriteFitted(drawImg, b.x, b.y, 120, 68, 0);
    ctx.globalAlpha = 1;

    if (b.markedTimer > 0) { ctx.strokeStyle = '#ff1a3c'; ctx.lineWidth = 2.5; ctx.strokeRect((b.x - 62) | 0, (b.y - 38) | 0, 124, 76); }
    else if (b.acidTimer > 0) { ctx.strokeStyle = '#7dff2b'; ctx.lineWidth = 2; ctx.strokeRect((b.x - 56) | 0, (b.y - 34) | 0, 112, 68); }
    if (hasShieldedPylons(b)) { ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(b.x, b.y, 56, 0, 6.283185); ctx.stroke(); }

    const tImg = SPR.getSprite('bosses/turret'), pImg = SPR.getSprite('bosses/pylon');
    for (const p of b.parts) if (p.hp > 0) drawSpriteFitted(p.kind === 'turret' ? tImg : pImg, b.x + p.ox, b.y + p.oy, 28, 28, 0);

    const bw = 300, bh = 11, bx = (W / 2 - bw / 2) | 0, by = 52;
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    const frac = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = b.phase === 3 ? '#ff1a3c' : (b.phase === 2 ? '#ff7700' : '#38e8ff');
    ctx.fillRect(bx, by, (bw * frac) | 0, bh);
    ctx.fillStyle = '#040712'; ctx.fillRect(bx + 102, by, 2, bh); ctx.fillRect(bx + 201, by, 2, bh);
    ctx.strokeStyle = '#99b8ff'; ctx.lineWidth = 1; ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 10.5px monospace'; ctx.textAlign = 'center';
    const mk = b.mkTier > 1 ? ` MK.${b.mkTier}` : '';
    ctx.fillText(b.spec.name + mk + (hasShieldedPylons(b) ? ' [BREAK PYLONS!]' : ` [PHASE ${b.phase}/3]`), W / 2, by - 5);
  }

  return { createBoss, updateBoss, hasShieldedPylons, drawBoss };
})();
