window.NV_BOSSES = (() => {
  const CFG = window.NV_CONFIG;

  function createBoss(bossIdx, diffCfg, W, scaleLoop = 0, adaptMult = 1.0, ascObj = null) {
    const catalog = CFG.BOSSES;
    const spec = catalog[bossIdx % catalog.length];
    const loopTier = scaleLoop + Math.floor(bossIdx / catalog.length);
    const ascHp = ascObj ? ascObj.hpMult : 1.0;
    const hpMult = diffCfg.bossHp * ascHp * adaptMult * (1 + loopTier * 0.85);
    const maxHp = Math.round(spec.baseHp * hpMult);
    const isWall = spec.pattern === 'world_eater';

    const b = {
      spec, mkTier: loopTier + 1, adaptMult, isWall,
      x: W / 2, y: isWall ? -120 : -100, targetY: isWall ? 82 : 142,
      hp: maxHp, maxHp, phase: 1, maxPhases: isWall ? 4 : 3,
      flash: 0, t: 0, fightTime: 0,
      // Burst-DPS Armor Dampening: prevents trivial 1-second boss deletes!
      dmgThisSec: 0, dpsWindowTimer: 0, armorActive: 0,
      dying: false, dyingTimer: 0,
      fireCd: 1.0, specialCd: 2.6, minionCd: 4.5,
      beams: [], parts: [], decoys: [], blinkAlpha: 1,
      swoopTimer: 0, swoopActive: false, tractorOn: false, tractorTimer: 0,
      gravityActive: false, spiralAng: 0,
      burnTimer: 0, chillTimer: 0, acidTimer: 0, markedTimer: 0
    };

    const p = spec.pattern;
    if (isWall) {
      // COLOSSAL FULL-WIDTH FINAL BOSS: 4 Cyan Shield Conduits + 2 Side Heavy Artillery Bastions!
      const chp = Math.round(95 * hpMult);
      const bhp = Math.round(115 * hpMult);
      b.parts = [
        { kind: 'pylon',  ox: -142, oy: 12, hp: chp, maxHp: chp, fireCd: 1.2 },
        { kind: 'pylon',  ox:  -72, oy: 12, hp: chp, maxHp: chp, fireCd: 1.6 },
        { kind: 'pylon',  ox:   72, oy: 12, hp: chp, maxHp: chp, fireCd: 1.4 },
        { kind: 'pylon',  ox:  142, oy: 12, hp: chp, maxHp: chp, fireCd: 1.8 },
        { kind: 'turret', ox: -212, oy: 24, hp: bhp, maxHp: bhp, fireCd: 1.0 },
        { kind: 'turret', ox:  212, oy: 24, hp: bhp, maxHp: bhp, fireCd: 1.3 }
      ];
    } else if (p === 'dreadnought' || p === 'ignis' || p === 'archon') {
      const thp = Math.round(36 * hpMult);
      b.parts = [
        { kind: 'turret', ox: -50, oy: 22, hp: thp, maxHp: thp, fireCd: 1.1 },
        { kind: 'turret', ox:  50, oy: 22, hp: thp, maxHp: thp, fireCd: 1.5 }
      ];
    } else if (p === 'singularity' || p === 'kraken') {
      const php = Math.round(34 * hpMult);
      for (let k = 0; k < 4; k++) {
        b.parts.push({ kind: 'pylon', angle: (k / 4) * 6.283185, radius: p === 'kraken' ? 80 : 74, ox: 0, oy: 0, hp: php, maxHp: php, fireCd: 1.1 + k * 0.32 });
      }
    } else if (p === 'queen' || p === 'empress') {
      const php = Math.round(38 * hpMult);
      b.parts = [
        { kind: 'pylon', ox: -54, oy: 8, hp: php, maxHp: php, fireCd: 1.3 },
        { kind: 'pylon', ox:  54, oy: 8, hp: php, maxHp: php, fireCd: 1.7 }
      ];
    }
    return b;
  }

  function hasShieldedPylons(b) {
    if (b.spec.pattern === 'singularity') return b.parts.some(p => p.hp > 0);
    if (b.isWall) return b.parts.some(p => p.kind === 'pylon' && p.hp > 0);
    return false;
  }

  // Applies Boss Burst-DPS Armor Dampening (pierced by Eclipse Breaker synergy!)
  function applyBossDamage(b, rawDmg, hasEclipseBreaker) {
    let eff = rawDmg;
    const capPerSec = b.maxHp * 0.13; // Max ~13% HP/sec before adaptive armor dampens burst!
    if (!hasEclipseBreaker && b.dmgThisSec > capPerSec) {
      eff *= 0.32;
      b.armorActive = 0.55;
    }
    b.dmgThisSec += eff;
    b.hp -= eff;
    b.flash = 0.05;
    return eff;
  }

  function updateBoss(b, dt, edt, api) {
    const { W, H, player, diffCfg, fireBullet, fireRadial, spawnMinion, spawnPowerup, spawnParticles, spawnRing, addShake, screenFlash, spawnPopup, playSfx } = api;

    if (b.dying) {
      b.dyingTimer -= dt;
      if (Math.random() < dt * 20) {
        const spanX = b.isWall ? 460 : 120;
        const rx = b.x + (Math.random() - 0.5) * spanX, ry = b.y + (Math.random() - 0.5) * 80;
        spawnParticles(rx, ry, ['#ff1a3c', '#ffd700', '#00ffdd', '#ff44ee', '#ffffff'], 12, 250, 4);
        spawnRing(rx, ry, 74, 'ringGold', 0.28);
        playSfx('boss_crack', 0.55);
      }
      return b.dyingTimer <= 0 ? 'DEAD' : 'DYING';
    }

    b.fightTime += dt;
    b.dpsWindowTimer += dt;
    if (b.dpsWindowTimer >= 1.0) { b.dpsWindowTimer = 0; b.dmgThisSec = 0; }
    if (b.armorActive > 0) b.armorActive = Math.max(0, b.armorActive - dt);
    if (b.flash > 0) b.flash -= dt;
    if (b.chillTimer > 0) b.chillTimer = Math.max(0, b.chillTimer - dt);
    if (b.markedTimer > 0) b.markedTimer = Math.max(0, b.markedTimer - dt);
    if (b.acidTimer > 0) { b.acidTimer = Math.max(0, b.acidTimer - dt); b.hp -= dt * 4.5; }
    if (b.burnTimer > 0) { b.burnTimer = Math.max(0, b.burnTimer - dt); b.hp -= dt * 4.8; }
    if (b.hp <= 0) { api.onBossKilled(); return 'DYING'; }

    const bdt = edt * (b.chillTimer > 0 ? 0.82 : 1.0);
    b.t += bdt;

    const hpFrac = b.hp / b.maxHp;
    let newPhase = 1;
    if (b.isWall) newPhase = hpFrac <= 0.25 ? 4 : (hpFrac <= 0.52 ? 3 : (hpFrac <= 0.78 ? 2 : 1));
    else newPhase = hpFrac <= 0.34 ? 3 : (hpFrac <= 0.67 ? 2 : 1);

    if (newPhase > b.phase) {
      b.phase = newPhase; b.beams.length = 0; b.decoys.length = 0; b.tractorOn = false; b.swoopActive = false;
      playSfx('boss_warn', 1.0); addShake(12, 0.45);
      screenFlash(b.phase >= 3 ? '#ff1a3c' : '#ff7700', 0.38);
      spawnRing(b.x, b.y, 200, b.phase >= 3 ? 'ringRed' : 'ringGold', 0.5);
      spawnPopup(W / 2, b.y + (b.isWall ? 70 : -46), `PHASE ${b.phase}/${b.maxPhases} // OVERDRIVE!`, b.phase >= 3 ? '#ff1a3c' : '#ffe44d', 15, 1.4, true);
      spawnPowerup(b.x, b.y + 40);
      // On Final Boss Phase 3, re-energize 2 Conduits!
      if (b.isWall && b.phase === 3) {
        for (let k = 0; k < 2; k++) { b.parts[k].hp = Math.round(b.parts[k].maxHp * 0.55); }
      }
    }

    for (let i = b.beams.length - 1; i >= 0; i--) {
      const bm = b.beams[i]; bm.timer -= bdt;
      if (bm.followBoss) bm.x = b.x + (bm.ox || 0);
      if (bm.sweepVx) bm.x += bm.sweepVx * bdt;
      if (bm.state === 'CHARGE' && bm.timer <= 0) { bm.state = 'FIRE'; bm.timer = bm.fireDur || 0.9; addShake(7, 0.4); playSfx('nova', 0.6); }
      else if (bm.state === 'FIRE') {
        const hw = (player.dual ? 26 : player.hitbox) + bm.width * 0.42;
        if (Math.abs(player.x - bm.x) < hw && player.y > b.y) api.hitPlayer();
        if (bm.timer <= 0) b.beams.splice(i, 1);
      }
    }

    for (const p of b.parts) {
      if (p.hp <= 0) continue;
      if (p.radius) { p.angle += bdt * (b.phase >= 3 ? 2.1 : 1.35); p.ox = Math.cos(p.angle) * p.radius; p.oy = Math.sin(p.angle) * p.radius * 0.62; }
      p.fireCd -= bdt * diffCfg.fireRate;
      if (p.fireCd <= 0) {
        p.fireCd = (b.phase >= 3 ? 1.05 : 1.55) + Math.random() * 0.35;
        fireBullet(b.x + p.ox, b.y + p.oy + 14, 1.02, 0, b.isWall ? 2 : 0);
      }
    }

    const pat = b.spec.pattern;
    b.fireCd -= bdt * diffCfg.fireRate;
    b.specialCd -= bdt;
    b.minionCd -= bdt;

    // =========================================================
    // SUPER FINAL BOSS #11: ASTRAL ECLIPSE (FULL-WIDTH WALL!)
    // =========================================================
    if (pat === 'world_eater') {
      b.x = W / 2 + Math.sin(b.t * 0.45) * 14; // Colossal wall barely sways—fills entire top!
      b.y = b.targetY + Math.sin(b.t * 1.1) * 5;
      b.gravityActive = b.phase >= 3;
      if (b.gravityActive) player.x += Math.sign(b.x - player.x) * (b.phase === 4 ? 38 : 22) * dt;

      if (b.fireCd <= 0) {
        b.spiralAng += 0.32;
        if (b.phase === 1) {
          b.fireCd = 0.72;
          // Wall-to-wall staggered crimson rain curtain!
          for (let x = 35; x <= W - 35; x += 66) {
            fireRadial(x + Math.sin(b.spiralAng) * 20, b.y + 52, Math.PI * 0.5, 200 * diffCfg.bulletSpeed, 0);
          }
        } else if (b.phase === 2) {
          b.fireCd = 0.48;
          for (let k = 0; k < 7; k++) {
            const ang = Math.PI * 0.15 + (k / 6) * Math.PI * 0.7;
            fireRadial(b.x, b.y + 42, ang + Math.sin(b.spiralAng) * 0.25, 225 * diffCfg.bulletSpeed, 4);
          }
        } else if (b.phase === 3) {
          b.fireCd = 0.30;
          for (let k = 0; k < 5; k++) {
            fireRadial(b.x - 160, b.y + 48, b.spiralAng + (k / 5) * 6.283185, 205 * diffCfg.bulletSpeed, 5, { curve: 0.35 });
            fireRadial(b.x + 160, b.y + 48, -b.spiralAng + (k / 5) * 6.283185, 205 * diffCfg.bulletSpeed, 5, { curve: -0.35 });
          }
        } else {
          // PHASE 4: ECLIPSE APOCALYPSE
          b.fireCd = 0.22;
          for (let k = 0; k < 6; k++) {
            fireRadial(b.x, b.y + 44, b.spiralAng + (k / 6) * 6.283185, 230 * diffCfg.bulletSpeed, k % 2 === 0 ? 0 : 1);
          }
        }
      }

      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 4 ? 2.6 : 3.4;
        if (b.phase === 1) {
          b.beams.push({ x: player.x, state: 'CHARGE', timer: 0.85, fireDur: 0.85, width: 28, color: '#ff1a3c' });
        } else if (b.phase === 2) {
          // Sweeping wall-to-wall Twin Laser Gates!
          b.beams.push({ x: 55, sweepVx: 72, state: 'CHARGE', timer: 0.9, fireDur: 1.5, width: 24, color: '#ff5500' });
          b.beams.push({ x: W - 55, sweepVx: -72, state: 'CHARGE', timer: 0.9, fireDur: 1.5, width: 24, color: '#ff5500' });
        } else {
          // Triple Eclipse Judgment Pillars!
          b.beams.push({ x: player.x, state: 'CHARGE', timer: 0.8, fireDur: 0.85, width: 26, color: '#ff1a3c' });
          b.beams.push({ x: 110, state: 'CHARGE', timer: 0.85, fireDur: 0.85, width: 24, color: '#ff0099' });
          b.beams.push({ x: W - 110, state: 'CHARGE', timer: 0.85, fireDur: 0.85, width: 24, color: '#ff0099' });
        }
        playSfx('boss_warn', 0.9);
      }

      if (b.minionCd <= 0) {
        b.minionCd = b.phase >= 3 ? 4.2 : 5.5;
        spawnMinion('void_eye', 90, b.y + 62);
        spawnMinion('rift_weaver', W - 90, b.y + 62);
      }
    } else if (pat === 'biomass') {
      b.x = W / 2 + Math.sin(b.t * (b.phase === 3 ? 1.45 : 1.0)) * 150; b.y = b.targetY + Math.sin(b.t * 2.5) * 20;
      if (b.fireCd <= 0) {
        b.fireCd = b.phase === 3 ? 0.65 : 1.0;
        const cnt = b.phase === 3 ? 7 : 5;
        for (let k = 0; k < cnt; k++) fireRadial(b.x, b.y + 26, Math.PI * 0.2 + (k / (cnt - 1)) * Math.PI * 0.6, 215 * diffCfg.bulletSpeed, 6, { bounce: b.phase >= 2 });
      }
      if (b.specialCd <= 0) { b.specialCd = 3.5; for (let k = -1; k <= 1; k++) spawnMinion('acid_blob', b.x + k * 48, b.y + 24); }
    } else if (pat === 'dreadnought' || pat === 'ignis') {
      b.x = W / 2 + Math.sin(b.t * (b.phase === 3 ? 1.35 : 0.9)) * 140; b.y = b.targetY + Math.sin(b.t * 2.1) * 14;
      if (b.fireCd <= 0) {
        if (b.phase === 1) { b.fireCd = 1.1; for (let k = -2; k <= 2; k++) fireBullet(b.x, b.y + 34, 0.96, k * 0.19, pat === 'ignis' ? 1 : 0); }
        else if (b.phase === 2) { b.fireCd = 0.85; for (let k = 0; k < 7; k++) fireRadial(b.x, b.y + 30, Math.PI * 0.2 + (k / 6) * Math.PI * 0.6, 230 * diffCfg.bulletSpeed, 4); }
        else { b.fireCd = 0.22; b.spiralAng += 0.36; fireRadial(b.x, b.y + 24, Math.PI * 0.5 + Math.sin(b.spiralAng) * 0.95, 255 * diffCfg.bulletSpeed, 0); fireRadial(b.x, b.y + 24, Math.PI * 0.5 - Math.sin(b.spiralAng) * 0.95, 255 * diffCfg.bulletSpeed, 1); }
      }
      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 3 ? 2.8 : 3.4;
        if (b.phase === 1) b.beams.push({ x: b.x, ox: 0, followBoss: true, state: 'CHARGE', timer: 0.88, fireDur: 0.9, width: 32, color: '#ff1a3c' });
        else if (b.phase === 2) { b.beams.push({ x: 85, sweepVx: 60, state: 'CHARGE', timer: 0.85, fireDur: 1.2, width: 22, color: '#ff5500' }); b.beams.push({ x: W - 85, sweepVx: -60, state: 'CHARGE', timer: 0.85, fireDur: 1.2, width: 22, color: '#ff5500' }); }
        else { b.beams.push({ x: b.x - 42, ox: -42, followBoss: true, state: 'CHARGE', timer: 0.78, fireDur: 0.95, width: 26, color: '#ff1a3c' }); b.beams.push({ x: b.x + 42, ox: 42, followBoss: true, state: 'CHARGE', timer: 0.78, fireDur: 0.95, width: 26, color: '#ff1a3c' }); }
        playSfx('boss_warn', 0.8);
      }
      if (b.minionCd <= 0) { b.minionCd = 5.0; spawnMinion('cinder_wasp', b.x - 56, b.y + 20); spawnMinion('cinder_wasp', b.x + 56, b.y + 20); }
    } else if (pat === 'empress' || pat === 'archon') {
      b.x = W / 2 + Math.sin(b.t * 1.1) * 145; b.y = b.targetY + Math.cos(b.t * 2.0) * 16;
      if (b.fireCd <= 0) {
        b.fireCd = b.phase === 3 ? 0.52 : 0.90; b.spiralAng += 0.45;
        const cnt = b.phase === 3 ? 10 : 8;
        for (let k = 0; k < cnt; k++) fireRadial(b.x, b.y + 12, b.spiralAng + (k / cnt) * 6.283185, 205 * diffCfg.bulletSpeed, pat === 'empress' ? 5 : 4);
      }
      if (b.specialCd <= 0) {
        b.specialCd = 3.1;
        for (const cx of (b.phase === 3 ? [player.x, player.x - 105, player.x + 105] : [player.x - 65, player.x + 65]))
          b.beams.push({ x: Math.max(30, Math.min(W - 30, cx)), state: 'CHARGE', timer: 0.80, fireDur: 0.8, width: 22, color: pat === 'empress' ? '#ff0099' : '#ff5500' });
        playSfx('boss_warn', 0.85);
      }
      if (b.minionCd <= 0) { b.minionCd = 5.2; spawnMinion(pat === 'empress' ? 'frost_wraith' : 'solar_cherub', b.x - 55, b.y + 22); spawnMinion(pat === 'empress' ? 'hail_prism' : 'seraph_lance', b.x + 55, b.y + 22); }
    } else if (pat === 'queen') {
      if (b.swoopActive) {
        b.swoopTimer += bdt; const p = b.swoopTimer / 2.4;
        b.x = W / 2 + Math.sin(p * 6.283185) * 185; b.y = b.targetY + Math.sin(p * Math.PI) * 210;
        if (Math.random() < bdt * 5) fireRadial(b.x, b.y + 28, Math.PI * 0.5 + (Math.random() - 0.5) * 0.7, 135 * diffCfg.bulletSpeed, 6, { bounce: true });
        if (p >= 1) { b.swoopActive = false; b.y = b.targetY; }
      } else { b.x = W / 2 + Math.sin(b.t * 1.15) * 145; b.y = b.targetY + Math.cos(b.t * 2.4) * 16; }
      if (b.fireCd <= 0) { b.fireCd = b.phase === 3 ? 0.68 : 1.0; for (let k = -2; k <= 2; k++) fireRadial(b.x, b.y + 28, Math.PI * 0.5 + k * 0.34, 235 * diffCfg.bulletSpeed, 6, { bounce: true }); }
      if (b.specialCd <= 0) {
        if (b.phase === 2) { b.specialCd = 4.2; b.tractorOn = true; b.tractorTimer = 2.0; playSfx('dive', 0.9); }
        else if (b.phase === 3) { b.specialCd = 4.3; b.swoopActive = true; b.swoopTimer = 0; playSfx('boss_warn', 0.85); }
        else { b.specialCd = 4.3; for (let k = -1; k <= 1; k++) spawnMinion('acid_spitter', b.x + k * 48, b.y + 26); }
      }
      if (b.tractorOn) { b.tractorTimer -= bdt; if (Math.abs(player.x - b.x) < 70) player.x += (b.x - player.x) * 2.5 * dt; if (b.tractorTimer <= 0) b.tractorOn = false; }
    } else if (pat === 'phantom' || pat === 'chrono') {
      b.blinkAlpha = Math.min(1, b.blinkAlpha + dt * 2.5);
      b.x = Math.max(95, Math.min(W - 95, b.x + Math.sin(b.t * 1.45) * 58 * bdt)); b.y = b.targetY + Math.sin(b.t * 2.4) * 18;
      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 3 ? 2.4 : 3.2;
        spawnRing(b.x, b.y, 75, 'ringMagenta', 0.35); b.x = 95 + Math.random() * (W - 190); b.blinkAlpha = 0.2;
        spawnRing(b.x, b.y, 75, 'ringRed', 0.35); playSfx('dive', 0.9);
        if (b.phase >= 2) { b.decoys = [{ x: Math.max(80, Math.min(W - 80, W - b.x)), y: b.y + 12, life: 2.2 }]; b.beams.push({ x: player.x, state: 'CHARGE', timer: 0.76, fireDur: 0.65, width: 18, color: '#ff0099' }); }
        if (b.phase === 3) { const off = Math.random() * 0.5; for (let k = 0; k < 14; k++) fireRadial(b.x, b.y + 10, off + (k / 14) * 6.283185, 210 * diffCfg.bulletSpeed, 5, { curve: pat === 'chrono' ? 0.6 : 0 }); }
      }
      for (let i = b.decoys.length - 1; i >= 0; i--) { b.decoys[i].life -= bdt; if (b.decoys[i].life <= 0) b.decoys.splice(i, 1); }
      if (b.fireCd <= 0) { b.fireCd = b.phase === 3 ? 0.68 : 0.98; fireBullet(b.x - 24, b.y + 24, 1.12, -0.1, 2); fireBullet(b.x + 24, b.y + 24, 1.12, 0.1, 2); if (b.phase >= 2) fireRadial(b.x, b.y + 26, Math.PI * 0.5, 168 * diffCfg.bulletSpeed, 7, { homing: true, hp: 1 }); }
      if (b.minionCd <= 0) { b.minionCd = 5.0; spawnMinion('glitch_dart', b.x - 50, b.y + 20); spawnMinion('glitch_dart', b.x + 50, b.y + 20); }
    } else {
      b.x = W / 2 + Math.sin(b.t * 0.8) * 115; b.y = b.targetY + 12 + Math.cos(b.t * 1.4) * 16;
      b.gravityActive = (pat === 'singularity' && b.phase >= 2);
      if (b.gravityActive) player.x += Math.sign(b.x - player.x) * (b.phase === 3 ? 44 : 26) * dt;
      if (b.fireCd <= 0) {
        b.spiralAng += (b.phase === 3 ? 0.28 : 0.36);
        if (b.phase === 1) { b.fireCd = 0.78; for (let k = 0; k < 6; k++) fireRadial(b.x, b.y, b.spiralAng + (k / 6) * 6.283185, 195 * diffCfg.bulletSpeed, 4); }
        else if (b.phase === 2) { b.fireCd = 0.38; for (let k = 0; k < 4; k++) fireRadial(b.x, b.y, b.spiralAng + (k / 4) * 6.283185, 215 * diffCfg.bulletSpeed, 5, { curve: 0.6 }); }
        else { b.fireCd = 0.25; for (let k = 0; k < 5; k++) fireRadial(b.x, b.y, b.spiralAng + (k / 5) * 6.283185, 230 * diffCfg.bulletSpeed, k % 2 === 0 ? 0 : 1); }
      }
      if (b.specialCd <= 0) {
        b.specialCd = b.phase === 3 ? 2.6 : 3.5;
        b.beams.push({ x: player.x, state: 'CHARGE', timer: 0.80, fireDur: 0.82, width: 24, color: '#ff0099' });
        if (b.phase === 3) { b.beams.push({ x: b.x - 85, ox: -85, followBoss: true, state: 'CHARGE', timer: 0.85, fireDur: 0.85, width: 20, color: '#ff1a3c' }); b.beams.push({ x: b.x + 85, ox: 85, followBoss: true, state: 'CHARGE', timer: 0.85, fireDur: 0.85, width: 20, color: '#ff1a3c' }); }
        playSfx('boss_warn', 0.9);
      }
      if (b.minionCd <= 0) { b.minionCd = 5.4; spawnMinion('void_eye', b.x - 68, b.y + 30); spawnMinion('void_leech', b.x + 68, b.y + 30); }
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
        ctx.beginPath(); ctx.moveTo(bm.x, b.y + (b.isWall ? 50 : 24)); ctx.lineTo(bm.x, H); ctx.stroke();
        queueGlow(TEX.glowRed, bm.x, b.y + (b.isWall ? 52 : 28), 36, 0.78);
      } else {
        const y0 = (b.y + (b.isWall ? 48 : 24)) | 0;
        ctx.fillStyle = bm.color; ctx.globalAlpha = 0.78; ctx.fillRect((bm.x - bm.width * 0.5) | 0, y0, bm.width | 0, H - y0);
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect((bm.x - bm.width * 0.2) | 0, y0, (bm.width * 0.4) | 0, H - y0);
      }
    }

    const baseImg = SPR.getSprite(b.spec.sprite), drawImg = b.flash > 0 ? SPR.getFlashSprite(b.spec.sprite) : baseImg;
    for (const d of b.decoys) { ctx.globalAlpha = 0.36; drawSpriteFitted(baseImg, d.x, d.y, 118, 66, 0); ctx.globalAlpha = 1; }

    ctx.globalAlpha = b.blinkAlpha;
    if (b.isWall) {
      // COLOSSAL FULL-WIDTH WALL RENDER (520 x 148!)
      queueGlow(TEX.glowRed, b.x, b.y + 8, 120, 0.48);
      drawSpriteFitted(drawImg, b.x, b.y, 520, 148, 0);
    } else {
      queueGlow(TEX[b.spec.glow] || TEX.glowRed, b.x, b.y, 90, 0.42);
      drawSpriteFitted(drawImg, b.x, b.y, 120, 68, 0);
    }
    ctx.globalAlpha = 1;

    if (b.armorActive > 0) {
      ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(b.x, b.y + (b.isWall ? 6 : 0), b.isWall ? 64 : 58, 0, 6.283185); ctx.stroke();
    }
    if (hasShieldedPylons(b)) {
      ctx.strokeStyle = '#00ffdd'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(b.x, b.y + (b.isWall ? 6 : 0), 56, 0, 6.283185); ctx.stroke();
    }

    const tImg = SPR.getSprite('bosses/turret'), pImg = SPR.getSprite('bosses/pylon');
    for (const p of b.parts) {
      if (p.hp <= 0) continue;
      const px = b.x + p.ox, py = b.y + p.oy;
      drawSpriteFitted(p.kind === 'turret' ? tImg : pImg, px, py, 28, 28, 0);
      // Mini health pip under wall subsystems
      if (b.isWall) {
        ctx.fillStyle = '#090d1a'; ctx.fillRect((px - 14) | 0, (py + 16) | 0, 28, 4);
        ctx.fillStyle = p.kind === 'pylon' ? '#00ffdd' : '#ff3355';
        ctx.fillRect((px - 14) | 0, (py + 16) | 0, (28 * Math.max(0, p.hp / p.maxHp)) | 0, 4);
      }
    }

    // Segmented Multi-Phase Boss Health Bar (at bottom of wall or top of screen)
    const bw = 340, bh = 12, bx = (W / 2 - bw / 2) | 0, by = b.isWall ? 162 : 52;
    ctx.fillStyle = 'rgba(0,0,0,0.80)'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    const frac = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = b.phase >= 3 ? '#ff1a3c' : (b.phase === 2 ? '#ff7700' : '#38e8ff');
    ctx.fillRect(bx, by, (bw * frac) | 0, bh);
    ctx.strokeStyle = b.isWall ? '#ffd700' : '#99b8ff'; ctx.lineWidth = 1.2; ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);

    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
    const adaptTxt = b.adaptMult > 1.05 ? ` [ADAPT x${b.adaptMult.toFixed(2)}]` : '';
    const st = hasShieldedPylons(b) ? ' [BREAK CONDUITS!]' : (b.armorActive > 0 ? ' [ARMOR ACTIVE!]' : ` [P${b.phase}/${b.maxPhases}]`);
    ctx.fillText(b.spec.name + st + adaptTxt, W / 2, by - 4);
  }

  return { createBoss, updateBoss, hasShieldedPylons, applyBossDamage, drawBoss };
})();
