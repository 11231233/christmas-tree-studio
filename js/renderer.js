(function (global) {
  'use strict';

  const XmasStudio = (global.XmasStudio = global.XmasStudio || {});

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function seeded(seed) {
    const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Smooth 1D value noise & multi-octave fBM for realistic fractal mountain ridges!
  function valueNoise1D(x, seed) {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return lerp(seeded(i + seed), seeded(i + 1 + seed), u);
  }

  function fbm1D(x, seed, octaves = 4) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    for (let o = 0; o < octaves; o++) {
      val += amp * valueNoise1D(x * freq, seed + o * 57);
      freq *= 2.1;
      amp *= 0.48;
    }
    return val;
  }

  class TreeRenderer {
    constructor() {
      const { WindField, VerletStrand, SnowPhysics, ThermalSystem } = XmasStudio.physics;

      this.windField = new WindField();
      this.snowPhysics = new SnowPhysics(155);
      this.thermal = new ThermalSystem();

      // 5 Verlet soft-body chains for garlands + 5 for string light cables!
      this.garlandStrands = Array.from({ length: 5 }, () => new VerletStrand(11, 1.13));
      this.lightStrands = Array.from({ length: 5 }, () => new VerletStrand(11, 1.11));

      this.fireflies = [];
      this.burstParticles = [];
      this.shootingStars = [];
      this.stars = [];
      this.bokeh = [];

      // 2.5D Mouse Parallax
      this.parallaxTargetX = 0;
      this.parallaxTargetY = 0;
      this.parallaxX = 0;
      this.parallaxY = 0;

      // Tree bend & spring shake physics
      this.treeShake = 0;
      this.treeShakeVel = 0;
      this.treeWindBend = 0;

      // Master light cascade wave (0 = off, 1 = on)
      this.lightWave = 1;
      this.lightWaveTarget = 1;

      // Per-ornament damped pendulum physics
      this.ornPhysics = new Map();
      this.activeBulbs = [];
      this.lastChimneys = [];

      // Sprite & layer caches
      this.flakeSprites = this.buildSnowflakeSprites();
      this.treeCacheKey = '';
      this.treeTierSprites = [];
      this.bgCacheKey = '';
      this.bgCacheCanvas = null;

      this.nextAutoShootingStar = 4 + Math.random() * 6;
      this.initAmbientParticles();

      // Hook snow detachment into burst snowflake particles
      this.snowPhysics.onDetachCallback = (x, y, vx, vy, size, spriteIdx) => {
        this.burstParticles.push({
          x,
          y,
          vx,
          vy,
          life: 1.5,
          decay: 0.55,
          size: size * 1.15,
          color: '#ffffff',
          kind: 'flake',
          spriteIdx,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 4.2
        });
      };
    }

    buildSnowflakeSprites() {
      const sprites = [];
      const size = 64;
      const half = size / 2;

      for (let variant = 0; variant < 6; variant++) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        ctx.translate(half, half);

        ctx.strokeStyle = '#ffffff';
        ctx.fillStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(180, 232, 255, 0.85)';
        ctx.shadowBlur = 4;

        const r = 24;
        for (let i = 0; i < 6; i++) {
          ctx.save();
          ctx.rotate((Math.PI / 3) * i);
          if (variant === 0) {
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r);
            ctx.moveTo(0, -r * 0.68);
            ctx.lineTo(-r * 0.28, -r * 0.9);
            ctx.moveTo(0, -r * 0.68);
            ctx.lineTo(r * 0.28, -r * 0.9);
            ctx.moveTo(0, -r * 0.42);
            ctx.lineTo(-r * 0.34, -r * 0.66);
            ctx.moveTo(0, -r * 0.42);
            ctx.lineTo(r * 0.34, -r * 0.66);
            ctx.stroke();
          } else if (variant === 1) {
            ctx.lineWidth = 1.9;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.38);
            ctx.lineTo(0, -r);
            ctx.moveTo(0, -r * 0.68);
            ctx.lineTo(-r * 0.22, -r * 0.82);
            ctx.moveTo(0, -r * 0.68);
            ctx.lineTo(r * 0.22, -r * 0.82);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.38);
            ctx.lineTo(Math.sin(Math.PI / 3) * r * 0.38, -Math.cos(Math.PI / 3) * r * 0.38);
            ctx.stroke();
          } else if (variant === 2) {
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r * 0.78);
            ctx.moveTo(-r * 0.22, -r * 0.52);
            ctx.lineTo(r * 0.22, -r * 0.52);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -r);
            ctx.lineTo(r * 0.14, -r * 0.82);
            ctx.lineTo(0, -r * 0.66);
            ctx.lineTo(-r * 0.14, -r * 0.82);
            ctx.closePath();
            ctx.fill();
          } else if (variant === 3) {
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r);
            ctx.moveTo(0, -r * 0.56);
            ctx.lineTo(-r * 0.2, -r * 0.72);
            ctx.moveTo(0, -r * 0.56);
            ctx.lineTo(r * 0.2, -r * 0.72);
            ctx.stroke();
            ctx.rotate(Math.PI / 6);
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.25);
            ctx.lineTo(0, -r * 0.6);
            ctx.stroke();
          } else if (variant === 4) {
            ctx.lineWidth = 1.9;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.32);
            ctx.lineTo(0, -r * 0.96);
            ctx.moveTo(0, -r * 0.52);
            ctx.lineTo(-r * 0.26, -r * 0.74);
            ctx.moveTo(0, -r * 0.52);
            ctx.lineTo(r * 0.26, -r * 0.74);
            ctx.moveTo(0, -r * 0.76);
            ctx.lineTo(-r * 0.16, -r * 0.92);
            ctx.moveTo(0, -r * 0.76);
            ctx.lineTo(r * 0.16, -r * 0.92);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.32);
            ctx.lineTo(Math.sin(Math.PI / 3) * r * 0.32, -Math.cos(Math.PI / 3) * r * 0.32);
            ctx.stroke();
          } else {
            ctx.lineWidth = 1.7;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -r * 0.95);
            ctx.moveTo(0, -r * 0.6);
            ctx.lineTo(-r * 0.26, -r * 0.76);
            ctx.moveTo(0, -r * 0.6);
            ctx.lineTo(r * 0.26, -r * 0.76);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, -r * 0.96, 1.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, variant === 1 || variant === 4 ? 2.2 : 3.0, 0, Math.PI * 2);
        ctx.fill();
        sprites.push(c);
      }
      return sprites;
    }

    initAmbientParticles() {
      this.stars = Array.from({ length: 145 }, (_, i) => ({
        x: seeded(i + 1),
        y: seeded(i + 101) * 0.6,
        r: 0.55 + seeded(i + 201) * 1.95,
        phase: seeded(i + 301) * Math.PI * 2,
        speed: 0.9 + seeded(i + 401) * 2.6,
        tint: i % 5 === 0 ? '#b8e2ff' : i % 7 === 0 ? '#ffe4b5' : '#fffdf5'
      }));

      this.bokeh = Array.from({ length: 30 }, (_, i) => ({
        x: seeded(i + 501),
        y: seeded(i + 601),
        r: 18 + seeded(i + 701) * 60,
        phase: seeded(i + 801) * Math.PI * 2,
        speed: 0.2 + seeded(i + 901) * 0.45,
        alpha: 0.05 + seeded(i + 1001) * 0.14
      }));

      this.fireflies = Array.from({ length: 28 }, () => ({
        x: 0.12 + Math.random() * 0.76,
        y: 0.12 + Math.random() * 0.76,
        r: 1.5 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.55 + Math.random() * 1.05
      }));
    }

    setParallax(nx, ny) {
      this.parallaxTargetX = clamp(nx, -1, 1);
      this.parallaxTargetY = clamp(ny, -1, 1);
    }

    setWindLevel(level) {
      this.windField.setStrengthLevel(level);
    }

    setMasterLights(isOn) {
      this.lightWaveTarget = isOn ? 1 : 0;
    }

    injectMouseWind(x, y, vx, vy) {
      this.windField.injectWake(x, y, vx, vy);
    }

    triggerGust(ornaments) {
      const dir = Math.random() > 0.3 ? 1 : -1;
      this.windField.triggerGust(dir);
      this.treeShakeVel += dir * 0.72;
      for (const s of this.garlandStrands) s.applyImpulse(dir * 4.2, 0.5);
      for (const s of this.lightStrands) s.applyImpulse(dir * 3.8, 0.4);
      for (const o of ornaments) {
        this.triggerOrnamentSwing(o.id, dir * (2.2 + Math.random() * 2.5));
      }
    }

    triggerOrnamentSwing(ornId, impulse) {
      const entry = this.ornPhysics.get(ornId) || { angle: 0, vel: 0 };
      entry.vel = clamp(entry.vel + impulse, -6.8, 6.8);
      this.ornPhysics.set(ornId, entry);
    }

    triggerTreeShake(width, height, metrics, ornaments, time = 0) {
      const dir = Math.random() > 0.5 ? 1 : -1;
      this.treeShakeVel += dir * 1.25;
      for (const s of this.garlandStrands) s.applyImpulse(dir * 5.2, 0.8);
      for (const s of this.lightStrands) s.applyImpulse(dir * 4.8, 0.7);
      for (const o of ornaments) {
        this.triggerOrnamentSwing(o.id, (Math.random() - 0.5) * 6.2);
      }

      // Detach all physically settled snow crystals on branches!
      this.snowPhysics.detachAllSettled(
        metrics,
        time,
        (ny, t) => this.getTreeSwayAt(ny, t),
        (x, y, vx, vy, size, spriteIdx) => {
          this.burstParticles.push({
            x,
            y,
            vx,
            vy,
            life: 1.6,
            decay: 0.52,
            size,
            color: '#ffffff',
            kind: 'flake',
            spriteIdx,
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 4.5
          });
        }
      );

      // Plus extra tumbling crystalline snow from the boughs
      if (metrics) {
        for (let i = 0; i < 32; i++) {
          const ny = 0.12 + Math.random() * 0.82;
          const hw = XmasStudio.catalog.getTreeHalfWidth(ny, 'classic') * metrics.treeH;
          const x = metrics.cx + (Math.random() - 0.5) * hw * 2.1;
          const y = metrics.topY + ny * metrics.treeH;
          this.burstParticles.push({
            x,
            y,
            vx: (Math.random() - 0.5) * 95 + dir * 30,
            vy: 15 + Math.random() * 88,
            life: 1.4 + Math.random() * 0.8,
            decay: 0.55 + Math.random() * 0.35,
            size: 10 + Math.random() * 14,
            color: '#ffffff',
            kind: 'flake',
            spriteIdx: Math.floor(Math.random() * 6),
            rot: Math.random() * Math.PI * 2,
            rotSpeed: (Math.random() - 0.5) * 3.8
          });
        }
      }
    }

    spawnShootingStar(w, h, startX, startY) {
      const fromRight = startX !== undefined ? startX > w * 0.5 : Math.random() > 0.45;
      const sx = startX !== undefined ? startX : fromRight ? w * (0.55 + Math.random() * 0.4) : w * (0.08 + Math.random() * 0.35);
      const sy = startY !== undefined ? startY : h * (0.05 + Math.random() * 0.22);
      const angle = fromRight ? Math.PI * 0.78 + (Math.random() - 0.5) * 0.14 : Math.PI * 0.22 + (Math.random() - 0.5) * 0.14;
      const speed = 520 + Math.random() * 280;
      this.shootingStars.push({
        x: sx,
        y: sy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0,
        decay: 0.95 + Math.random() * 0.4,
        len: 100 + Math.random() * 80
      });
    }

    spawnSparkles(x, y, count = 18, palette = ['#fff6cc', '#ffd166', '#ffffff', '#9ee6ff']) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 32 + Math.random() * 125;
        this.burstParticles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 22,
          life: 1,
          decay: 0.9 + Math.random() * 0.85,
          size: 2.2 + Math.random() * 4.2,
          color: palette[Math.floor(Math.random() * palette.length)],
          kind: i % 4 === 0 ? 'flake' : 'star',
          spriteIdx: i % 6,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 4
        });
      }
    }

    spawnSnowburst(width, height) {
      for (let i = 0; i < 42; i++) {
        this.burstParticles.push({
          x: Math.random() * width,
          y: Math.random() * height * 0.45,
          vx: (Math.random() - 0.5) * 65,
          vy: 28 + Math.random() * 88,
          life: 1.4 + Math.random() * 0.7,
          decay: 0.45 + Math.random() * 0.35,
          size: 12 + Math.random() * 16,
          color: '#ffffff',
          kind: 'flake',
          spriteIdx: i % 6,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 2.6
        });
      }
    }

    computeMetrics(width, height, showGreeting) {
      const topReserve = showGreeting ? Math.min(Math.max(height * 0.175, 118), 210) : height * 0.08;
      const bottomReserve = showGreeting ? Math.min(Math.max(height * 0.165, 110), 195) : height * 0.145;
      const availH = Math.max(220, height - topReserve - bottomReserve);
      const treeH = Math.min(availH * 0.92, width * 0.92);
      const cx = width * 0.5 + this.parallaxX * 11;
      const topY = topReserve + (availH - treeH) * 0.48 + treeH * 0.02 + this.parallaxY * 5;
      const baseY = topY + treeH;
      const baseW = treeH * 0.76;
      return { cx, topY, baseY, treeH, baseW, width, height };
    }

    getTreeSwayAt(ny, time) {
      const flex = Math.pow(1 - clamp(ny, 0, 1), 1.32);
      const calmFactor = this.windField.strengthLevel === 0 ? 0.35 : 1.0;
      const breeze = (Math.sin(time * 1.05 - ny * 2.2) * 3.8 + Math.sin(time * 2.1 + ny) * 1.0) * calmFactor;
      const shake = this.treeShake * 38;
      return (breeze + shake + this.treeWindBend) * flex;
    }

    update(dt, state, width, height, time) {
      this.parallaxX = lerp(this.parallaxX, this.parallaxTargetX, Math.min(1, dt * 5.5));
      this.parallaxY = lerp(this.parallaxY, this.parallaxTargetY, Math.min(1, dt * 5.5));

      this.windField.update(dt);

      const m = this.computeMetrics(width, height, state.showGreeting);

      // Sample real wind at tree center to smoothly bend the entire tree!
      const treeWind = this.windField.sample(m.cx, m.topY + m.treeH * 0.45, time);
      const targetBend = clamp(treeWind.wx * 0.11, -24, 24);
      this.treeWindBend = lerp(this.treeWindBend, targetBend, Math.min(1, dt * 3.8));

      // Tree spring shake physics
      const accel = -42 * this.treeShake - 5.2 * this.treeShakeVel;
      this.treeShakeVel += accel * dt;
      this.treeShake += this.treeShakeVel * dt;
      if (Math.abs(this.treeShake) < 0.0004 && Math.abs(this.treeShakeVel) < 0.0004) {
        this.treeShake = 0;
        this.treeShakeVel = 0;
      }

      // Master light cascade wave
      if (this.lightWave !== this.lightWaveTarget) {
        const dir = this.lightWaveTarget > this.lightWave ? 1 : -1;
        this.lightWave = clamp(this.lightWave + dir * dt * 1.35, 0, 1);
      }

      // Update Verlet soft-body garland & light strands!
      for (let i = 0; i < 5; i++) {
        // Garlands
        const gNy0 = 0.16 + i * 0.155;
        const gNy1 = gNy0 + 0.095;
        const gSw0 = this.getTreeSwayAt(gNy0, time);
        const gSw1 = this.getTreeSwayAt(gNy1, time);
        const gHw0 = XmasStudio.catalog.getTreeHalfWidth(gNy0, state.treeStyle) * m.treeH * 0.89;
        const gHw1 = XmasStudio.catalog.getTreeHalfWidth(gNy1, state.treeStyle) * m.treeH * 0.92;
        const l2r = i % 2 === 0;
        this.garlandStrands[i].update(
          dt,
          m.cx + gSw0 + (l2r ? -gHw0 : gHw0),
          m.topY + gNy0 * m.treeH,
          m.cx + gSw1 + (l2r ? gHw1 : -gHw1),
          m.topY + gNy1 * m.treeH,
          this.windField,
          time
        );

        // String lights
        const lNy0 = 0.13 + i * 0.17;
        const lNy1 = lNy0 + 0.075;
        const lSw0 = this.getTreeSwayAt(lNy0, time);
        const lSw1 = this.getTreeSwayAt(lNy1, time);
        const lHw0 = XmasStudio.catalog.getTreeHalfWidth(lNy0, state.treeStyle) * m.treeH * 0.87;
        const lHw1 = XmasStudio.catalog.getTreeHalfWidth(lNy1, state.treeStyle) * m.treeH * 0.91;
        this.lightStrands[i].update(
          dt,
          m.cx + lSw0 - lHw0,
          m.topY + lNy0 * m.treeH,
          m.cx + lSw1 + lHw1,
          m.topY + lNy1 * m.treeH,
          this.windField,
          time
        );
      }

      // Per-ornament damped pendulum physics driven by local wind + spring restore
      for (const o of state.ornaments) {
        const swayX = this.getTreeSwayAt(o.ny, time);
        const ox = m.cx + swayX + o.nx * m.treeH;
        const oy = m.topY + o.ny * m.treeH;
        const wSample = this.windField.sample(ox, oy, time);
        if (Math.abs(wSample.wx) > 55 || this.ornPhysics.has(o.id)) {
          const p = this.ornPhysics.get(o.id) || { angle: 0, vel: 0 };
          const windTorque = clamp(-wSample.wx * 0.0085, -3.5, 3.5);
          const a = -24 * p.angle - 3.6 * p.vel + windTorque;
          p.vel += a * dt;
          p.angle = clamp(p.angle + p.vel * dt, -0.85, 0.85);
          if (Math.abs(p.angle) < 0.001 && Math.abs(p.vel) < 0.001 && Math.abs(windTorque) < 0.15) {
            this.ornPhysics.delete(o.id);
          } else {
            this.ornPhysics.set(o.id, p);
          }
        }
      }

      // Aerodynamic snow & surface deposition physics
      this.snowPhysics.update(
        dt,
        width,
        height,
        state.snowLevel,
        this.windField,
        m,
        state.treeStyle,
        time,
        (ny, t) => this.getTreeSwayAt(ny, t)
      );

      // Thermal plumes (chimney smoke, fireplace embers & stockings, wish lanterns)
      this.thermal.update(dt, width, height, state.background, this.windField, this.lastChimneys, time);

      // Automatic occasional shooting stars
      if (state.background === 'starry' || state.background === 'aurora' || state.background === 'pastel_dusk') {
        this.nextAutoShootingStar -= dt;
        if (this.nextAutoShootingStar <= 0 && width > 0) {
          this.spawnShootingStar(width, height);
          this.nextAutoShootingStar = 5.5 + Math.random() * 8;
        }
      }

      for (let i = this.shootingStars.length - 1; i >= 0; i--) {
        const s = this.shootingStars[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= s.decay * dt;
        if (s.life <= 0) this.shootingStars.splice(i, 1);
      }

      for (let i = this.burstParticles.length - 1; i >= 0; i--) {
        const p = this.burstParticles[i];
        const wSample = this.windField.sample(p.x, p.y, time);
        p.vx += (wSample.wx * 0.35 - p.vx * 0.4) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === 'flake' ? 42 : 85) * dt;
        if (p.rotSpeed) p.rot += p.rotSpeed * dt;
        p.life -= p.decay * dt;
        if (p.life <= 0) this.burstParticles.splice(i, 1);
      }
    }

    // ==================== CACHED CINEMATIC BACKGROUND LAYERS ====================

    ensureBgCache(bgId, w, h, m) {
      const bw = Math.max(1, Math.round(w));
      const bh = Math.max(1, Math.round(h));
      const hy = Math.round(m.baseY + m.treeH * 0.025);
      const key = `${bgId}_${bw}_${bh}_${hy}`;
      if (this.bgCacheKey === key && this.bgCacheCanvas) return;

      this.bgCacheKey = key;
      const c = document.createElement('canvas');
      c.width = bw + 40; // Extra horizontal bleed for smooth 2.5D parallax
      c.height = bh + 20;
      const ctx = c.getContext('2d');
      ctx.translate(20, 10);

      if (bgId === 'starry') {
        this.paintCachedStarryVillage(ctx, bw, bh, hy, m);
      } else if (bgId === 'aurora') {
        this.paintCachedAuroraFjord(ctx, bw, bh, hy, m);
      } else if (bgId === 'cabin') {
        this.paintCachedTimberLodge(ctx, bw, bh, hy, m);
      } else if (bgId === 'pastel_dusk') {
        this.paintCachedPastelCastle(ctx, bw, bh, hy, m);
      } else if (bgId === 'champagne') {
        this.paintCachedConservatory(ctx, bw, bh, hy, m);
      }

      this.bgCacheCanvas = c;
    }

    drawFractalMountainRidge(ctx, w, h, baseY, amp, freq, seed, fillCol, snowCrestCol, snowAlpha = 0.25) {
      const pts = [];
      const steps = Math.max(80, Math.round(w / 10));
      for (let i = 0; i <= steps; i++) {
        const x = -24 + (i / steps) * (w + 48);
        const n = fbm1D(x * freq, seed, 4);
        // Sculpt peaks with ridge shaping
        const ridge = 1 - Math.abs(n * 2 - 1);
        const y = baseY - (ridge * 0.72 + n * 0.28) * amp;
        pts.push([x, y]);
      }

      ctx.save();
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.moveTo(-24, h + 20);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(w + 24, h + 20);
      ctx.closePath();
      ctx.fill();

      // Moonlit snow crevices & bright snow-capped upper ridges
      if (snowCrestCol && snowAlpha > 0) {
        const sg = ctx.createLinearGradient(0, baseY - amp, 0, baseY - amp * 0.25);
        sg.addColorStop(0, snowCrestCol);
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.globalAlpha = snowAlpha;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1] + 22);
        for (const [x, y] of pts) ctx.lineTo(x, y);
        for (let i = pts.length - 1; i >= 0; i--) {
          const [x, y] = pts[i];
          const depth = 12 + seeded(i + seed) * 26;
          ctx.lineTo(x, y + depth);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawPineRidgeForest(ctx, w, horizonY, count, minH, maxH, color, snowCol, seed, cxClear, clearHalfW) {
      ctx.save();
      for (let i = 0; i <= count; i++) {
        const tx = -16 + (i / count) * (w + 32) + (seeded(i + seed) - 0.5) * 18;
        if (cxClear && Math.abs(tx - cxClear) < clearHalfW) continue;
        const th = minH + seeded(i + seed + 31) * (maxH - minH);
        const tw = th * 0.36;
        const ty = horizonY + 8 + (seeded(i + seed + 61) - 0.5) * 12;

        // 3-tier miniature evergreen silhouette
        ctx.fillStyle = color;
        for (let tier = 0; tier < 3; tier++) {
          const y0 = ty - th * (1 - tier * 0.25);
          const y1 = ty - th * (0.48 - tier * 0.24);
          const w1 = tw * (0.52 + tier * 0.28);
          ctx.beginPath();
          ctx.moveTo(tx, y0);
          ctx.lineTo(tx + w1, y1);
          ctx.lineTo(tx - w1, y1);
          ctx.closePath();
          ctx.fill();
        }
        // Subtle moonlit snow dust on right/upper tips
        if (snowCol) {
          ctx.fillStyle = snowCol;
          ctx.globalAlpha = 0.26;
          ctx.beginPath();
          ctx.moveTo(tx, ty - th);
          ctx.lineTo(tx + tw * 0.42, ty - th * 0.56);
          ctx.lineTo(tx - tw * 0.18, ty - th * 0.62);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    }

    paintCachedStarryVillage(ctx, w, h, horizonY, m) {
      // Far high alpine peaks
      this.drawFractalMountainRidge(ctx, w, h, horizonY - 24, 180, 0.0034, 17, '#091731', '#a7ccf0', 0.26);
      // Mid-distance glacier ridge
      this.drawFractalMountainRidge(ctx, w, h, horizonY - 6, 118, 0.0048, 83, '#102447', '#c5e2ff', 0.22);

      // Atmospheric valley mist between mountain planes
      const mist = ctx.createLinearGradient(0, horizonY - 95, 0, horizonY + 20);
      mist.addColorStop(0, 'rgba(145, 195, 245, 0)');
      mist.addColorStop(0.65, 'rgba(150, 200, 248, 0.16)');
      mist.addColorStop(1, 'rgba(150, 200, 248, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(-20, horizonY - 95, w + 40, 115);

      // Distant evergreen ridge
      this.drawPineRidgeForest(ctx, w, horizonY + 2, Math.max(26, Math.round(w / 24)), 22, 54, '#0c1d3b', '#cbe4ff', 141, m.cx, m.baseW * 0.34);

      // Distant valley twinkle town lights on far hills
      ctx.save();
      for (let i = 0; i < 24; i++) {
        const lx = seeded(i + 911) * w;
        if (Math.abs(lx - m.cx) < m.baseW * 0.38) continue;
        const ly = horizonY - 6 - seeded(i + 941) * 26;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 140, 0.7)' : 'rgba(255, 196, 112, 0.52)';
        ctx.beginPath();
        ctx.arc(lx, ly, 1.3 + seeded(i + 971) * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    paintCachedAuroraFjord(ctx, w, h, horizonY, m) {
      // Dramatic steep Arctic Fjord mountains
      this.drawFractalMountainRidge(ctx, w, h, horizonY - 40, 210, 0.0038, 211, '#061828', '#89d8e8', 0.28);
      this.drawFractalMountainRidge(ctx, w, h, horizonY - 22, 130, 0.0056, 307, '#0b263c', '#b7ecfa', 0.22);

      // Arctic spruce border left & right
      this.drawPineRidgeForest(ctx, w, horizonY - 14, Math.max(22, Math.round(w / 28)), 20, 48, '#061a29', '#b2ebff', 401, m.cx, m.baseW * 0.44);
    }

    paintCachedTimberLodge(ctx, w, h, horizonY, m) {
      // Deep warm timber lodge wall
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#160906');
      bg.addColorStop(0.5, '#35170e');
      bg.addColorStop(0.84, '#4b2314');
      bg.addColorStop(1, '#200d07');
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -10, w + 40, h + 20);

      // Detailed horizontal cedar wall logs with subtle grain shading
      const plankH = Math.max(38, h / 14);
      for (let y = 0; y < horizonY + 20; y += plankH) {
        const lg = ctx.createLinearGradient(0, y, 0, y + plankH);
        lg.addColorStop(0, 'rgba(255, 198, 132, 0.08)');
        lg.addColorStop(0.2, 'rgba(0, 0, 0, 0)');
        lg.addColorStop(0.85, 'rgba(0, 0, 0, 0.26)');
        lg.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
        ctx.fillStyle = lg;
        ctx.fillRect(-20, y, w + 40, plankH);
      }

      // Vertical architectural timber corner beams & wainscot rail
      ctx.fillStyle = '#26110a';
      ctx.fillRect(-20, 0, 26, horizonY + 20);
      ctx.fillRect(w - 6, 0, 26, horizonY + 20);
      ctx.fillStyle = '#4f2716';
      ctx.fillRect(-20, horizonY - 12, w + 40, 14);

      // Polished warm hardwood plank floor
      const floorY = horizonY + 2;
      const fg = ctx.createLinearGradient(0, floorY, 0, h + 10);
      fg.addColorStop(0, '#4d2616');
      fg.addColorStop(0.5, '#34170c');
      fg.addColorStop(1, '#1a0a05');
      ctx.fillStyle = fg;
      ctx.fillRect(-20, floorY, w + 40, h - floorY + 20);

      // Perspective floorboard seams
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = 1.2;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 70, floorY);
        ctx.lineTo(w * 0.5 + i * 145, h + 10);
        ctx.stroke();
      }
    }

    paintCachedPastelCastle(ctx, w, h, horizonY, m) {
      // Soft misty lavender-rose alpine ranges
      this.drawFractalMountainRidge(ctx, w, h, horizonY - 22, 165, 0.0036, 511, '#3d1e54', '#ffd9e8', 0.24);
      this.drawFractalMountainRidge(ctx, w, h, horizonY - 4, 96, 0.0052, 607, '#582b6e', '#ffeaf2', 0.18);

      // Warm twilight mist along the valley
      const mist = ctx.createLinearGradient(0, horizonY - 75, 0, horizonY + 18);
      mist.addColorStop(0, 'rgba(255, 198, 222, 0)');
      mist.addColorStop(0.6, 'rgba(255, 205, 224, 0.22)');
      mist.addColorStop(1, 'rgba(255, 205, 224, 0)');
      ctx.fillStyle = mist;
      ctx.fillRect(-20, horizonY - 75, w + 40, 95);

      // Detailed Storybook Snow Castle on left ridge!
      if (w > 440) {
        const cx = w * 0.17;
        const cy = horizonY - 6;
        const s = clamp(w / 1000, 0.72, 1.18);

        ctx.save();
        // Snow-dusted arched castle viaduct bridge
        ctx.fillStyle = '#3c1b52';
        ctx.fillRect(cx + 28 * s, cy - 16 * s, 72 * s, 20 * s);
        ctx.fillStyle = '#6c3c7d';
        for (let a = 0; a < 3; a++) {
          ctx.beginPath();
          ctx.arc(cx + (42 + a * 22) * s, cy + 4 * s, 7.5 * s, Math.PI, 0);
          ctx.fill();
        }

        // Main keep wall
        const kw = 64 * s;
        const kh = 46 * s;
        ctx.fillStyle = '#331547';
        ctx.fillRect(cx - kw * 0.5, cy - kh, kw, kh + 8);

        // Towers & snow-draped roofs
        const drawTurret = (dx, tw, th, roofH) => {
          ctx.fillStyle = '#2d1240';
          ctx.fillRect(cx + dx - tw / 2, cy - th, tw, th + 6);
          ctx.fillStyle = '#4e2469';
          ctx.beginPath();
          ctx.moveTo(cx + dx - tw * 0.72, cy - th);
          ctx.lineTo(cx + dx, cy - th - roofH);
          ctx.lineTo(cx + dx + tw * 0.72, cy - th);
          ctx.closePath();
          ctx.fill();
          // Snow rim on roof
          ctx.fillStyle = 'rgba(255, 236, 244, 0.55)';
          ctx.beginPath();
          ctx.moveTo(cx + dx, cy - th - roofH);
          ctx.lineTo(cx + dx + tw * 0.58, cy - th - roofH * 0.12);
          ctx.lineTo(cx + dx - tw * 0.1, cy - th - roofH * 0.25);
          ctx.closePath();
          ctx.fill();
          // Glowing warm spire window
          ctx.fillStyle = '#ffe5a3';
          ctx.beginPath();
          ctx.roundRect(cx + dx - 3 * s, cy - th + 10 * s, 6 * s, 10 * s, [3 * s, 3 * s, 0, 0]);
          ctx.fill();
        };

        drawTurret(-32 * s, 16 * s, 64 * s, 28 * s);
        drawTurret(0, 22 * s, 86 * s, 38 * s);
        drawTurret(30 * s, 15 * s, 58 * s, 25 * s);
        ctx.restore();
      }
    }

    paintCachedConservatory(ctx, w, h, horizonY, m) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#050508');
      grad.addColorStop(0.5, '#130e09');
      grad.addColorStop(1, '#22180d');
      ctx.fillStyle = grad;
      ctx.fillRect(-20, -10, w + 40, h + 20);

      // Grand Vaulted Glass Conservatory Arches with delicate gold ironwork
      ctx.save();
      const arches = 3;
      const archW = w / arches;
      for (let i = 0; i < arches; i++) {
        const ax = i * archW + archW * 0.5;
        const rad = archW * 0.42;
        const archTopY = h * 0.36;

        // Subtle deep-midnight glass pane behind arch
        const paneG = ctx.createLinearGradient(ax, archTopY - rad, ax, horizonY);
        paneG.addColorStop(0, 'rgba(18, 28, 48, 0.42)');
        paneG.addColorStop(1, 'rgba(28, 20, 12, 0.22)');
        ctx.fillStyle = paneG;
        ctx.beginPath();
        ctx.arc(ax, archTopY, rad, Math.PI, 0);
        ctx.lineTo(ax + rad, horizonY + 12);
        ctx.lineTo(ax - rad, horizonY + 12);
        ctx.closePath();
        ctx.fill();

        // Gilt-gold mullion arches
        ctx.strokeStyle = 'rgba(245, 202, 116, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(245, 202, 116, 0.11)';
        ctx.beginPath();
        ctx.arc(ax, archTopY, rad * 0.84, Math.PI, 0);
        ctx.moveTo(ax, archTopY - rad);
        ctx.lineTo(ax, horizonY + 12);
        ctx.moveTo(ax - rad, archTopY);
        ctx.lineTo(ax + rad, archTopY);
        ctx.stroke();
      }

      // Champagne-gold velvet side drapes
      const drapeW = Math.min(w * 0.1, 88);
      const drawDrape = (isRight) => {
        const x0 = isRight ? w + 10 : -10;
        const sign = isRight ? -1 : 1;
        const dg = ctx.createLinearGradient(x0, 0, x0 + sign * drapeW, 0);
        dg.addColorStop(0, '#3a2710');
        dg.addColorStop(0.55, '#6b4a1c');
        dg.addColorStop(1, 'rgba(30, 20, 8, 0)');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.moveTo(x0, -10);
        ctx.lineTo(x0 + sign * drapeW, -10);
        ctx.quadraticCurveTo(x0 + sign * drapeW * 0.62, h * 0.46, x0 + sign * drapeW * 0.9, horizonY + 20);
        ctx.lineTo(x0, horizonY + 20);
        ctx.closePath();
        ctx.fill();
      };
      drawDrape(false);
      drawDrape(true);

      // Polished mirror-obsidian ballroom floor
      const fg = ctx.createLinearGradient(0, horizonY + 2, 0, h + 10);
      fg.addColorStop(0, '#1e160d');
      fg.addColorStop(0.45, '#100c08');
      fg.addColorStop(1, '#060504');
      ctx.fillStyle = fg;
      ctx.fillRect(-20, horizonY + 2, w + 40, h - horizonY + 20);
      ctx.restore();
    }

    // ==================== MAIN RENDER PIPELINE ====================

    render(ctx, width, height, state, time, options = {}) {
      const { selectedOrnamentId = null, hoveredOrnamentId = null, isExport = false, isLiveCard = false } = options;
      const m = this.computeMetrics(width, height, state.showGreeting);

      this.ensureTreeTierCache(state.treeStyle, state.snowCoat, m.treeH, m.baseW);
      this.ensureBgCache(state.background, width, height, m);

      // Compute Verlet-positioned light bulbs so tree spill & glossy baubles reflect them!
      this.activeBulbs = this.computeLightBulbs(m, state, time);

      ctx.save();
      this.drawBackground(ctx, width, height, m, state.background, time, state);
      this.drawShootingStars(ctx);
      this.drawGeometricSnow(ctx, state.snowLevel, 'back');
      this.drawTreeAura(ctx, m, state);
      this.drawStand(ctx, m, state.stand);
      this.drawTreeBody(ctx, m, state, time);
      this.drawSettledSnow(ctx, m, time);
      this.drawGarland(ctx, m, state, time);
      this.drawLightsAmbientSpill(ctx);
      this.drawPlacedOrnaments(
        ctx,
        m,
        state,
        time,
        isExport ? null : selectedOrnamentId,
        isExport ? null : hoveredOrnamentId
      );
      this.drawLightsBulbs(ctx);
      if (state.showGifts) {
        this.drawGifts(ctx, m, state);
      }
      this.drawTopper(ctx, m, state.topper, time);
      if (state.fireflies) {
        this.drawFireflies(ctx, width, height, time);
      }
      this.drawGeometricSnow(ctx, state.snowLevel, 'front');
      if (!isExport) {
        this.drawBurstParticles(ctx);
      }
      if (state.showGreeting) {
        this.drawGreeting(ctx, width, height, state, isExport, isLiveCard);
      }
      ctx.restore();
      return m;
    }

    drawBackground(ctx, w, h, m, bgId, time, state) {
      const px = this.parallaxX;
      const py = this.parallaxY;
      const horizonY = m.baseY + m.treeH * 0.025;
      const grad = ctx.createLinearGradient(0, 0, 0, h);

      if (bgId === 'aurora') {
        grad.addColorStop(0, '#010711');
        grad.addColorStop(0.36, '#051a2e');
        grad.addColorStop(0.68, '#0c324a');
        grad.addColorStop(1, '#071826');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        this.drawStarfield(ctx, w, h, time, 0.94, px * 5, py * 2);
        this.drawVolumetricAurora(ctx, w, h, time, px * 9);
        if (this.bgCacheCanvas) ctx.drawImage(this.bgCacheCanvas, -20 + px * 8, -10);
        this.drawFrozenMirrorLake(ctx, w, h, m, time, state);
        this.drawSnowGround(ctx, w, h, m, '#d8f1fc', '#6b96b5', state, time);
      } else if (bgId === 'cabin') {
        if (this.bgCacheCanvas) ctx.drawImage(this.bgCacheCanvas, -20 + px * 5, -10);
        this.drawDynamicCabinElements(ctx, w, h, m, time, px, py, state);
      } else if (bgId === 'pastel_dusk') {
        grad.addColorStop(0, '#170d30');
        grad.addColorStop(0.34, '#4b255f');
        grad.addColorStop(0.66, '#a6577d');
        grad.addColorStop(0.86, '#e299af');
        grad.addColorStop(1, '#f4cad6');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        this.drawStarfield(ctx, w, h, time, 0.72, px * 4, py * 2);
        this.drawDreamClouds(ctx, w, h, time, 'rgba(255, 214, 230, 0.18)', px * 8);
        this.drawCrescentMoon(ctx, w * 0.8 + px * 5, h * 0.16 + py * 3, Math.min(w, h) * 0.044, '#fff6de');
        if (this.bgCacheCanvas) ctx.drawImage(this.bgCacheCanvas, -20 + px * 9, -10);
        this.drawCastleFlags(ctx, w, horizonY, time, px * 9);
        this.drawPhysicsWishLanterns(ctx, w, h, time);
        this.drawSnowGround(ctx, w, h, m, '#fff1f6', '#d6a4bc', state, time);
      } else if (bgId === 'champagne') {
        if (this.bgCacheCanvas) ctx.drawImage(this.bgCacheCanvas, -20 + px * 6, -10);
        this.drawDynamicConservatoryElements(ctx, w, h, m, time, px, state);
      } else {
        // 'starry' — 雪夜童话木屋小镇
        grad.addColorStop(0, '#030817');
        grad.addColorStop(0.32, '#0a193a');
        grad.addColorStop(0.66, '#15325d');
        grad.addColorStop(1, '#214570');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        this.drawMilkyWay(ctx, w, h, px * 4);
        this.drawStarfield(ctx, w, h, time, 0.98, px * 5, py * 2);
        this.drawDreamClouds(ctx, w, h, time, 'rgba(130, 175, 230, 0.1)', px * 8);
        this.drawCrescentMoon(ctx, w * 0.79 + px * 5, h * 0.16 + py * 3, Math.min(w, h) * 0.046, '#fff6d8');
        if (this.bgCacheCanvas) ctx.drawImage(this.bgCacheCanvas, -20 + px * 8, -10);
        this.drawDynamicAlpineVillage(ctx, w, h, m, time, px * 11);
        this.drawSnowGround(ctx, w, h, m, '#eaf4fe', '#89abd0', state, time);
      }
    }

    drawDynamicAlpineVillage(ctx, w, h, m, time, ox) {
      const horizonY = m.baseY + m.treeH * 0.028;
      const cabins = [
        { x: w * 0.11 + ox, y: horizonY + 4, s: clamp(w / 980, 0.72, 1.18) },
        { x: w * 0.22 + ox, y: horizonY + 9, s: clamp(w / 1160, 0.6, 0.94) },
        { x: w * 0.79 + ox, y: horizonY + 8, s: clamp(w / 1180, 0.58, 0.9) },
        { x: w * 0.89 + ox, y: horizonY + 4, s: clamp(w / 980, 0.72, 1.15) }
      ];

      this.lastChimneys = [];
      ctx.save();

      // Render thermal chimney smoke puffs behind/above roofs!
      for (const p of this.thermal.smokePuffs) {
        ctx.fillStyle = `rgba(218, 234, 252, ${p.life * 0.26})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      cabins.forEach((cb, idx) => {
        if (Math.abs(cb.x - m.cx) < m.baseW * 0.44) return;
        const cw = 52 * cb.s;
        const ch = 32 * cb.s;
        const chimX = cb.x + cw * 0.26;
        const chimY = cb.y - ch - 19 * cb.s;
        this.lastChimneys.push({ x: chimX, y: chimY, s: cb.s });

        // Stone chimney
        ctx.fillStyle = '#3b2b2c';
        ctx.fillRect(chimX - 4.5 * cb.s, chimY, 9 * cb.s, 20 * cb.s);

        // Warm chalet timber wall + gable triangle
        ctx.fillStyle = '#2d1c22';
        ctx.fillRect(cb.x - cw / 2, cb.y - ch, cw, ch);
        ctx.beginPath();
        ctx.moveTo(cb.x - cw / 2, cb.y - ch);
        ctx.lineTo(cb.x, cb.y - ch - 23 * cb.s);
        ctx.lineTo(cb.x + cw / 2, cb.y - ch);
        ctx.closePath();
        ctx.fill();

        // Thick overhanging snow roof + tiny icicles
        ctx.fillStyle = '#e4f2ff';
        ctx.beginPath();
        ctx.moveTo(cb.x - cw * 0.66, cb.y - ch + 3);
        ctx.lineTo(cb.x, cb.y - ch - 26 * cb.s);
        ctx.lineTo(cb.x + cw * 0.66, cb.y - ch + 3);
        ctx.lineTo(cb.x + cw * 0.56, cb.y - ch + 6);
        ctx.lineTo(cb.x, cb.y - ch - 18 * cb.s);
        ctx.lineTo(cb.x - cw * 0.56, cb.y - ch + 6);
        ctx.closePath();
        ctx.fill();

        // Warm amber glow spilling out of windows onto snow
        const flicker = 0.88 + 0.12 * Math.sin(time * 3.4 + idx * 2.1);
        const winGlow = ctx.createRadialGradient(cb.x, cb.y - ch * 0.45, 2, cb.x, cb.y - ch * 0.45, cw * 1.15);
        winGlow.addColorStop(0, `rgba(255, 204, 102, ${0.45 * flicker})`);
        winGlow.addColorStop(1, 'rgba(255, 184, 82, 0)');
        ctx.fillStyle = winGlow;
        ctx.beginPath();
        ctx.arc(cb.x, cb.y - ch * 0.45, cw * 1.15, 0, Math.PI * 2);
        ctx.fill();

        // Ground & attic glowing mullioned windows
        ctx.fillStyle = '#ffda7d';
        ctx.fillRect(cb.x - cw * 0.31, cb.y - ch * 0.66, cw * 0.22, ch * 0.36);
        ctx.fillRect(cb.x + cw * 0.09, cb.y - ch * 0.66, cw * 0.22, ch * 0.36);
        // Attic round window
        ctx.beginPath();
        ctx.arc(cb.x, cb.y - ch - 8 * cb.s, 3.6 * cb.s, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#3b2119';
        ctx.lineWidth = 1;
        ctx.strokeRect(cb.x - cw * 0.31, cb.y - ch * 0.66, cw * 0.22, ch * 0.36);
        ctx.strokeRect(cb.x + cw * 0.09, cb.y - ch * 0.66, cw * 0.22, ch * 0.36);
      });

      // Warm Victorian Streetlamps casting volumetric golden light cones!
      const lamps = [w * 0.17 + ox, w * 0.84 + ox];
      for (let i = 0; i < lamps.length; i++) {
        const lx = lamps[i];
        if (Math.abs(lx - m.cx) < m.baseW * 0.45) continue;
        const ly = horizonY + 12;
        const lh = 34;

        ctx.strokeStyle = '#1b263b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx, ly - lh);
        ctx.stroke();

        // Volumetric cone light beam
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const cone = ctx.createLinearGradient(lx, ly - lh, lx, ly + 8);
        cone.addColorStop(0, 'rgba(255, 224, 138, 0.36)');
        cone.addColorStop(1, 'rgba(255, 200, 100, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx - 4, ly - lh);
        ctx.lineTo(lx + 4, ly - lh);
        ctx.lineTo(lx + 24, ly + 8);
        ctx.lineTo(lx - 24, ly + 8);
        ctx.closePath();
        ctx.fill();

        const halo = ctx.createRadialGradient(lx, ly - lh, 1, lx, ly - lh, 18);
        halo.addColorStop(0, 'rgba(255, 245, 200, 0.95)');
        halo.addColorStop(1, 'rgba(255, 200, 100, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(lx, ly - lh, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    drawFrozenMirrorLake(ctx, w, h, m, time, state) {
      const lakeTop = m.baseY - m.treeH * 0.045;
      const lakeH = m.treeH * 0.14;
      ctx.save();

      // Deep glassy ice gradient
      const lg = ctx.createLinearGradient(0, lakeTop, 0, lakeTop + lakeH);
      lg.addColorStop(0, '#072236');
      lg.addColorStop(0.55, '#0e3c57');
      lg.addColorStop(1, '#1a5473');
      ctx.fillStyle = lg;
      ctx.fillRect(0, lakeTop, w, lakeH);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, lakeTop, w, lakeH);
      ctx.clip();

      // 1. Rippled aurora mirror reflections on frozen ice
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 20; i++) {
        const rx = ((i + 0.5) / 20) * w + Math.sin(time * 0.85 + i) * 18;
        const ry = lakeTop + 6 + seeded(i + 303) * (lakeH * 0.72);
        const rw = 38 + seeded(i + 404) * 84;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(56, 245, 188, 0.22)' : i % 3 === 1 ? 'rgba(110, 202, 255, 0.2)' : 'rgba(154, 128, 255, 0.16)';
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Real-time vertical reflection of the Christmas tree's glow on the ice lake!
      if (this.lightWave > 0.05) {
        const refG = ctx.createRadialGradient(m.cx, lakeTop + lakeH * 0.5, 8, m.cx, lakeTop + lakeH * 0.5, m.baseW * 0.7);
        const tint =
          state.lightColor === 'ice'
            ? `rgba(145, 224, 255, ${0.34 * this.lightWave})`
            : state.lightColor === 'pastel'
            ? `rgba(255, 190, 232, ${0.3 * this.lightWave})`
            : `rgba(255, 220, 145, ${0.32 * this.lightWave})`;
        refG.addColorStop(0, tint);
        refG.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = refG;
        ctx.fillRect(m.cx - m.baseW, lakeTop, m.baseW * 2, lakeH);
      }

      // Subtle crystalline ice sheen lines
      ctx.strokeStyle = 'rgba(210, 245, 255, 0.16)';
      ctx.lineWidth = 1;
      for (let k = 0; k < 5; k++) {
        const iy = lakeTop + 10 + k * (lakeH * 0.2);
        ctx.beginPath();
        ctx.moveTo(w * (0.05 + k * 0.04), iy);
        ctx.lineTo(w * (0.34 + k * 0.06), iy + 4);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    }

    drawDynamicCabinElements(ctx, w, h, m, time, px, py, state) {
      const horizonY = m.baseY + m.treeH * 0.025;

      // LEFT: Frosted Arched Night Window with frost filigree & wind-blown snow outside
      if (w > 460) {
        const winW = clamp(w * 0.2, 124, 198);
        const winH = winW * 1.28;
        const winX = clamp(w * 0.055, 20, 90) + px * 6;
        const winY = h * 0.18 + py * 4;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(winX, winY, winW, winH, [winW * 0.5, winW * 0.5, 8, 8]);
        ctx.save();
        ctx.clip();

        const wg = ctx.createLinearGradient(winX, winY, winX, winY + winH);
        wg.addColorStop(0, '#06122a');
        wg.addColorStop(1, '#1d4072');
        ctx.fillStyle = wg;
        ctx.fillRect(winX, winY, winW, winH);

        // Crescent moon outside
        this.drawCrescentMoon(ctx, winX + winW * 0.72, winY + winH * 0.24, winW * 0.085, '#fff6d8');

        // Wind-blown outdoor snowflakes visible through window glass
        const outWind = this.windField.sample(winX, winY, time);
        ctx.fillStyle = 'rgba(235, 248, 255, 0.85)';
        for (let i = 0; i < 24; i++) {
          const sx = winX + (((seeded(i + 15) * winW + time * (outWind.wx * 0.22 + 12)) % winW + winW) % winW);
          const sy = winY + ((seeded(i + 55) + time * (0.14 + (i % 4) * 0.03)) % 1) * winH;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.3 + (i % 3) * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Frosty crystalline rim inside glass
        const frost = ctx.createRadialGradient(winX + winW * 0.5, winY + winH * 0.5, winW * 0.28, winX + winW * 0.5, winY + winH * 0.5, winW * 0.76);
        frost.addColorStop(0, 'rgba(210, 240, 255, 0)');
        frost.addColorStop(1, 'rgba(218, 244, 255, 0.36)');
        ctx.fillStyle = frost;
        ctx.fillRect(winX, winY, winW, winH);
        ctx.restore();

        // Mullions & window sill
        ctx.strokeStyle = '#5a2e1a';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(winX + winW / 2, winY);
        ctx.lineTo(winX + winW / 2, winY + winH);
        ctx.moveTo(winX, winY + winH * 0.54);
        ctx.lineTo(winX + winW, winY + winH * 0.54);
        ctx.stroke();
        ctx.fillStyle = '#6c3b23';
        ctx.fillRect(winX - 9, winY + winH - 2, winW + 18, 11);

        // Subtle cool moonlight shaft slanting onto floor
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const moonShaft = ctx.createLinearGradient(winX, winY + winH, winX + winW * 0.8, h);
        moonShaft.addColorStop(0, 'rgba(130, 188, 255, 0.13)');
        moonShaft.addColorStop(1, 'rgba(130, 188, 255, 0)');
        ctx.fillStyle = moonShaft;
        ctx.beginPath();
        ctx.moveTo(winX, winY + winH + 8);
        ctx.lineTo(winX + winW, winY + winH + 8);
        ctx.lineTo(winX + winW * 1.5, h);
        ctx.lineTo(winX + winW * 0.2, h);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.restore();
      }

      // RIGHT: Detailed Stone Masonry Fireplace with Thermal Flames, Glowing Coals & Swaying Stockings!
      if (w > 520) {
        const fpW = clamp(w * 0.22, 138, 218);
        const fpH = fpW * 0.98;
        const fpX = w - fpW - clamp(w * 0.04, 16, 62) + px * 8;
        const fpY = horizonY + 18 - fpH;

        ctx.save();
        // Stone masonry surround with individual beveled bricks
        ctx.fillStyle = '#362019';
        ctx.beginPath();
        ctx.roundRect(fpX, fpY, fpW, fpH, [8, 8, 0, 0]);
        ctx.fill();

        const brickRows = 7;
        const brickH = fpH / brickRows;
        ctx.strokeStyle = 'rgba(16, 8, 5, 0.45)';
        ctx.lineWidth = 1.4;
        for (let r = 0; r < brickRows; r++) {
          const by = fpY + r * brickH;
          const cols = 4;
          const bw = fpW / cols;
          const offset = (r % 2) * (bw * 0.5);
          for (let c = -1; c <= cols; c++) {
            const bx = fpX + c * bw + offset;
            if (bx + bw < fpX || bx > fpX + fpW) continue;
            ctx.fillStyle = (r + c) % 3 === 0 ? 'rgba(120, 74, 52, 0.22)' : 'rgba(85, 50, 36, 0.16)';
            ctx.fillRect(Math.max(fpX, bx), by, Math.min(bw, fpX + fpW - bx) - 1, brickH - 1);
            ctx.strokeRect(Math.max(fpX, bx), by, Math.min(bw, fpX + fpW - bx), brickH);
          }
        }

        // Carved wooden mantle shelf
        ctx.fillStyle = '#5e301b';
        ctx.beginPath();
        ctx.roundRect(fpX - 11, fpY - 14, fpW + 22, 18, 4);
        ctx.fill();

        // 3 Hanging Knit Stockings on the mantle gently swaying from hearth thermal updrafts!
        const stColors = ['#c92a38', '#1e7e4f', '#d62839'];
        for (let s = 0; s < 3; s++) {
          const sx = fpX + fpW * (0.22 + s * 0.28);
          const sy = fpY + 4;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(this.thermal.stockingAngles[s]);
          ctx.fillStyle = stColors[s];
          ctx.beginPath();
          ctx.roundRect(-6, 0, 12, 22, 3);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(3, 21, 9, 5, -0.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff3df';
          ctx.fillRect(-7, 0, 14, 6);
          ctx.restore();
        }

        // Firebox arch
        const boxW = fpW * 0.68;
        const boxH = fpH * 0.64;
        const boxX = fpX + (fpW - boxW) * 0.5;
        const boxY = fpY + fpH - boxH;
        ctx.fillStyle = '#120705';
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, boxW, boxH, [boxW * 0.45, boxW * 0.45, 0, 0]);
        ctx.fill();

        // Pulsing bed of hot glowing coals & charred firewood logs
        const coalPulse = 0.78 + 0.22 * Math.sin(time * 5.2);
        const coalG = ctx.createRadialGradient(boxX + boxW * 0.5, boxY + boxH - 6, 4, boxX + boxW * 0.5, boxY + boxH - 6, boxW * 0.48);
        coalG.addColorStop(0, `rgba(255, 192, 72, ${0.95 * coalPulse})`);
        coalG.addColorStop(0.55, `rgba(235, 76, 18, ${0.8 * coalPulse})`);
        coalG.addColorStop(1, 'rgba(90, 18, 6, 0)');
        ctx.fillStyle = coalG;
        ctx.fillRect(boxX + 4, boxY + boxH - 22, boxW - 8, 22);

        ctx.fillStyle = '#33170c';
        ctx.beginPath();
        ctx.roundRect(boxX + boxW * 0.12, boxY + boxH - 14, boxW * 0.76, 10, 4);
        ctx.fill();

        // Thermal-buoyancy dancing flames reacting to ambient wind turbulence!
        const fireCx = boxX + boxW * 0.5;
        const fireBaseY = boxY + boxH - 10;
        const roomWind = this.windField.sample(fireCx, fireBaseY - 25, time);
        const flameLean = clamp(roomWind.wx * 0.14, -18, 18);
        const flicker = 0.88 + 0.12 * Math.sin(time * 8.5) + 0.06 * Math.cos(time * 17.3);

        // Pulsing warm volumetric firelight across the entire lodge room
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const hearthGlow = ctx.createRadialGradient(fireCx, fireBaseY - 22, 8, fireCx, fireBaseY - 20, w * 0.56);
        hearthGlow.addColorStop(0, `rgba(255, 162, 62, ${0.44 * flicker})`);
        hearthGlow.addColorStop(0.45, `rgba(230, 92, 34, ${0.16 * flicker})`);
        hearthGlow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = hearthGlow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();

        const drawFlameTongue = (dx, fh, fw, cTop, cBot, phase) => {
          const sway = Math.sin(time * 9.6 + phase) * fw * 0.3 + flameLean;
          const tipH = fh * (0.86 + 0.18 * Math.sin(time * 12.8 + phase * 1.7));
          const fg = ctx.createLinearGradient(fireCx + dx, fireBaseY, fireCx + dx + sway, fireBaseY - tipH);
          fg.addColorStop(0, cBot);
          fg.addColorStop(1, cTop);
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.moveTo(fireCx + dx - fw, fireBaseY);
          ctx.quadraticCurveTo(fireCx + dx - fw * 0.9, fireBaseY - tipH * 0.55, fireCx + dx + sway, fireBaseY - tipH);
          ctx.quadraticCurveTo(fireCx + dx + fw * 0.9, fireBaseY - tipH * 0.55, fireCx + dx + fw, fireBaseY);
          ctx.closePath();
          ctx.fill();
        };

        drawFlameTongue(-boxW * 0.16, boxH * 0.56, boxW * 0.18, 'rgba(255, 102, 24, 0.85)', '#ff3b14', 0.4);
        drawFlameTongue(boxW * 0.16, boxH * 0.53, boxW * 0.18, 'rgba(255, 120, 28, 0.85)', '#ff4514', 2.1);
        drawFlameTongue(0, boxH * 0.74, boxW * 0.24, '#ffd966', '#ff6e1a', 1.1);
        drawFlameTongue(0, boxH * 0.46, boxW * 0.14, '#fff8d4', '#ffbe3d', 3.4);

        // Rising buoyant thermal sparks!
        for (const em of this.thermal.embers) {
          const ex = boxX + em.rx * boxW;
          const ey = boxY + em.ry * boxH;
          ctx.fillStyle = `rgba(255, 224, 128, ${em.temp * 0.95})`;
          ctx.beginPath();
          ctx.arc(ex, ey, em.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      this.drawBokeh(ctx, w, h, time, ['#ffd37a', '#ff9d5c', '#fff0c2']);

      // Warm tree light pool on hardwood floor
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const treePool = ctx.createRadialGradient(m.cx, horizonY + 26, 8, m.cx, horizonY + 26, m.baseW * 0.88);
      treePool.addColorStop(0, `rgba(255, 206, 125, ${0.28 * this.lightWave})`);
      treePool.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = treePool;
      ctx.beginPath();
      ctx.ellipse(m.cx, horizonY + 26, m.baseW * 0.88, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawCastleFlags(ctx, w, horizonY, time, ox) {
      if (w <= 440) return;
      const cx = w * 0.17 + ox;
      const cy = horizonY - 6;
      const s = clamp(w / 1000, 0.72, 1.18);
      const wind = this.windField.sample(cx, cy - 110 * s, time);
      const flutter = Math.sin(time * 7.5) * 3.5;
      const dir = wind.wx >= -15 ? 1 : -1;
      const flagLen = (13 + clamp(Math.abs(wind.wx) * 0.05, 0, 8)) * s * dir;

      ctx.save();
      const tops = [
        [cx - 32 * s, cy - 92 * s],
        [cx, cy - 124 * s],
        [cx + 30 * s, cy - 83 * s]
      ];
      for (const [fx, fy] of tops) {
        ctx.strokeStyle = '#ffd9e8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(fx, fy + 2);
        ctx.lineTo(fx, fy - 12 * s);
        ctx.stroke();

        ctx.fillStyle = '#ff8cb8';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 12 * s);
        ctx.quadraticCurveTo(fx + flagLen * 0.5, fy - 11 * s + flutter, fx + flagLen, fy - 9 * s - flutter * 0.6);
        ctx.lineTo(fx, fy - 6 * s);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawPhysicsWishLanterns(ctx, w, h, time) {
      ctx.save();
      for (const l of this.thermal.lanterns) {
        const lx = l.x * w;
        const ly = l.y * h;
        const rw = 7 * l.scale;
        const rh = 10 * l.scale;

        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(l.tilt);

        const g = ctx.createRadialGradient(0, 0, 1, 0, 0, rw * 4.2);
        g.addColorStop(0, 'rgba(255, 224, 150, 0.58)');
        g.addColorStop(1, 'rgba(255, 190, 120, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rw * 4.2, 0, Math.PI * 2);
        ctx.fill();

        const lg = ctx.createLinearGradient(0, -rh * 0.5, 0, rh * 0.5);
        lg.addColorStop(0, '#ffbf69');
        lg.addColorStop(1, '#fff3c4');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.roundRect(-rw * 0.5, -rh * 0.5, rw, rh, 2.5);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    drawDynamicConservatoryElements(ctx, w, h, m, time, px, state) {
      const horizonY = m.baseY + m.treeH * 0.025;
      this.drawBokeh(ctx, w, h, time, ['#f7d279', '#ffeab3', '#c89232']);
      this.drawStarfield(ctx, w, h, time, 0.42, px * 4, 0);

      // Delicate Crystal Chandeliers gently swaying overhead
      if (w > 640) {
        const chWind = this.windField.sample(w * 0.5, 60, time);
        const sway = Math.sin(time * 1.4) * 0.03 + clamp(chWind.wx * 0.0006, -0.09, 0.09);
        const xs = [w * 0.18 + px * 6, w * 0.82 + px * 6];
        ctx.save();
        for (const cx of xs) {
          ctx.save();
          ctx.translate(cx, 0);
          ctx.rotate(sway);
          ctx.strokeStyle = 'rgba(245, 202, 116, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, 44);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(255, 224, 150, 0.55)';
          ctx.beginPath();
          ctx.arc(0, 56, 22, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();

          // Tiny chandelier crystal bulbs
          for (let k = -2; k <= 2; k++) {
            const bx = k * 10;
            const by = 52 + Math.abs(k) * 3;
            const cg = ctx.createRadialGradient(bx, by, 0.5, bx, by, 10);
            cg.addColorStop(0, 'rgba(255, 246, 212, 0.9)');
            cg.addColorStop(1, 'rgba(255, 210, 120, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(bx, by, 10, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // Real-time Mirror Reflection of the Christmas tree on the obsidian marble floor!
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, horizonY + 2, w, h - horizonY);
      ctx.clip();

      ctx.globalCompositeOperation = 'screen';
      const glow = ctx.createRadialGradient(m.cx, horizonY + 22, 8, m.cx, horizonY + 22, m.baseW * 0.92);
      glow.addColorStop(0, `rgba(255, 216, 128, ${0.34 * this.lightWave})`);
      glow.addColorStop(1, 'rgba(247, 206, 118, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(m.cx, horizonY + 22, m.baseW * 0.92, 38, 0, 0, Math.PI * 2);
      ctx.fill();

      // Mirrored softly faded tree light glints on the glossy floor
      for (const b of this.activeBulbs) {
        if (b.y < m.topY + m.treeH * 0.45) continue;
        const mirrorY = horizonY + (horizonY - b.y) * 0.34 + 14;
        ctx.globalAlpha = b.brightness * 0.24;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.ellipse(b.x, mirrorY, b.r * 2.2, b.r * 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawMilkyWay(ctx, w, h, ox) {
      ctx.save();
      ctx.translate(w * 0.45 + ox, h * 0.25);
      ctx.rotate(-0.38);
      const mg = ctx.createRadialGradient(0, 0, 10, 0, 0, w * 0.56);
      mg.addColorStop(0, 'rgba(155, 200, 255, 0.16)');
      mg.addColorStop(0.45, 'rgba(120, 155, 235, 0.07)');
      mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mg;
      ctx.scale(1.65, 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawStarfield(ctx, w, h, time, intensity, ox = 0, oy = 0) {
      ctx.save();
      for (const s of this.stars) {
        const twinkle = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(time * s.speed + s.phase), 1.6);
        const sx = s.x * w + ox;
        const sy = s.y * h + oy;
        ctx.globalAlpha = twinkle * intensity;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.r > 2.0 && twinkle > 0.75) {
          ctx.strokeStyle = s.tint;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(sx - s.r * 3.2, sy);
          ctx.lineTo(sx + s.r * 3.2, sy);
          ctx.moveTo(sx, sy - s.r * 3.2);
          ctx.lineTo(sx, sy + s.r * 3.2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawDreamClouds(ctx, w, h, time, color, ox) {
      ctx.save();
      ctx.fillStyle = color;
      for (let i = 0; i < 4; i++) {
        const cx = ((seeded(i + 71) * 1.3 + time * (0.005 + i * 0.002)) % 1.35 - 0.18) * w + ox;
        const cy = h * (0.14 + i * 0.075);
        const cw = 95 + i * 38;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw, 22, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + cw * 0.42, cy - 8, cw * 0.6, 18, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - cw * 0.4, cy + 4, cw * 0.55, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawCrescentMoon(ctx, x, y, r, color) {
      ctx.save();
      const halo = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 4.8);
      halo.addColorStop(0, 'rgba(255, 246, 208, 0.36)');
      halo.addColorStop(0.38, 'rgba(220, 236, 255, 0.11)');
      halo.addColorStop(1, 'rgba(255, 245, 206, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 4.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0.24 * Math.PI, 1.76 * Math.PI, false);
      ctx.quadraticCurveTo(x - r * 0.14, y, x + Math.cos(0.24 * Math.PI) * r, y + Math.sin(0.24 * Math.PI) * r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawVolumetricAurora(ctx, w, h, time, ox) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const ribbons = [
        { yBase: h * 0.27, amp: 34, freq: 0.0046, speed: 0.42, cBot: 'rgba(46, 245, 178, 0.34)', cMid: 'rgba(64, 208, 255, 0.18)', rayH: h * 0.35 },
        { yBase: h * 0.2, amp: 28, freq: 0.0058, speed: -0.34, cBot: 'rgba(130, 110, 255, 0.28)', cMid: 'rgba(56, 224, 198, 0.15)', rayH: h * 0.3 }
      ];
      for (const r of ribbons) {
        const step = 12;
        for (let x = -20; x <= w + 20; x += step) {
          const wave =
            Math.sin((x + ox) * r.freq + time * r.speed) * r.amp +
            Math.cos((x + ox) * r.freq * 1.9 - time * r.speed * 0.8) * (r.amp * 0.4);
          const y0 = r.yBase + wave;
          const shimmer = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(x * 0.032 + time * 1.8), 2);
          const curH = r.rayH * (0.65 + shimmer * 0.5);
          const g = ctx.createLinearGradient(x, y0 + 12, x, y0 - curH);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.14, r.cBot);
          g.addColorStop(0.55, r.cMid);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.55 + shimmer * 0.45;
          ctx.fillStyle = g;
          ctx.fillRect(x, y0 - curH, step + 2, curH + 12);
        }
      }
      ctx.restore();
    }

    drawBokeh(ctx, w, h, time, colors) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < this.bokeh.length; i++) {
        const b = this.bokeh[i];
        const bx = b.x * w + Math.sin(time * b.speed + b.phase) * 20;
        const by = b.y * h + Math.cos(time * b.speed * 0.8 + b.phase) * 14;
        const pulse = 0.72 + 0.28 * Math.sin(time * 1.1 + b.phase);
        const col = colors[i % colors.length];
        const rg = ctx.createRadialGradient(bx, by, 1, bx, by, b.r);
        rg.addColorStop(0, col);
        rg.addColorStop(0.6, col);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = b.alpha * pulse;
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(bx, by, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawSnowGround(ctx, w, h, m, topCol, botCol, state, time) {
      const horizonY = m.baseY + m.treeH * 0.03;
      ctx.save();
      const sg = ctx.createLinearGradient(0, horizonY - 22, 0, h);
      sg.addColorStop(0, topCol);
      sg.addColorStop(1, botCol);
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, horizonY + 8);
      ctx.quadraticCurveTo(w * 0.24, horizonY - 20, w * 0.5, horizonY + 5);
      ctx.quadraticCurveTo(w * 0.78, horizonY - 16, w, horizonY + 10);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      const sh = ctx.createRadialGradient(m.cx, m.baseY + m.treeH * 0.085, 6, m.cx, m.baseY + m.treeH * 0.085, m.baseW * 0.62);
      sh.addColorStop(0, 'rgba(12, 30, 58, 0.36)');
      sh.addColorStop(1, 'rgba(12, 30, 58, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(m.cx, m.baseY + m.treeH * 0.085, m.baseW * 0.65, m.treeH * 0.056, 0, 0, Math.PI * 2);
      ctx.fill();

      if (this.lightWave > 0.05 && state.lightColor !== 'off') {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const poolCol =
          state.lightColor === 'ice'
            ? `rgba(130, 215, 255, ${0.28 * this.lightWave})`
            : state.lightColor === 'pastel'
            ? `rgba(255, 192, 232, ${0.26 * this.lightWave})`
            : `rgba(255, 212, 128, ${0.3 * this.lightWave})`;
        const lp = ctx.createRadialGradient(m.cx, m.baseY + m.treeH * 0.07, 10, m.cx, m.baseY + m.treeH * 0.07, m.baseW * 0.85);
        lp.addColorStop(0, poolCol);
        lp.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lp;
        ctx.beginPath();
        ctx.ellipse(m.cx, m.baseY + m.treeH * 0.07, m.baseW * 0.88, m.treeH * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 28; i++) {
        const sx = seeded(i + 801) * w;
        const sy = horizonY + 12 + seeded(i + 851) * (h - horizonY - 18);
        const glint = Math.pow(0.5 + 0.5 * Math.sin(time * 3.4 + i * 2.1), 5);
        if (glint > 0.45) {
          ctx.globalAlpha = glint * 0.85;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    drawShootingStars(ctx) {
      if (!this.shootingStars.length) return;
      ctx.save();
      for (const s of this.shootingStars) {
        const spd = Math.hypot(s.vx, s.vy) || 1;
        const tx = s.x - (s.vx / spd) * s.len;
        const ty = s.y - (s.vy / spd) * s.len;
        const g = ctx.createLinearGradient(s.x, s.y, tx, ty);
        g.addColorStop(0, `rgba(255, 252, 232, ${s.life})`);
        g.addColorStop(0.3, `rgba(185, 232, 255, ${s.life * 0.65})`);
        g.addColorStop(1, 'rgba(185, 232, 255, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 255, 245, ${s.life})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // ==================== FEATHERY TREE TIERS, VERLET GARLANDS & LIGHTS ====================

    ensureTreeTierCache(treeStyle, snowCoat, treeH, baseW) {
      const bucketH = Math.round(treeH / 20) * 20;
      const key = `${treeStyle}_${snowCoat}_${bucketH}`;
      if (this.treeCacheKey === key && this.treeTierSprites.length > 0) return;

      this.treeCacheKey = key;
      this.treeTierSprites = [];
      if (treeStyle === 'goldwire') return;

      const styleObj =
        XmasStudio.catalog.TREE_STYLES.find((t) => t.id === treeStyle) ||
        XmasStudio.catalog.TREE_STYLES[0];
      const pal = styleObj.palette;
      const isNordic = treeStyle === 'nordic';
      const tiers = 7;
      const widthScale = isNordic ? 0.88 : 1.0;

      for (let i = 0; i < tiers; i++) {
        const tTop = i === 0 ? 0.0 : (i / tiers) * 0.82;
        const tBot = ((i + 1) / tiers) * 0.93 + 0.07;
        const tierH = (tBot - tTop) * bucketH;
        const halfWTop = i === 0 ? 0 : baseW * 0.5 * widthScale * Math.pow(tTop, 0.9) * 0.48;
        const halfWBot = baseW * 0.5 * widthScale * (0.15 + Math.pow(tBot, 0.92) * 0.85);

        const padX = 28;
        const padTop = 18;
        const padBot = 32;
        const cw = Math.ceil(halfWBot * 2 + padX * 2);
        const ch = Math.ceil(tierH + padTop + padBot);
        const cx = cw * 0.5;

        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d');

        ctx.save();
        const baseG = ctx.createLinearGradient(cx, padTop, cx, padTop + tierH);
        baseG.addColorStop(0, pal.deep);
        baseG.addColorStop(0.55, pal.mid);
        baseG.addColorStop(1, pal.core);
        ctx.fillStyle = baseG;
        ctx.beginPath();
        ctx.moveTo(cx - halfWTop, padTop);
        ctx.lineTo(cx + halfWTop, padTop);
        ctx.quadraticCurveTo(cx + halfWBot * 0.72, padTop + tierH * 0.52, cx + halfWBot * 0.94, padTop + tierH);
        ctx.quadraticCurveTo(cx, padTop + tierH + 14, cx - halfWBot * 0.94, padTop + tierH);
        ctx.quadraticCurveTo(cx - halfWBot * 0.72, padTop + tierH * 0.52, cx - halfWTop, padTop);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const subRows = i === 0 ? 4 : 3;
        for (let r = 0; r < subRows; r++) {
          const rowFrac = i === 0 ? 0.06 + (r / (subRows - 1)) * 0.88 : (r + 0.55) / subRows;
          const rowY = padTop + tierH * (i === 0 ? rowFrac : 0.14 + rowFrac * 0.82);
          const rowHalfW = lerp(Math.max(i === 0 ? 4 : 10, halfWTop * 1.1), halfWBot, rowFrac);
          const boughCount = Math.max(i === 0 && r === 0 ? 3 : 5, Math.round(rowHalfW / 11.5) + 3);
          for (let b = 0; b < boughCount; b++) {
            const u = boughCount === 1 ? 0 : -1 + (2 * b) / (boughCount - 1);
            const seed = i * 97 + r * 31 + b * 13;
            const bx = cx + u * rowHalfW * 0.96 + (seeded(seed) - 0.5) * 8;
            const by = rowY + Math.cos(u * Math.PI * 0.5) * (6 + i * 1.2) + (seeded(seed + 1) - 0.5) * 6;
            const boughLen = (14 + tierH * 0.24) * (i === 0 && r === 0 ? 0.65 : 0.82 + seeded(seed + 2) * 0.36);
            const droopAngle =
              i === 0 && r === 0
                ? -Math.PI * 0.5 + u * 0.9
                : Math.PI * 0.5 + u * 0.58 + (seeded(seed + 3) - 0.5) * 0.16;
            const lightFactor = clamp(0.55 - u * 0.24 + (r === subRows - 1 ? 0.18 : -0.1), 0, 1);
            this.drawPineFrond(ctx, bx, by, boughLen, droopAngle, pal, lightFactor, seed);
          }
        }

        // Organic staggered snow clusters resting unevenly on boughs (no straight flat horizontal stripes!)
        if (snowCoat > 0) {
          const snowBoughs = Math.max(5, Math.round(halfWBot / 17) + 2);
          for (let b = 0; b < snowBoughs; b++) {
            const seed = i * 211 + b * 17;
            // Skip occasional spots naturally for organic irregularity
            if (snowCoat === 1 && seeded(seed + 9) < 0.24) continue;
            const u = snowBoughs === 1 ? 0 : -1 + (2 * b) / (snowBoughs - 1);
            const sx = cx + u * halfWBot * (0.86 + (seeded(seed + 4) - 0.5) * 0.16);
            const sy =
              padTop +
              tierH * (0.76 + seeded(seed + 5) * 0.2) +
              Math.cos(u * Math.PI * 0.5) * (8 + i * 1.1);
            const sw = (10 + halfWBot * 0.095) * (snowCoat === 2 ? 1.22 : 0.72) * (0.75 + seeded(seed + 6) * 0.45);
            const sh = (snowCoat === 2 ? 8.5 : 4.2) * (0.75 + seeded(seed) * 0.45);
            ctx.save();
            ctx.fillStyle = 'rgba(145, 185, 222, 0.45)';
            ctx.beginPath();
            ctx.ellipse(sx, sy + sh * 0.28, sw * 0.72, sh * 0.62, u * 0.25, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = pal.snowTint;
            ctx.globalAlpha = snowCoat === 2 ? 0.9 : 0.66;
            ctx.beginPath();
            ctx.ellipse(sx - sw * 0.22, sy, sw * 0.44, sh * 0.58, u * 0.2, 0, Math.PI * 2);
            ctx.ellipse(sx + sw * 0.18, sy + 1, sw * 0.46, sh * 0.54, u * 0.2, 0, Math.PI * 2);
            ctx.ellipse(sx, sy - sh * 0.22, sw * 0.4, sh * 0.52, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        this.treeTierSprites.push({
          canvas: c,
          tTop,
          tBot,
          padTop,
          nyMid: (tTop + tBot) * 0.5,
          scaleRatio: 1 / bucketH
        });
      }
    }

    drawPineFrond(ctx, x, y, len, angle, pal, lightFactor, seed) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(len * 0.82, 0);
      ctx.stroke();

      const pairs = 7;
      for (let p = 0; p < pairs; p++) {
        const t = p / (pairs - 1);
        const px = len * (0.1 + t * 0.85);
        const nLen = len * (0.48 - t * 0.26) * (0.85 + seeded(seed + p * 3) * 0.3);
        ctx.strokeStyle = t < 0.45 ? pal.deep : pal.mid;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px + nLen * 0.62, -nLen * 0.72);
        ctx.moveTo(px, 0);
        ctx.lineTo(px + nLen * 0.62, nLen * 0.72);
        ctx.stroke();

        ctx.strokeStyle = lightFactor > 0.52 && t > 0.45 ? pal.tip : pal.light;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(px + 1, 0);
        ctx.lineTo(px + nLen * 0.72, -nLen * 0.52);
        ctx.moveTo(px + 1, 0);
        ctx.lineTo(px + nLen * 0.72, nLen * 0.52);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawTreeAura(ctx, m, state) {
      ctx.save();
      const intensity = 0.45 + 0.55 * this.lightWave;
      const aura = ctx.createRadialGradient(
        m.cx,
        m.topY + m.treeH * 0.48,
        m.treeH * 0.06,
        m.cx,
        m.topY + m.treeH * 0.5,
        m.treeH * 0.72
      );
      if (state.treeStyle === 'blush') {
        aura.addColorStop(0, `rgba(255, 182, 212, ${0.26 * intensity})`);
      } else if (state.treeStyle === 'frosted') {
        aura.addColorStop(0, `rgba(145, 224, 255, ${0.26 * intensity})`);
      } else if (state.treeStyle === 'goldwire') {
        aura.addColorStop(0, `rgba(255, 212, 112, ${0.32 * intensity})`);
      } else {
        aura.addColorStop(0, `rgba(255, 218, 130, ${0.22 * intensity})`);
      }
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.fillRect(m.cx - m.treeH * 0.8, m.topY - m.treeH * 0.16, m.treeH * 1.6, m.treeH * 1.35);
      ctx.restore();
    }

    drawStand(ctx, m, standType) {
      const trunkW = m.treeH * 0.095;
      const trunkH = m.treeH * 0.115;
      const topY = m.baseY - m.treeH * 0.035;

      ctx.save();
      if (standType === 'pot') {
        const potTopW = trunkW * 1.68;
        const potBotW = trunkW * 1.28;
        const potH = trunkH * 1.05;
        const g = ctx.createLinearGradient(m.cx - potTopW / 2, topY, m.cx + potTopW / 2, topY);
        g.addColorStop(0, '#5e0e18');
        g.addColorStop(0.35, '#c92a38');
        g.addColorStop(0.75, '#991824');
        g.addColorStop(1, '#4c0a12');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(m.cx - potTopW / 2, topY + 6);
        ctx.lineTo(m.cx + potTopW / 2, topY + 6);
        ctx.lineTo(m.cx + potBotW / 2, topY + potH);
        ctx.quadraticCurveTo(m.cx, topY + potH + 10, m.cx - potBotW / 2, topY + potH);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5ca74';
        ctx.lineWidth = Math.max(2.5, m.treeH * 0.008);
        ctx.beginPath();
        ctx.moveTo(m.cx - potTopW * 0.49, topY + 13);
        ctx.quadraticCurveTo(m.cx, topY + 19, m.cx + potTopW * 0.49, topY + 13);
        ctx.stroke();
      } else if (standType === 'gold') {
        const stemW = trunkW * 0.5;
        const g = ctx.createLinearGradient(m.cx - stemW, topY, m.cx + stemW, topY);
        g.addColorStop(0, '#8f611a');
        g.addColorStop(0.45, '#ffeca8');
        g.addColorStop(1, '#7d5212');
        ctx.fillStyle = g;
        ctx.fillRect(m.cx - stemW / 2, topY, stemW, trunkH * 0.85);
        ctx.beginPath();
        ctx.ellipse(m.cx, topY + trunkH * 0.88, trunkW * 1.48, trunkH * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff5cc';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        const g = ctx.createLinearGradient(m.cx - trunkW / 2, topY, m.cx + trunkW / 2, topY);
        g.addColorStop(0, '#301b0e');
        g.addColorStop(0.42, '#6f4529');
        g.addColorStop(0.78, '#4a2b18');
        g.addColorStop(1, '#241209');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(m.cx - trunkW / 2, topY, trunkW, trunkH, 5);
        ctx.fill();
      }
      ctx.restore();
    }

    drawTreeBody(ctx, m, state, time) {
      if (state.treeStyle === 'goldwire') {
        this.drawGoldWireTree(ctx, m, time);
        return;
      }
      ctx.save();
      for (let i = this.treeTierSprites.length - 1; i >= 0; i--) {
        const sp = this.treeTierSprites[i];
        const swayX = this.getTreeSwayAt(sp.nyMid, time);
        const rot = swayX * 0.0018;
        const scale = m.treeH * sp.scaleRatio;
        const drawW = sp.canvas.width * scale;
        const drawH = sp.canvas.height * scale;
        const yTop = m.topY + sp.tTop * m.treeH;

        ctx.save();
        ctx.translate(m.cx + swayX, yTop);
        ctx.rotate(rot);
        ctx.drawImage(sp.canvas, -drawW * 0.5, -sp.padTop * scale, drawW, drawH);
        ctx.restore();
      }
      ctx.restore();
    }

    drawSettledSnow(ctx, m, time) {
      if (!this.snowPhysics.settled.length) return;
      ctx.save();
      for (const s of this.snowPhysics.settled) {
        const swayX = this.getTreeSwayAt(s.ny, time);
        const sx = m.cx + swayX + s.nx * m.treeH;
        const sy = m.topY + s.ny * m.treeH;
        const fade = clamp(s.life * 2.2, 0, 1);
        const glint = 0.65 + 0.35 * Math.sin(time * 4.5 + s.twinklePhase);
        const sp = this.flakeSprites[s.spriteIdx];
        ctx.save();
        ctx.globalAlpha = fade * glint * 0.88;
        ctx.translate(sx, sy);
        ctx.rotate(s.angle);
        ctx.drawImage(sp, -s.size * 0.5, -s.size * 0.5, s.size, s.size);
        ctx.restore();
      }
      ctx.restore();
    }

    drawGoldWireTree(ctx, m, time) {
      ctx.save();
      const baseHalf = m.baseW * 0.45;
      const topSway = this.getTreeSwayAt(0, time);
      const coneG = ctx.createLinearGradient(m.cx, m.topY, m.cx, m.baseY);
      coneG.addColorStop(0, 'rgba(255, 224, 130, 0.24)');
      coneG.addColorStop(0.5, 'rgba(30, 62, 52, 0.42)');
      coneG.addColorStop(1, 'rgba(18, 28, 26, 0.65)');
      ctx.fillStyle = coneG;
      ctx.beginPath();
      ctx.moveTo(m.cx + topSway, m.topY);
      ctx.lineTo(m.cx + baseHalf, m.baseY);
      ctx.quadraticCurveTo(m.cx, m.baseY + 22, m.cx - baseHalf, m.baseY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 218, 128, 0.35)';
      ctx.lineWidth = 1.4;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(m.cx + topSway, m.topY);
        ctx.lineTo(m.cx + (k / 2.2) * baseHalf, m.baseY + (1 - Math.abs(k) * 0.22) * 10);
        ctx.stroke();
      }

      const turns = 6.5;
      const steps = 220;
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const swayX = this.getTreeSwayAt(t, time);
          const angle = t * Math.PI * 2 * turns + time * 0.55 + pass * Math.PI;
          const radius = baseHalf * (0.04 + Math.pow(t, 0.96) * 0.96);
          const x = m.cx + swayX + Math.cos(angle) * radius;
          const y = m.topY + t * m.treeH + Math.sin(angle) * radius * 0.14;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = pass === 0 ? '#ffe599' : 'rgba(245, 190, 86, 0.45)';
        ctx.lineWidth = pass === 0 ? 3.2 : 1.5;
        ctx.shadowColor = '#ffd166';
        ctx.shadowBlur = pass === 0 ? 14 : 6;
        ctx.stroke();
      }
      ctx.restore();
    }

    traceVerletSmooth(ctx, nodes, yOffset = 0) {
      if (!nodes.length) return;
      ctx.beginPath();
      ctx.moveTo(nodes[0].x, nodes[0].y + yOffset);
      for (let i = 1; i < nodes.length - 1; i++) {
        const xc = (nodes[i].x + nodes[i + 1].x) * 0.5;
        const yc = (nodes[i].y + nodes[i + 1].y) * 0.5 + yOffset;
        ctx.quadraticCurveTo(nodes[i].x, nodes[i].y + yOffset, xc, yc);
      }
      const last = nodes[nodes.length - 1];
      ctx.lineTo(last.x, last.y + yOffset);
    }

    // Garlands rendered directly from live Verlet soft-body physics strands!
    drawGarland(ctx, m, state, time) {
      if (state.garland === 'none') return;
      ctx.save();

      for (let i = 0; i < this.garlandStrands.length; i++) {
        const strand = this.garlandStrands[i];
        if (!strand.initialized) continue;
        const first = strand.nodes[0];
        const last = strand.nodes[strand.nodes.length - 1];

        if (state.garland === 'pearls') {
          const dots = 12 + i * 4;
          for (let d = 0; d <= dots; d++) {
            const pt = strand.sampleAt(d / dots);
            const r = Math.max(2.4, m.treeH * 0.008);
            const g = ctx.createRadialGradient(pt.x - r * 0.3, pt.y - r * 0.3, 0.4, pt.x, pt.y, r);
            g.addColorStop(0, '#ffffff');
            g.addColorStop(0.6, '#e2e8f0');
            g.addColorStop(1, '#94a3b8');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (state.garland === 'tinsel') {
          const tufts = 22 + i * 6;
          for (let d = 0; d <= tufts; d++) {
            const pt = strand.sampleAt(d / tufts);
            const shimmer = 0.65 + 0.35 * Math.sin(time * 4 + d * 0.9 + i);
            ctx.strokeStyle = `rgba(255, 232, 148, ${shimmer})`;
            ctx.lineWidth = 1.6;
            for (let b = 0; b < 3; b++) {
              const ang = seeded(i * 100 + d * 7 + b) * Math.PI * 2;
              const len = 4 + m.treeH * 0.011;
              ctx.beginPath();
              ctx.moveTo(pt.x, pt.y);
              ctx.lineTo(pt.x + Math.cos(ang) * len, pt.y + Math.sin(ang) * len);
              ctx.stroke();
            }
          }
        } else {
          const isRed = state.garland === 'red_ribbon';
          const rg = ctx.createLinearGradient(first.x, first.y, last.x, last.y);
          if (isRed) {
            rg.addColorStop(0, '#780e1b');
            rg.addColorStop(0.35, '#df3241');
            rg.addColorStop(0.55, '#ff6b78');
            rg.addColorStop(1, '#6e0c18');
          } else {
            rg.addColorStop(0, '#966619');
            rg.addColorStop(0.35, '#f8d477');
            rg.addColorStop(0.55, '#fff4c4');
            rg.addColorStop(1, '#8c5d14');
          }
          ctx.strokeStyle = rg;
          ctx.lineWidth = Math.max(5.5, m.treeH * 0.018);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.shadowColor = 'rgba(0,0,0,0.34)';
          ctx.shadowBlur = 7;
          ctx.shadowOffsetY = 4;
          this.traceVerletSmooth(ctx, strand.nodes, 0);
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = isRed ? 'rgba(255, 224, 150, 0.55)' : 'rgba(255, 255, 255, 0.5)';
          ctx.lineWidth = 1.2;
          this.traceVerletSmooth(ctx, strand.nodes, -2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // String light bulbs positioned along live Verlet physics cables!
    computeLightBulbs(m, state, time) {
      const scheme = XmasStudio.catalog.LIGHT_COLORS.find((l) => l.id === state.lightColor);
      if (!scheme || scheme.colors.length === 0 || this.lightWave <= 0.005) return [];

      const bulbsOut = [];
      let bulbIndex = 0;

      for (let s = 0; s < this.lightStrands.length; s++) {
        const strand = this.lightStrands[s];
        if (!strand.initialized) continue;

        const count = 5 + s * 2;
        for (let b = 0; b <= count; b++) {
          const pt = strand.sampleAt(b / count);
          const ny = (pt.y - m.topY) / m.treeH;
          const waveVis = clamp((this.lightWave - (1 - ny) * 0.72) / 0.28, 0, 1);
          if (waveVis <= 0.01) {
            bulbIndex++;
            continue;
          }

          let brightness = 1;
          if (state.lightPattern === 'twinkle') {
            brightness = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 3.4 + bulbIndex * 1.7), 2);
          } else if (state.lightPattern === 'chase') {
            const wave = Math.sin(time * 5.0 - bulbIndex * 0.55);
            brightness = 0.22 + 0.78 * Math.max(0, wave);
          } else if (state.lightPattern === 'breathe') {
            brightness = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.1));
          } else {
            brightness = 0.88 + 0.12 * Math.sin(time * 1.4 + bulbIndex);
          }

          bulbsOut.push({
            x: pt.x,
            y: pt.y,
            color: scheme.colors[bulbIndex % scheme.colors.length],
            brightness: brightness * waveVis,
            r: Math.max(3, m.treeH * 0.0082)
          });
          bulbIndex++;
        }
      }
      return bulbsOut;
    }

    drawLightsAmbientSpill(ctx) {
      if (!this.activeBulbs.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const b of this.activeBulbs) {
        const spillR = b.r * (7.5 + b.brightness * 3.5);
        const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, spillR);
        g.addColorStop(0, b.color);
        g.addColorStop(0.32, b.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.24 * b.brightness;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, spillR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawLightsBulbs(ctx) {
      if (!this.activeBulbs.length) return;
      ctx.save();

      // Draw subtle physical Verlet cable wire first
      ctx.strokeStyle = 'rgba(12, 24, 18, 0.42)';
      ctx.lineWidth = 1.1;
      for (const strand of this.lightStrands) {
        if (!strand.initialized) continue;
        this.traceVerletSmooth(ctx, strand.nodes, 0);
        ctx.stroke();
      }

      for (const b of this.activeBulbs) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const haloR = b.r * (3.6 + b.brightness * 1.8);
        const halo = ctx.createRadialGradient(b.x, b.y, 0.4, b.x, b.y, haloR);
        halo.addColorStop(0, b.color);
        halo.addColorStop(0.45, b.color);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.62 * b.brightness;
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(b.x, b.y, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.globalAlpha = 0.55 + 0.45 * b.brightness;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.85 * b.brightness;
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.25, b.r * 0.44, 0, Math.PI * 2);
        ctx.fill();

        if (b.brightness > 0.82) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.lineWidth = 0.8;
          const fl = b.r * 2.4 * b.brightness;
          ctx.beginPath();
          ctx.moveTo(b.x - fl, b.y);
          ctx.lineTo(b.x + fl, b.y);
          ctx.moveTo(b.x, b.y - fl);
          ctx.lineTo(b.x, b.y + fl);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // ==================== 22 INTEGRATED ORNAMENTS ====================

    findNearestLightReflection(x, y) {
      let best = null;
      let bestDistSq = 125 * 125;
      for (const b of this.activeBulbs) {
        const dx = b.x - x;
        const dy = b.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          best = { dx, dy, dist: Math.sqrt(d2), color: b.color, brightness: b.brightness };
        }
      }
      return best;
    }

    drawPlacedOrnaments(ctx, m, state, time, selectedId, hoveredId) {
      const baseR = m.treeH * 0.036;
      const styleObj =
        XmasStudio.catalog.TREE_STYLES.find((t) => t.id === state.treeStyle) ||
        XmasStudio.catalog.TREE_STYLES[0];
      const pal = styleObj.palette;

      for (let i = 0; i < state.ornaments.length; i++) {
        const o = state.ornaments[i];
        const swayX = this.getTreeSwayAt(o.ny, time);
        const ox = m.cx + swayX + o.nx * m.treeH;
        const oy = m.topY + o.ny * m.treeH;
        const r = baseR * (o.scale || 1);

        const ambientSway = state.sway ? Math.sin(time * 2.0 + i * 1.43) * 0.055 : 0;
        const phys = this.ornPhysics.get(o.id);
        const physAngle = phys ? phys.angle : 0;
        const rot = ((o.angle || 0) * Math.PI) / 180 + ambientSway + physAngle;

        const hookLen = r * 0.62;
        const pivotY = oy - r - hookLen * 0.65;

        ctx.save();

        if (state.treeStyle !== 'goldwire') {
          ctx.save();
          const shGrad = ctx.createRadialGradient(ox + r * 0.24, oy + r * 0.34, r * 0.15, ox + r * 0.24, oy + r * 0.34, r * 1.38);
          shGrad.addColorStop(0, 'rgba(3, 12, 10, 0.56)');
          shGrad.addColorStop(0.55, 'rgba(3, 12, 10, 0.28)');
          shGrad.addColorStop(1, 'rgba(3, 12, 10, 0)');
          ctx.fillStyle = shGrad;
          ctx.beginPath();
          ctx.ellipse(ox + r * 0.24, oy + r * 0.34, r * 1.18, r * 1.05, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (o.id === selectedId || o.id === hoveredId) {
          ctx.save();
          ctx.strokeStyle = o.id === selectedId ? '#ffda8b' : 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = o.id === selectedId ? 2.4 : 1.5;
          ctx.setLineDash(o.id === selectedId ? [5, 4] : [3, 3]);
          ctx.beginPath();
          ctx.arc(ox, oy, r * 1.48, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(ox, pivotY);
        ctx.rotate(rot);

        if (o.type !== 'candle') {
          ctx.strokeStyle = 'rgba(245, 214, 134, 0.85)';
          ctx.lineWidth = Math.max(1.2, r * 0.085);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, oy - pivotY - r * 0.82);
          ctx.stroke();
        }

        ctx.translate(0, oy - pivotY);
        const lightRef = this.findNearestLightReflection(ox, oy);
        this.drawOrnament(ctx, o.type, r, time, lightRef);
        ctx.restore();

        if (state.treeStyle !== 'goldwire') {
          this.drawForegroundNeedleTuck(ctx, ox, pivotY + 2, r * 0.65, pal, i);
        }
        ctx.restore();
      }
    }

    drawForegroundNeedleTuck(ctx, x, y, len, pal, seed) {
      ctx.save();
      ctx.translate(x, y);
      ctx.lineCap = 'round';
      const angles = [-0.65, 0.05, 0.72];
      for (let k = 0; k < angles.length; k++) {
        const ang = Math.PI * 0.5 + angles[k] + (seeded(seed * 7 + k) - 0.5) * 0.18;
        const l = len * (0.7 + seeded(seed * 11 + k) * 0.35);
        ctx.strokeStyle = k === 1 ? pal.light : pal.mid;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang) * l, Math.sin(ang) * l);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawOrnament(ctx, type, r, time = 0, lightRef = null) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
      ctx.shadowBlur = r * 0.38;
      ctx.shadowOffsetY = r * 0.12;

      if (type.startsWith('bauble_')) {
        const palMap = {
          bauble_red: ['#ff8591', '#d62839', '#610a15', '#ffd97d'],
          bauble_gold: ['#fff8d6', '#e5b246', '#754d0c', '#ffffff'],
          bauble_blue: ['#ccf4ff', '#3da5e8', '#12406e', '#ffffff'],
          bauble_pink: ['#ffe4ef', '#f078a8', '#85224f', '#fff3cc'],
          bauble_emerald: ['#94f7ce', '#1e9e6e', '#083d2a', '#ffd97d']
        };
        const [hi, mid, dark, accent] = palMap[type] || palMap.bauble_red;

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e5bd60';
        ctx.beginPath();
        ctx.roundRect(-r * 0.26, -r * 1.12, r * 0.52, r * 0.24, 2);
        ctx.fill();
        ctx.strokeStyle = '#fff1b8';
        ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.beginPath();
        ctx.arc(0, -r * 1.18, r * 0.18, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.shadowBlur = r * 0.38;
        const g = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.06, 0, 0, r);
        g.addColorStop(0, hi);
        g.addColorStop(0.46, mid);
        g.addColorStop(1, dark);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = Math.max(1.4, r * 0.13);
        ctx.beginPath();
        ctx.moveTo(-r, r * 0.1);
        ctx.quadraticCurveTo(0, r * 0.42, r, r * 0.1);
        ctx.stroke();

        if (lightRef && lightRef.brightness > 0.15) {
          const ang = Math.atan2(lightRef.dy, lightRef.dx);
          const rx = Math.cos(ang) * r * 0.52;
          const ry = Math.sin(ang) * r * 0.52;
          const refG = ctx.createRadialGradient(rx, ry, 0.5, rx, ry, r * 0.55);
          refG.addColorStop(0, lightRef.color);
          refG.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = clamp((1 - lightRef.dist / 130) * lightRef.brightness * 0.9, 0.1, 0.85);
          ctx.fillStyle = refG;
          ctx.beginPath();
          ctx.arc(rx, ry, r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.28, r * 0.15, -0.58, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'snowglobe') {
        ctx.shadowBlur = r * 0.35;
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.08, 0, -r * 0.1, r * 0.98);
        g.addColorStop(0, 'rgba(235, 250, 255, 0.88)');
        g.addColorStop(0.55, 'rgba(130, 198, 240, 0.42)');
        g.addColorStop(1, 'rgba(25, 68, 118, 0.72)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -r * 0.12, r * 0.88, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.arc(0, -r * 0.12, r * 0.82, 0, Math.PI * 2);
        ctx.clip();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#eef8ff';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.58, r * 0.8, r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b6d46';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.62);
        ctx.lineTo(r * 0.38, r * 0.38);
        ctx.lineTo(-r * 0.38, r * 0.38);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(0, -r * 0.64, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        for (let k = 0; k < 7; k++) {
          const sx = Math.sin(time * 1.4 + k * 2.1) * r * 0.54;
          const sy = -r * 0.65 + ((k * 0.18 + time * 0.25) % 1) * r * 1.1;
          ctx.beginPath();
          ctx.arc(sx, sy, r * 0.055, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,0.68)';
        ctx.lineWidth = Math.max(1.2, r * 0.08);
        ctx.beginPath();
        ctx.arc(0, -r * 0.12, r * 0.88, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, -r * 0.48, r * 0.24, r * 0.11, -0.6, 0, Math.PI * 2);
        ctx.fill();

        const bg = ctx.createLinearGradient(-r * 0.6, r * 0.5, r * 0.6, r * 0.5);
        bg.addColorStop(0, '#5c2c16');
        bg.addColorStop(0.5, '#a85a2e');
        bg.addColorStop(1, '#4a200e');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(-r * 0.58, r * 0.58, r * 1.16, r * 0.36, 4);
        ctx.fill();
        ctx.fillStyle = '#f5ca74';
        ctx.fillRect(-r * 0.52, r * 0.62, r * 1.04, r * 0.08);
      } else if (type === 'candle') {
        const flick = Math.sin(time * 11.5) * r * 0.07;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const fg = ctx.createRadialGradient(0, -r * 0.86, 1, 0, -r * 0.86, r * 1.45);
        fg.addColorStop(0, 'rgba(255, 232, 138, 0.85)');
        fg.addColorStop(0.45, 'rgba(255, 160, 62, 0.32)');
        fg.addColorStop(1, 'rgba(255, 140, 40, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(0, -r * 0.86, r * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#e5b84b';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.72, r * 0.56, r * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        const wg = ctx.createLinearGradient(-r * 0.25, 0, r * 0.25, 0);
        wg.addColorStop(0, '#e8dfc8');
        wg.addColorStop(0.5, '#fffdf5');
        wg.addColorStop(1, '#d1c4a8');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.roundRect(-r * 0.24, -r * 0.42, r * 0.48, r * 1.14, 3);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff8c24';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.46);
        ctx.quadraticCurveTo(-r * 0.26, -r * 0.72, flick, -r * 1.25);
        ctx.quadraticCurveTo(r * 0.26, -r * 0.72, 0, -r * 0.46);
        ctx.fill();
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.ellipse(flick * 0.4, -r * 0.76, r * 0.1, r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'reindeer') {
        ctx.strokeStyle = '#e2b354';
        ctx.lineWidth = Math.max(1.8, r * 0.12);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, -r * 0.48);
        ctx.lineTo(-r * 0.54, -r * 0.96);
        ctx.moveTo(-r * 0.4, -r * 0.74);
        ctx.lineTo(-r * 0.18, -r * 0.92);
        ctx.moveTo(r * 0.24, -r * 0.48);
        ctx.lineTo(r * 0.54, -r * 0.96);
        ctx.moveTo(r * 0.4, -r * 0.74);
        ctx.lineTo(r * 0.18, -r * 0.92);
        ctx.stroke();

        ctx.fillStyle = '#9c5a2c';
        ctx.beginPath();
        ctx.ellipse(-r * 0.56, -r * 0.28, r * 0.26, r * 0.14, -0.3, 0, Math.PI * 2);
        ctx.ellipse(r * 0.56, -r * 0.28, r * 0.26, r * 0.14, 0.3, 0, Math.PI * 2);
        ctx.fill();

        const hg = ctx.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.1, 0, 0, r * 0.8);
        hg.addColorStop(0, '#c47b43');
        hg.addColorStop(1, '#753e18');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.58, r * 0.64, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e6b88a';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.22, r * 0.38, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e1b18';
        ctx.beginPath();
        ctx.arc(-r * 0.2, -r * 0.12, r * 0.08, 0, Math.PI * 2);
        ctx.arc(r * 0.2, -r * 0.12, r * 0.08, 0, Math.PI * 2);
        ctx.fill();

        const ng = ctx.createRadialGradient(-r * 0.05, r * 0.12, 0.5, 0, r * 0.16, r * 0.22);
        ng.addColorStop(0, '#ff9aa2');
        ng.addColorStop(0.5, '#e62436');
        ng.addColorStop(1, '#8c0d19');
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(0, r * 0.16, r * 0.19, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d62839';
        ctx.beginPath();
        ctx.roundRect(-r * 0.42, r * 0.56, r * 0.84, r * 0.22, r * 0.1);
        ctx.fill();
      } else if (type === 'angel') {
        ctx.fillStyle = 'rgba(255, 248, 225, 0.72)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.55, -r * 0.02, r * 0.48, r * 0.24, -0.45, 0, Math.PI * 2);
        ctx.ellipse(r * 0.55, -r * 0.02, r * 0.48, r * 0.24, 0.45, 0, Math.PI * 2);
        ctx.fill();
        const gg = ctx.createLinearGradient(0, -r * 0.2, 0, r * 0.95);
        gg.addColorStop(0, '#fff4cc');
        gg.addColorStop(0.55, '#f0be52');
        gg.addColorStop(1, '#b87f1e');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.25);
        ctx.lineTo(r * 0.54, r * 0.88);
        ctx.quadraticCurveTo(0, r * 1.02, -r * 0.54, r * 0.88);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe5c8';
        ctx.beginPath();
        ctx.arc(0, -r * 0.46, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffdf78';
        ctx.lineWidth = Math.max(1.5, r * 0.1);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.84, r * 0.34, r * 0.11, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (type === 'teddy') {
        ctx.fillStyle = '#a86734';
        ctx.beginPath();
        ctx.arc(-r * 0.44, -r * 0.64, r * 0.22, 0, Math.PI * 2);
        ctx.arc(r * 0.44, -r * 0.64, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, r * 0.34, r * 0.54, r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-r * 0.54, r * 0.18, r * 0.22, 0, Math.PI * 2);
        ctx.arc(r * 0.54, r * 0.18, r * 0.22, 0, Math.PI * 2);
        ctx.arc(-r * 0.3, r * 0.82, r * 0.22, 0, Math.PI * 2);
        ctx.arc(r * 0.3, r * 0.82, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -r * 0.32, r * 0.46, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e5bc93';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.38, r * 0.28, r * 0.32, 0, 0, Math.PI * 2);
        ctx.ellipse(0, -r * 0.22, r * 0.22, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e1610';
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.4, r * 0.065, 0, Math.PI * 2);
        ctx.arc(r * 0.16, -r * 0.4, r * 0.065, 0, Math.PI * 2);
        ctx.arc(0, -r * 0.26, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e63946';
        ctx.beginPath();
        ctx.roundRect(-r * 0.42, -r * 0.02, r * 0.84, r * 0.2, 4);
        ctx.fill();
        ctx.fillRect(r * 0.12, r * 0.1, r * 0.2, r * 0.36);
      } else if (type === 'locket') {
        const og = ctx.createLinearGradient(-r, -r, r, r);
        og.addColorStop(0, '#fff4bf');
        og.addColorStop(0.5, '#e6b240');
        og.addColorStop(1, '#8c5d12');
        ctx.fillStyle = og;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
        ctx.fill();
        const sg = ctx.createRadialGradient(-r * 0.2, -r * 0.25, 1, 0, 0, r * 0.72);
        sg.addColorStop(0, '#4da6ff');
        sg.addColorStop(0.55, '#143d7a');
        sg.addColorStop(1, '#081836');
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        this.drawStar5(ctx, 0, 0, r * 0.42, '#fff9d6', '#e6a229');
      } else if (type === 'wreath') {
        // Brand-new: Miniature Evergreen Christmas Wreath
        ctx.strokeStyle = '#1b6d42';
        ctx.lineWidth = r * 0.42;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#38a169';
        ctx.lineWidth = r * 0.16;
        ctx.setLineDash([r * 0.2, r * 0.22]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e63946';
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, r * 0.11, 0, Math.PI * 2);
          ctx.fill();
        }
        this.drawVelvetBow(ctx, 0, -r * 0.68, r * 0.48);
      } else if (type === 'nutcracker') {
        // Brand-new: Classic Wooden Nutcracker Soldier
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-r * 0.38, -r * 1.04, r * 0.76, r * 0.56, 3);
        ctx.fill();
        ctx.fillStyle = '#f5ca74';
        ctx.fillRect(-r * 0.42, -r * 0.54, r * 0.84, r * 0.1);
        ctx.fillStyle = '#ffdcb8';
        ctx.beginPath();
        ctx.roundRect(-r * 0.34, -r * 0.46, r * 0.68, r * 0.52, 4);
        ctx.fill();
        ctx.fillStyle = '#d62839';
        ctx.beginPath();
        ctx.roundRect(-r * 0.42, r * 0.04, r * 0.84, r * 0.86, 4);
        ctx.fill();
        ctx.shadowBlur = 0;
        // White beard & mustache
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(-r * 0.26, -r * 0.08);
        ctx.lineTo(r * 0.26, -r * 0.08);
        ctx.lineTo(0, r * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 0.26, r * 0.06, 0, Math.PI * 2);
        ctx.arc(r * 0.14, -r * 0.26, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
        // Gold tunic buttons & belt
        ctx.fillStyle = '#ffd466';
        ctx.fillRect(-r * 0.42, r * 0.46, r * 0.84, r * 0.12);
        ctx.beginPath();
        ctx.arc(-r * 0.16, r * 0.26, r * 0.06, 0, Math.PI * 2);
        ctx.arc(r * 0.16, r * 0.26, r * 0.06, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'cat') {
        // Brand-new: Cute Winter Kitten in Santa Hat
        ctx.fillStyle = '#fff3e0';
        ctx.beginPath();
        ctx.moveTo(-r * 0.58, -r * 0.24);
        ctx.lineTo(-r * 0.64, -r * 0.78);
        ctx.lineTo(-r * 0.18, -r * 0.48);
        ctx.closePath();
        ctx.moveTo(r * 0.58, -r * 0.24);
        ctx.lineTo(r * 0.64, -r * 0.78);
        ctx.lineTo(r * 0.18, -r * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, r * 0.08, r * 0.68, r * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        // Rosy cheeks & cute eyes
        ctx.fillStyle = '#ffb3c1';
        ctx.beginPath();
        ctx.arc(-r * 0.34, r * 0.16, r * 0.12, 0, Math.PI * 2);
        ctx.arc(r * 0.34, r * 0.16, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2b2118';
        ctx.beginPath();
        ctx.arc(-r * 0.22, 0, r * 0.08, 0, Math.PI * 2);
        ctx.arc(r * 0.22, 0, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(0, r * 0.12, r * 0.07, 0, Math.PI * 2);
        ctx.fill();
        // Tiny Santa hat perched on head
        this.drawSantaHat(ctx, 0, -r * 0.52, r * 0.52, time);
      } else if (type === 'sleigh') {
        // Brand-new: Ornate Red & Gold Santa Sleigh
        ctx.strokeStyle = '#f5ca74';
        ctx.lineWidth = Math.max(1.8, r * 0.13);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.85, r * 0.65);
        ctx.lineTo(r * 0.68, r * 0.65);
        ctx.quadraticCurveTo(r * 1.02, r * 0.65, r * 0.92, r * 0.22);
        ctx.stroke();
        ctx.fillStyle = '#d62839';
        ctx.beginPath();
        ctx.moveTo(-r * 0.72, -r * 0.24);
        ctx.quadraticCurveTo(-r * 0.25, r * 0.15, r * 0.76, -r * 0.1);
        ctx.lineTo(r * 0.62, r * 0.48);
        ctx.lineTo(-r * 0.68, r * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffe599';
        ctx.lineWidth = Math.max(1.2, r * 0.08);
        ctx.stroke();
        // Tiny gift peeking out of sleigh
        ctx.fillStyle = '#2ec4b6';
        ctx.fillRect(-r * 0.36, -r * 0.52, r * 0.44, r * 0.42);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(-r * 0.18, -r * 0.52, r * 0.08, r * 0.42);
      } else if (type === 'cocoa') {
        // Brand-new: Cozy Holiday Hot Cocoa Mug with Whipped Cream!
        ctx.strokeStyle = '#d62839';
        ctx.lineWidth = r * 0.18;
        ctx.beginPath();
        ctx.arc(r * 0.56, r * 0.18, r * 0.3, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.fillStyle = '#d62839';
        ctx.beginPath();
        ctx.roundRect(-r * 0.62, -r * 0.24, r * 1.16, r * 1.06, [3, 3, r * 0.24, r * 0.24]);
        ctx.fill();
        // Fluffy whipped cream dome
        ctx.fillStyle = '#fff9f0';
        ctx.beginPath();
        ctx.arc(-r * 0.24, -r * 0.28, r * 0.32, 0, Math.PI * 2);
        ctx.arc(r * 0.18, -r * 0.28, r * 0.32, 0, Math.PI * 2);
        ctx.arc(-r * 0.04, -r * 0.48, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        // Tiny snowflake on mug
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.arc(-r * 0.04, r * 0.28, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'apple') {
        // Brand-new: Glossy Christmas Eve Peace Apple (平安果)
        const ag = ctx.createRadialGradient(-r * 0.28, -r * 0.24, r * 0.08, 0, r * 0.08, r);
        ag.addColorStop(0, '#ff8a96');
        ag.addColorStop(0.45, '#e02438');
        ag.addColorStop(1, '#750c19');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(-r * 0.24, r * 0.1, r * 0.62, 0, Math.PI * 2);
        ctx.arc(r * 0.24, r * 0.1, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#6f4529';
        ctx.lineWidth = r * 0.13;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.44);
        ctx.quadraticCurveTo(r * 0.1, -r * 0.82, r * 0.2, -r * 0.88);
        ctx.stroke();
        ctx.fillStyle = '#2ecc71';
        ctx.beginPath();
        ctx.ellipse(-r * 0.22, -r * 0.64, r * 0.28, r * 0.14, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.38, -r * 0.1, r * 0.2, r * 0.1, -0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'music_note') {
        // Brand-new: Shimmering Golden Music Note
        const mg = ctx.createLinearGradient(-r, -r, r, r);
        mg.addColorStop(0, '#fff7cc');
        mg.addColorStop(0.5, '#f4c14e');
        mg.addColorStop(1, '#a66e14');
        ctx.fillStyle = mg;
        ctx.strokeStyle = mg;
        ctx.lineWidth = r * 0.18;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.26, r * 0.56);
        ctx.lineTo(-r * 0.26, -r * 0.66);
        ctx.lineTo(r * 0.48, -r * 0.84);
        ctx.lineTo(r * 0.48, r * 0.34);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-r * 0.42, r * 0.58, r * 0.3, r * 0.22, -0.35, 0, Math.PI * 2);
        ctx.ellipse(r * 0.32, r * 0.36, r * 0.3, r * 0.22, -0.35, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'train') {
        // Brand-new: Vintage Holiday Steam Train Ornament
        ctx.fillStyle = '#d62839';
        ctx.beginPath();
        ctx.roundRect(-r * 0.78, -r * 0.22, r * 1.48, r * 0.72, 4);
        ctx.fill();
        ctx.fillStyle = '#1b6f52';
        ctx.fillRect(-r * 0.78, -r * 0.64, r * 0.62, r * 0.5);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(r * 0.28, -r * 0.68, r * 0.24, r * 0.48);
        ctx.fillStyle = '#ffd466';
        ctx.fillRect(-r * 0.66, -r * 0.5, r * 0.38, r * 0.24);
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#f5ca74';
        ctx.beginPath();
        ctx.arc(-r * 0.46, r * 0.56, r * 0.26, 0, Math.PI * 2);
        ctx.arc(r * 0.12, r * 0.58, r * 0.2, 0, Math.PI * 2);
        ctx.arc(r * 0.54, r * 0.58, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'candy_cane') {
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = r * 0.42;
        ctx.beginPath();
        ctx.moveTo(r * 0.1, r * 0.95);
        ctx.lineTo(r * 0.1, -r * 0.35);
        ctx.arc(-r * 0.26, -r * 0.35, r * 0.36, 0, Math.PI, true);
        ctx.stroke();
        ctx.strokeStyle = '#e63946';
        ctx.lineWidth = r * 0.38;
        ctx.setLineDash([r * 0.26, r * 0.28]);
        ctx.beginPath();
        ctx.moveTo(r * 0.1, r * 0.95);
        ctx.lineTo(r * 0.1, -r * 0.35);
        ctx.arc(-r * 0.26, -r * 0.35, r * 0.36, 0, Math.PI, true);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (type === 'gingerbread') {
        ctx.fillStyle = '#b97236';
        ctx.beginPath();
        ctx.arc(0, -r * 0.55, r * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(-r * 0.38, -r * 0.18, r * 0.76, r * 0.85, r * 0.28);
        ctx.fill();
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#b97236';
        ctx.lineWidth = r * 0.34;
        ctx.beginPath();
        ctx.moveTo(-r * 0.78, 0);
        ctx.lineTo(r * 0.78, 0);
        ctx.moveTo(-r * 0.24, r * 0.52);
        ctx.lineTo(-r * 0.42, r * 0.96);
        ctx.moveTo(r * 0.24, r * 0.52);
        ctx.lineTo(r * 0.42, r * 0.96);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.15, -r * 0.62, r * 0.08, 0, Math.PI * 2);
        ctx.arc(r * 0.15, -r * 0.62, r * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1.2, r * 0.08);
        ctx.beginPath();
        ctx.arc(0, -r * 0.5, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
        ctx.fillStyle = '#e63946';
        ctx.beginPath();
        ctx.arc(0, r * 0.08, r * 0.11, 0, Math.PI * 2);
        ctx.arc(0, r * 0.38, r * 0.11, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'bell') {
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#fff6c4');
        g.addColorStop(0.5, '#ebb23e');
        g.addColorStop(1, '#85550e');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.88);
        ctx.quadraticCurveTo(r * 0.68, -r * 0.72, r * 0.85, r * 0.48);
        ctx.lineTo(-r * 0.85, r * 0.48);
        ctx.quadraticCurveTo(-r * 0.68, -r * 0.72, 0, -r * 0.88);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#b87c19';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.48, r * 0.86, r * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe599';
        ctx.beginPath();
        ctx.arc(0, r * 0.72, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e63946';
        ctx.beginPath();
        ctx.ellipse(-r * 0.26, -r * 0.85, r * 0.28, r * 0.16, -0.3, 0, Math.PI * 2);
        ctx.ellipse(r * 0.26, -r * 0.85, r * 0.28, r * 0.16, 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'stocking') {
        ctx.fillStyle = '#d62839';
        ctx.beginPath();
        ctx.roundRect(-r * 0.42, -r * 0.82, r * 0.78, r * 1.25, r * 0.18);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(r * 0.12, r * 0.56, r * 0.62, r * 0.38, -0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5e4';
        ctx.beginPath();
        ctx.roundRect(-r * 0.52, -r * 0.94, r * 0.98, r * 0.36, r * 0.16);
        ctx.fill();
        ctx.fillStyle = '#f5ca74';
        ctx.beginPath();
        ctx.arc(r * 0.55, r * 0.56, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'snowman') {
        ctx.fillStyle = '#f4f9ff';
        ctx.beginPath();
        ctx.arc(0, r * 0.34, r * 0.62, 0, Math.PI * 2);
        ctx.arc(0, -r * 0.36, r * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e63946';
        ctx.fillRect(-r * 0.42, -r * 0.08, r * 0.84, r * 0.2);
        ctx.fillRect(r * 0.15, 0, r * 0.2, r * 0.45);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(-r * 0.14, -r * 0.44, r * 0.07, 0, Math.PI * 2);
        ctx.arc(r * 0.14, -r * 0.44, r * 0.07, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.34);
        ctx.lineTo(r * 0.34, -r * 0.28);
        ctx.lineTo(0, -r * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-r * 0.44, -r * 0.82, r * 0.88, r * 0.12);
        ctx.fillRect(-r * 0.3, -r * 1.15, r * 0.6, r * 0.36);
      } else if (type === 'gift') {
        ctx.fillStyle = '#e63946';
        ctx.beginPath();
        ctx.roundRect(-r * 0.78, -r * 0.58, r * 1.56, r * 1.38, r * 0.16);
        ctx.fill();
        ctx.fillStyle = '#ff6b78';
        ctx.beginPath();
        ctx.roundRect(-r * 0.86, -r * 0.72, r * 1.72, r * 0.36, r * 0.12);
        ctx.fill();
        ctx.fillStyle = '#ffd478';
        ctx.fillRect(-r * 0.16, -r * 0.72, r * 0.32, r * 1.52);
        ctx.fillRect(-r * 0.78, -r * 0.04, r * 1.56, r * 0.26);
      } else if (type === 'bow_red') {
        this.drawVelvetBow(ctx, 0, 0, r * 0.96);
      } else if (type === 'star_mini') {
        this.drawStar5(ctx, 0, 0, r * 1.05, '#fff8d1', '#e29e26');
      } else if (type === 'snowflake') {
        this.drawSnowflakeShape(ctx, 0, 0, r * 0.98, '#effaff', '#7dd3fc');
      } else if (type === 'holly') {
        const drawLeaf = (rot) => {
          ctx.save();
          ctx.rotate(rot);
          ctx.fillStyle = '#1e7e4f';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(r * 0.55, -r * 0.45, r * 1.05, 0);
          ctx.quadraticCurveTo(r * 0.55, r * 0.45, 0, 0);
          ctx.fill();
          ctx.restore();
        };
        drawLeaf(-0.45);
        drawLeaf(Math.PI + 0.45);
        drawLeaf(-Math.PI * 0.5);
        ctx.fillStyle = '#ef233c';
        ctx.beginPath();
        ctx.arc(-r * 0.2, r * 0.16, r * 0.24, 0, Math.PI * 2);
        ctx.arc(r * 0.2, r * 0.16, r * 0.24, 0, Math.PI * 2);
        ctx.arc(0, -r * 0.14, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 'pinecone') {
        const g = ctx.createLinearGradient(0, -r, 0, r);
        g.addColorStop(0, '#9c6644');
        g.addColorStop(1, '#4a2c18');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.68, r * 0.95, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ddb892';
        ctx.lineWidth = Math.max(1.2, r * 0.1);
        for (let row = -2; row <= 2; row++) {
          const y = row * r * 0.3;
          const span = (1 - Math.abs(row) * 0.22) * r * 0.52;
          ctx.beginPath();
          ctx.arc(-span * 0.5, y, r * 0.22, 0, Math.PI);
          ctx.arc(span * 0.5, y, r * 0.22, 0, Math.PI);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    drawGifts(ctx, m, state) {
      const base = m.baseY + m.treeH * 0.088;
      const s = m.treeH * 0.115;
      const boxes = [
        { dx: -1.48, w: 1.02, h: 0.78, body: '#c42432', lid: '#e03b4a', ribbon: '#f8d477' },
        { dx: -0.68, w: 0.76, h: 0.62, body: '#1b6f52', lid: '#27916b', ribbon: '#ffd2d7' },
        { dx: 0.72, w: 0.88, h: 0.68, body: '#265399', lid: '#386ec2', ribbon: '#f8d477' },
        { dx: 1.48, w: 0.96, h: 0.84, body: '#cf6f8e', lid: '#ea8eae', ribbon: '#fff3cf' }
      ];
      if (state.treeStyle === 'goldwire') {
        boxes[0].body = '#262018'; boxes[0].lid = '#3a3022'; boxes[0].ribbon = '#f8d477';
        boxes[1].body = '#8c6220'; boxes[1].lid = '#b5842f'; boxes[1].ribbon = '#fff3c4';
      }

      ctx.save();
      for (const b of boxes) {
        const bw = b.w * s;
        const bh = b.h * s;
        const bx = m.cx + b.dx * s - bw * 0.5;
        const by = base - bh;

        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(bx + bw * 0.5, base + 2, bw * 0.56, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        const bg = ctx.createLinearGradient(bx, by, bx + bw, by);
        bg.addColorStop(0, b.lid);
        bg.addColorStop(0.5, b.body);
        bg.addColorStop(1, b.body);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(bx, by + bh * 0.18, bw, bh * 0.82, 4);
        ctx.fill();

        ctx.fillStyle = b.lid;
        ctx.beginPath();
        ctx.roundRect(bx - 3, by, bw + 6, bh * 0.24, 4);
        ctx.fill();

        ctx.fillStyle = b.ribbon;
        const rw = Math.max(5, bw * 0.15);
        ctx.fillRect(bx + bw * 0.5 - rw * 0.5, by, rw, bh);
        ctx.fillRect(bx, by + bh * 0.52, bw, rw * 0.72);

        ctx.strokeStyle = b.ribbon;
        ctx.lineWidth = Math.max(2.5, rw * 0.34);
        ctx.beginPath();
        ctx.ellipse(bx + bw * 0.5 - rw * 0.7, by - 3, rw * 0.72, rw * 0.45, -0.35, 0, Math.PI * 2);
        ctx.ellipse(bx + bw * 0.5 + rw * 0.7, by - 3, rw * 0.72, rw * 0.45, 0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawTopper(ctx, m, topperId, time) {
      const swayX = this.getTreeSwayAt(0, time);
      const x = m.cx + swayX;
      const y = m.topY - m.treeH * 0.006;
      // Sleek, well-proportioned boutique topper size (no oversized star!)
      const r = m.treeH * 0.044;
      const pulse = 0.94 + 0.06 * Math.sin(time * 2.6);
      const glowMul = 0.25 + 0.75 * this.lightWave;

      ctx.save();
      ctx.translate(x, y);

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.6);
      glow.addColorStop(0, topperId === 'snowflake' ? `rgba(180, 240, 255, ${0.78 * glowMul})` : `rgba(255, 224, 130, ${0.78 * glowMul})`);
      glow.addColorStop(0.5, topperId === 'snowflake' ? `rgba(100, 190, 255, ${0.22 * glowMul})` : `rgba(255, 190, 80, ${0.22 * glowMul})`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.6 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (topperId === 'northstar') {
        ctx.rotate(Math.sin(time * 0.8) * 0.04);
        this.drawFourPointStar(ctx, 0, 0, r * 1.18, r * 0.26, '#fff9db', '#f5b841');
        ctx.rotate(Math.PI / 4);
        this.drawFourPointStar(ctx, 0, 0, r * 0.72, r * 0.18, '#ffffff', '#ffd478');
      } else if (topperId === 'snowflake') {
        ctx.rotate(time * 0.25);
        this.drawSnowflakeShape(ctx, 0, 0, r * 1.05, '#e8faff', '#7dd3fc');
      } else if (topperId === 'bow') {
        this.drawVelvetBow(ctx, 0, r * 0.12, r * 1.06);
      } else if (topperId === 'hat') {
        this.drawSantaHat(ctx, 0, r * 0.18, r * 1.04, time);
      } else if (topperId === 'moon') {
        ctx.rotate(Math.sin(time * 1.2) * 0.05);
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#fff7cc');
        g.addColorStop(1, '#e6a532');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.92, 0.35 * Math.PI, 1.85 * Math.PI, false);
        ctx.quadraticCurveTo(-r * 0.1, -r * 0.1, Math.cos(0.35 * Math.PI) * r * 0.92, Math.sin(0.35 * Math.PI) * r * 0.92);
        ctx.closePath();
        ctx.fill();
        this.drawStar5(ctx, r * 0.4, -r * 0.05, r * 0.32, '#fff8dc', '#ffd166');
      } else {
        ctx.scale(pulse, pulse);
        this.drawStar5(ctx, 0, 0, r * 1.02, '#fff5c0', '#e69d28');
      }
      ctx.restore();
    }

    drawStar5(ctx, cx, cy, outerR, lightCol, darkCol) {
      const innerR = outerR * 0.44;
      ctx.save();
      ctx.translate(cx, cy);
      const g = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
      g.addColorStop(0, lightCol);
      g.addColorStop(0.55, '#ffd466');
      g.addColorStop(1, darkCol);
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const ang = (Math.PI / 5) * i - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    drawFourPointStar(ctx, cx, cy, outerR, innerR, c1, c2) {
      ctx.save();
      ctx.translate(cx, cy);
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, outerR);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? outerR : innerR;
        const ang = (Math.PI / 4) * i - Math.PI / 2;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawSnowflakeShape(ctx, cx, cy, r, c1, c2) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(2, r * 0.11);
      ctx.lineCap = 'round';
      ctx.shadowColor = c2;
      ctx.shadowBlur = 10;
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((Math.PI / 3) * i);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r);
        ctx.moveTo(0, -r * 0.55);
        ctx.lineTo(-r * 0.24, -r * 0.78);
        ctx.moveTo(0, -r * 0.55);
        ctx.lineTo(r * 0.24, -r * 0.78);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawVelvetBow(ctx, cx, cy, r) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#b31d2c';
      ctx.beginPath();
      ctx.moveTo(-r * 0.15, r * 0.1);
      ctx.lineTo(-r * 0.55, r * 0.95);
      ctx.lineTo(-r * 0.22, r * 0.78);
      ctx.lineTo(-r * 0.05, r * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(r * 0.15, r * 0.1);
      ctx.lineTo(r * 0.55, r * 0.95);
      ctx.lineTo(r * 0.22, r * 0.78);
      ctx.lineTo(r * 0.05, r * 0.15);
      ctx.closePath();
      ctx.fill();
      const lg = ctx.createLinearGradient(-r, -r * 0.5, r, r * 0.4);
      lg.addColorStop(0, '#ff5c6c');
      lg.addColorStop(0.5, '#d62839');
      lg.addColorStop(1, '#8c1421');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, -r * 0.05, r * 0.56, r * 0.36, -0.25, 0, Math.PI * 2);
      ctx.ellipse(r * 0.55, -r * 0.05, r * 0.56, r * 0.36, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5ca74';
      ctx.beginPath();
      ctx.roundRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4, r * 0.12);
      ctx.fill();
      ctx.restore();
    }

    drawSantaHat(ctx, cx, cy, r, time) {
      ctx.save();
      ctx.translate(cx, cy);
      const bob = Math.sin(time * 2.5) * r * 0.06;
      const rg = ctx.createLinearGradient(-r, -r, r, r);
      rg.addColorStop(0, '#ff4d5a');
      rg.addColorStop(1, '#a31621');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, r * 0.25);
      ctx.quadraticCurveTo(-r * 0.2, -r * 1.15, r * 0.88, -r * 0.35 + bob);
      ctx.quadraticCurveTo(r * 0.45, -r * 0.25, r * 0.8, r * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-r * 0.94, r * 0.12, r * 1.82, r * 0.38, r * 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.92, -r * 0.32 + bob, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Physics-driven rotating geometric snowflakes!
    drawGeometricSnow(ctx, snowLevel, layer) {
      if (snowLevel <= 0) return;
      const total = snowLevel === 1 ? 42 : snowLevel === 2 ? 96 : this.snowPhysics.flakes.length;
      const split = Math.floor(total * 0.66);
      const start = layer === 'back' ? 0 : split;
      const end = layer === 'back' ? split : Math.min(this.snowPhysics.flakes.length, total);

      ctx.save();
      for (let i = start; i < end; i++) {
        const f = this.snowPhysics.flakes[i];
        const sprite = this.flakeSprites[f.spriteIdx];
        const sz = f.size * (layer === 'front' ? 1.16 : 0.78);
        ctx.save();
        ctx.globalAlpha = f.alpha * (layer === 'front' ? 0.92 : 0.55);
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle);
        ctx.drawImage(sprite, -sz * 0.5, -sz * 0.5, sz, sz);
        ctx.restore();
      }
      ctx.restore();
    }

    drawFireflies(ctx, w, h, time) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (const ff of this.fireflies) {
        const x = (ff.x + Math.sin(time * ff.speed * 0.6 + ff.phase) * 0.045) * w;
        const y = (ff.y + Math.cos(time * ff.speed * 0.5 + ff.phase) * 0.035) * h;
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(time * 2.2 + ff.phase), 2);
        const rad = ff.r * 4.5;
        const g = ctx.createRadialGradient(x, y, 0.2, x, y, rad);
        g.addColorStop(0, 'rgba(255, 244, 184, 0.95)');
        g.addColorStop(0.4, 'rgba(255, 212, 110, 0.35)');
        g.addColorStop(1, 'rgba(255, 212, 110, 0)');
        ctx.globalAlpha = pulse * 0.85;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    drawBurstParticles(ctx) {
      ctx.save();
      for (const p of this.burstParticles) {
        ctx.globalAlpha = clamp(p.life, 0, 1);
        if (p.kind === 'flake') {
          const sp = this.flakeSprites[p.spriteIdx || 0];
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.drawImage(sp, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
          ctx.restore();
        } else {
          this.drawFourPointStar(ctx, p.x, p.y, p.size * 1.5, p.size * 0.38, '#ffffff', p.color);
        }
      }
      ctx.restore();
    }

    drawGreeting(ctx, w, h, state, isExport, isLiveCard = false) {
      const title = (state.greetingTitle || '').trim();
      const body = (state.greetingBody || '').trim();
      const from = (state.greetingFrom || '').trim();
      if (!title && !body && !from) return;

      ctx.save();
      const scale = isExport && !isLiveCard ? Math.min(w / 720, 1.45) : clamp(w / 900, 0.72, 1.08);
      const topY = isExport && !isLiveCard ? h * 0.055 : Math.max(22, h * 0.036);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 2;

      if (title) {
        ctx.font = `700 ${Math.round(30 * scale)}px "Georgia", "Songti SC", "PingFang SC", serif`;
        const tg = ctx.createLinearGradient(w * 0.3, topY, w * 0.7, topY + 34 * scale);
        tg.addColorStop(0, '#fff9e6');
        tg.addColorStop(0.5, '#ffd77a');
        tg.addColorStop(1, '#fff3cf');
        ctx.fillStyle = tg;
        ctx.fillText(title, w * 0.5, topY);
      }

      if (body) {
        ctx.font = `500 ${Math.round(14.5 * scale)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = 'rgba(248, 250, 255, 0.94)';
        const maxW = Math.min(w * 0.84, 520 * scale);
        const lines = this.wrapText(ctx, body, maxW);
        let ly = topY + (title ? 40 * scale : 0);
        for (const line of lines.slice(0, 2)) {
          ctx.fillText(line, w * 0.5, ly);
          ly += 22 * scale;
        }
      }

      if (from) {
        const sigText = `✦  From ${from}  ✦`;
        ctx.font = `600 ${Math.round((isExport && !isLiveCard ? 21 : 15) * scale)}px "Georgia", "PingFang SC", "Microsoft YaHei", serif`;
        if (isExport) {
          const fy = isLiveCard ? h - 134 : h - 76 * scale;
          const tw = ctx.measureText(sigText).width;
          ctx.save();
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(8, 16, 30, 0.52)';
          ctx.strokeStyle = 'rgba(245, 202, 116, 0.58)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(w * 0.5 - tw * 0.5 - 20 * scale, fy - 8 * scale, tw + 40 * scale, 36 * scale, 999);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          ctx.fillStyle = '#ffebb3';
          ctx.fillText(sigText, w * 0.5, fy);
        } else {
          ctx.textAlign = 'right';
          ctx.fillStyle = 'rgba(255, 228, 162, 0.94)';
          ctx.fillText(sigText, w - 20, h - 30);
        }
      }

      ctx.restore();
    }

    wrapText(ctx, text, maxW) {
      const chars = Array.from(text);
      const lines = [];
      let current = '';
      for (const ch of chars) {
        if (ch === '\n') {
          lines.push(current);
          current = '';
          continue;
        }
        const test = current + ch;
        if (ctx.measureText(test).width > maxW && current.length > 0) {
          lines.push(current);
          current = ch;
        } else {
          current = test;
        }
      }
      if (current) lines.push(current);
      return lines;
    }
  }

  XmasStudio.TreeRenderer = TreeRenderer;
})(window);
