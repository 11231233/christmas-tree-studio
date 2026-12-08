(function (global) {
  'use strict';

  const XmasStudio = (global.XmasStudio = global.XmasStudio || {});

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // ==================== 1. 2D WIND FIELD & INTERACTIVE VORTEX WAKE ====================
  class WindField {
    constructor() {
      this.strengthLevel = 0; // 0: calm (mobile swipe-only wind), 1: gentle breeze, 2: gusty, 3: blizzard
      this.gustEnergy = 0;
      this.gustDir = 1;
      this.vortices = []; // Interactive finger/mouse swipe wake swirls
    }

    setStrengthLevel(level) {
      this.strengthLevel = clamp(level, 0, 3);
    }

    triggerGust(dir = 1) {
      this.gustEnergy = 1.0;
      this.gustDir = dir >= 0 ? 1 : -1;
    }

    // Inject localized velocity wake when mouse/touch swipes across canvas
    injectWake(x, y, vx, vy) {
      const speed = Math.hypot(vx, vy);
      if (speed < 18) return;
      const clampedVx = clamp(vx, -520, 520);
      const clampedVy = clamp(vy, -520, 520);
      this.vortices.push({
        x,
        y,
        vx: clampedVx * 0.42,
        vy: clampedVy * 0.42,
        swirl: (clampedVx >= 0 ? 1 : -1) * Math.min(180, speed * 0.35),
        radius: clamp(75 + speed * 0.14, 75, 165),
        life: 1.0,
        decay: 1.55
      });
      if (this.vortices.length > 18) {
        this.vortices.shift();
      }
    }

    update(dt) {
      if (this.gustEnergy > 0) {
        this.gustEnergy = Math.max(0, this.gustEnergy - dt * 0.55);
      }
      for (let i = this.vortices.length - 1; i >= 0; i--) {
        const v = this.vortices[i];
        v.x += v.vx * dt * 0.35;
        v.y += v.vy * dt * 0.35;
        v.life -= v.decay * dt;
        if (v.life <= 0) {
          this.vortices.splice(i, 1);
        }
      }
    }

    // Returns { wx, wy } velocity in px/sec at world (x, y)
    sample(x, y, time) {
      // Level 0 = calm idle air: snow falls softly straight down until user swipes/blows!
      const baseTable = [0, 18, 62, 135];
      const turbTable = [2, 12, 34, 68];
      const baseWind = baseTable[this.strengthLevel] || 0;
      const turb = turbTable[this.strengthLevel] || 2;

      const nx = x * 0.0042;
      const ny = y * 0.0042;
      const eddyX =
        Math.sin(ny * 2.1 + time * 0.75) * Math.cos(nx * 1.4 - time * 0.45) * turb +
        Math.sin(nx * 3.7 + ny * 2.8 + time * 1.3) * (turb * 0.3);
      const eddyY =
        Math.cos(nx * 2.3 + time * 0.65) * Math.sin(ny * 1.6 + time * 0.5) * (turb * 0.42);

      const autoGust =
        this.strengthLevel >= 1
          ? Math.pow(0.5 + 0.5 * Math.sin(time * 0.48 + y * 0.0018), 3) * (baseWind * 0.75)
          : 0;
      const manualGust = this.gustEnergy * this.gustDir * 220 * Math.sin(this.gustEnergy * Math.PI);

      let wx = baseWind + autoGust + manualGust + eddyX;
      let wy = eddyY;

      // Interactive touch/mouse swipe wake vortices!
      for (let i = 0; i < this.vortices.length; i++) {
        const v = this.vortices[i];
        const dx = x - v.x;
        const dy = y - v.y;
        const d2 = dx * dx + dy * dy;
        const r2 = v.radius * v.radius;
        if (d2 < r2 && d2 > 1) {
          const d = Math.sqrt(d2);
          const falloff = (1 - d / v.radius) * v.life;
          const falloffSq = falloff * falloff;
          const tx = -dy / d;
          const ty = dx / d;
          wx += (v.vx + tx * v.swirl * 0.55) * falloffSq;
          wy += (v.vy + ty * v.swirl * 0.55) * falloffSq;
        }
      }

      return { wx, wy };
    }
  }

  // ==================== 2. VERLET SOFT-BODY CATENARY STRANDS ====================
  class VerletStrand {
    constructor(nodeCount, sagFactor = 1.12) {
      this.nodeCount = nodeCount;
      this.sagFactor = sagFactor;
      this.nodes = [];
      this.restLen = 10;
      this.initialized = false;
    }

    initBetween(x0, y0, x1, y1) {
      this.nodes = [];
      const dist = Math.hypot(x1 - x0, y1 - y0);
      this.restLen = (dist * this.sagFactor) / (this.nodeCount - 1);
      const drop = dist * 0.16;
      for (let i = 0; i < this.nodeCount; i++) {
        const t = i / (this.nodeCount - 1);
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * drop;
        this.nodes.push({
          x,
          y,
          oldX: x,
          oldY: y,
          pinned: i === 0 || i === this.nodeCount - 1
        });
      }
      this.initialized = true;
    }

    update(dt, x0, y0, x1, y1, windField, time) {
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (!this.initialized || Math.abs(dist * this.sagFactor - this.restLen * (this.nodeCount - 1)) > dist * 0.35) {
        this.initBetween(x0, y0, x1, y1);
      } else {
        this.restLen = (dist * this.sagFactor) / (this.nodeCount - 1);
      }

      const subDt = Math.min(dt, 0.022);
      const dtSq = subDt * subDt;
      const gravity = 820;
      const damping = 0.955;

      // Pin endpoints to moving tree boughs
      const first = this.nodes[0];
      const last = this.nodes[this.nodes.length - 1];
      first.x = x0;
      first.y = y0;
      last.x = x1;
      last.y = y1;

      // Verlet integration for inner nodes
      for (let i = 1; i < this.nodes.length - 1; i++) {
        const n = this.nodes[i];
        const vx = (n.x - n.oldX) * damping;
        const vy = (n.y - n.oldY) * damping;
        n.oldX = n.x;
        n.oldY = n.y;

        const wind = windField.sample(n.x, n.y, time);
        const ax = wind.wx * 3.1;
        const ay = gravity + wind.wy * 2.2;

        n.x += vx + ax * dtSq;
        n.y += vy + ay * dtSq;
      }

      // Distance constraint relaxation (5 iterations for crisp non-stretchy catenary)
      for (let iter = 0; iter < 5; iter++) {
        first.x = x0;
        first.y = y0;
        last.x = x1;
        last.y = y1;

        for (let i = 0; i < this.nodes.length - 1; i++) {
          const a = this.nodes[i];
          const b = this.nodes[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.0001;
          const diff = (this.restLen - d) / d;

          if (!a.pinned && !b.pinned) {
            a.x -= dx * diff * 0.5;
            a.y -= dy * diff * 0.5;
            b.x += dx * diff * 0.5;
            b.y += dy * diff * 0.5;
          } else if (a.pinned && !b.pinned) {
            b.x += dx * diff;
            b.y += dy * diff;
          } else if (!a.pinned && b.pinned) {
            a.x -= dx * diff;
            a.y -= dy * diff;
          }
        }
      }
    }

    // Evaluate smooth interpolated point along Verlet chain at t in [0, 1]
    sampleAt(t) {
      if (!this.nodes.length) return { x: 0, y: 0 };
      const scaled = clamp(t, 0, 1) * (this.nodes.length - 1);
      const idx = Math.floor(scaled);
      const frac = scaled - idx;
      const a = this.nodes[idx];
      const b = this.nodes[Math.min(this.nodes.length - 1, idx + 1)];
      return {
        x: a.x + (b.x - a.x) * frac,
        y: a.y + (b.y - a.y) * frac
      };
    }

    applyImpulse(impulseX, impulseY) {
      for (let i = 1; i < this.nodes.length - 1; i++) {
        const n = this.nodes[i];
        n.oldX -= impulseX * (0.6 + Math.random() * 0.6);
        n.oldY -= impulseY * (0.4 + Math.random() * 0.6);
      }
    }
  }

  // ==================== 3. AERODYNAMIC SNOW & SURFACE DEPOSITION ====================
  class SnowPhysics {
    constructor(count = 155) {
      this.flakes = [];
      this.settled = []; // Live crystal flakes temporarily resting on tree boughs & ground!
      this.maxSettled = 52;
      this.count = count;
      this.initializedSize = false;
      for (let i = 0; i < count; i++) {
        this.flakes.push(this.createFlake(i, true));
      }
    }

    createFlake(i, randomY = false) {
      const depth = 0.35 + Math.random() * 0.92;
      return {
        x: Math.random() * 1200,
        y: randomY ? Math.random() * 800 : -24 - Math.random() * 60,
        vx: (Math.random() - 0.5) * 18,
        vy: 26 + depth * 52,
        depth,
        size: 7 + depth * 15,
        mass: 0.6 + depth * 0.9,
        drag: 1.85 + (1 - depth) * 1.1,
        angle: Math.random() * Math.PI * 2,
        angularVel: (Math.random() - 0.5) * 1.4,
        flutterPhase: Math.random() * Math.PI * 2,
        flutterFreq: 1.6 + Math.random() * 1.8,
        spriteIdx: i % 6,
        alpha: 0.32 + depth * 0.54
      };
    }

    ensureViewport(w, h) {
      if (!this.initializedSize && w > 0 && h > 0) {
        for (const f of this.flakes) {
          f.x = Math.random() * w;
          f.y = Math.random() * h;
        }
        this.initializedSize = true;
      }
    }

    update(dt, w, h, snowLevel, windField, metrics, treeStyle, time, getTreeSwayAt) {
      if (w <= 0 || h <= 0) return;
      this.ensureViewport(w, h);
      if (snowLevel <= 0) {
        this.settled.length = 0;
        return;
      }

      const activeCount = snowLevel === 1 ? 42 : snowLevel === 2 ? 96 : this.flakes.length;
      const speedMul = snowLevel === 3 ? 1.25 : snowLevel === 2 ? 1.0 : 0.85;

      for (let i = 0; i < activeCount; i++) {
        const f = this.flakes[i];
        const wind = windField.sample(f.x, f.y, time);

        // Gentle, serene winter snowfall when idle; accelerates naturally under swipe/wind!
        const flutter = Math.sin(time * (f.flutterFreq * 0.65) + f.flutterPhase) * (6 + f.depth * 6);
        const targetVx = (wind.wx * (0.55 + f.depth * 0.7) + flutter) * speedMul;
        const targetVy = (18 + f.depth * 32 + wind.wy * 0.4) * speedMul;

        const dragLerp = Math.min(1, dt * f.drag);
        f.vx += (targetVx - f.vx) * dragLerp;
        f.vy += (targetVy - f.vy) * dragLerp;

        f.x += f.vx * dt;
        f.y += f.vy * dt;

        // Gentle leisurely crystal rotation when calm, faster spin in gusts
        const targetAngVel = clamp(f.vx * 0.014 + (f.spriteIdx % 2 === 0 ? 0.35 : -0.35), -3.5, 3.5);
        f.angularVel += (targetAngVel - f.angularVel) * Math.min(1, dt * 2.5);
        f.angle += f.angularVel * dt;

        // Surface collision check: settle gently onto tree boughs!
        if (
          metrics &&
          treeStyle !== 'goldwire' &&
          f.depth > 0.6 &&
          this.settled.length < this.maxSettled &&
          Math.random() < dt * 0.45
        ) {
          const ny = (f.y - metrics.topY) / metrics.treeH;
          if (ny > 0.1 && ny < 0.93) {
            const swayX = getTreeSwayAt(ny, time);
            const hw = XmasStudio.catalog.getTreeHalfWidth(ny, treeStyle) * metrics.treeH * 0.92;
            const dx = f.x - (metrics.cx + swayX);
            if (Math.abs(dx) < hw) {
              // Stick crystal onto branch!
              this.settled.push({
                nx: dx / metrics.treeH,
                ny,
                size: f.size * 0.72,
                spriteIdx: f.spriteIdx,
                angle: f.angle,
                life: 1.0,
                maxLife: 9 + Math.random() * 10,
                twinklePhase: Math.random() * Math.PI * 2
              });
              // Respawn this falling flake at top
              f.y = -20 - Math.random() * 40;
              f.x = Math.random() * w;
              continue;
            }
          }
        }

        // Wrap around viewport
        if (f.y > h + 28) {
          f.y = -24 - Math.random() * 35;
          f.x = Math.random() * (w + 160) - 80;
          f.vy = 26 + f.depth * 45;
        }
        if (f.x < -90) f.x = w + 70;
        if (f.x > w + 90) f.x = -70;
      }

      // Update settled snow crystals on branches (glint, melt, or blow off under strong wind!)
      for (let i = this.settled.length - 1; i >= 0; i--) {
        const s = this.settled[i];
        s.life -= dt / s.maxLife;
        if (metrics) {
          const swayX = getTreeSwayAt(s.ny, time);
          const sx = metrics.cx + swayX + s.nx * metrics.treeH;
          const sy = metrics.topY + s.ny * metrics.treeH;
          const wSample = windField.sample(sx, sy, time);
          // High wind or swipe wake blows settled crystal off the branch!
          if (Math.hypot(wSample.wx, wSample.wy) > 155) {
            this.settled.splice(i, 1);
            if (this.onDetachCallback) {
              this.onDetachCallback(sx, sy, wSample.wx * 0.7, wSample.wy * 0.5 - 15, s.size, s.spriteIdx);
            }
            continue;
          }
        }
        if (s.life <= 0) {
          this.settled.splice(i, 1);
        }
      }
    }

    detachAllSettled(metrics, time, getTreeSwayAt, callback) {
      if (!metrics) return;
      for (const s of this.settled) {
        const swayX = getTreeSwayAt(s.ny, time);
        const sx = metrics.cx + swayX + s.nx * metrics.treeH;
        const sy = metrics.topY + s.ny * metrics.treeH;
        callback(sx, sy, (Math.random() - 0.5) * 110, 10 + Math.random() * 70, s.size * 1.15, s.spriteIdx);
      }
      this.settled.length = 0;
    }
  }

  // ==================== 4. THERMAL PLUME & BUOYANCY FLUID SYSTEM ====================
  class ThermalSystem {
    constructor() {
      // Chimney smoke puffs with temperature & eddy diffusion
      this.smokePuffs = [];
      this.smokeEmitAccum = 0;

      // Buoyant fireplace embers
      this.embers = Array.from({ length: 28 }, () => ({
        rx: Math.random(),
        ry: Math.random(),
        vx: 0,
        vy: -45 - Math.random() * 55,
        temp: 0.4 + Math.random() * 0.6,
        size: 1.3 + Math.random() * 2.3,
        phase: Math.random() * Math.PI * 2
      }));

      // Buoyant heated wish lanterns (pastel dusk)
      this.lanterns = Array.from({ length: 16 }, () => ({
        x: Math.random(),
        y: 0.15 + Math.random() * 0.85,
        vx: 0,
        vy: -14 - Math.random() * 14,
        scale: 0.55 + Math.random() * 0.85,
        tilt: 0,
        phase: Math.random() * Math.PI * 2
      }));

      // Hanging fireplace mantle stockings pendulum state
      this.stockingAngles = [0, 0, 0];
      this.stockingVels = [0, 0, 0];
    }

    update(dt, w, h, bgId, windField, chimneyAnchors, time) {
      if (w <= 0 || h <= 0) return;

      // A. Village chimney thermal smoke plumes
      if (bgId === 'starry' && chimneyAnchors && chimneyAnchors.length) {
        this.smokeEmitAccum += dt;
        if (this.smokeEmitAccum >= 0.22) {
          this.smokeEmitAccum = 0;
          for (const ch of chimneyAnchors) {
            this.smokePuffs.push({
              x: ch.x + (Math.random() - 0.5) * 3,
              y: ch.y,
              vx: (Math.random() - 0.5) * 8,
              vy: -24 - Math.random() * 12,
              radius: 3.5 * ch.s,
              temp: 1.0,
              life: 1.0,
              decay: 0.22 + Math.random() * 0.08,
              scale: ch.s
            });
          }
        }
        for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
          const p = this.smokePuffs[i];
          const wind = windField.sample(p.x, p.y, time);
          // Buoyancy slows as smoke cools; wind bends plume smoothly
          p.temp = Math.max(0.15, p.temp - dt * 0.22);
          const buoyAy = -28 * p.temp;
          p.vx += (wind.wx * 0.55 - p.vx) * Math.min(1, dt * 1.9);
          p.vy += (buoyAy + wind.wy * 0.25 - p.vy * 0.35) * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.radius += (8.5 + (1 - p.temp) * 6) * p.scale * dt;
          p.life -= p.decay * dt;
          if (p.life <= 0) this.smokePuffs.splice(i, 1);
        }
        if (this.smokePuffs.length > 90) {
          this.smokePuffs.splice(0, this.smokePuffs.length - 90);
        }
      }

      // B. Fireplace buoyant embers & mantle stockings updraft sway
      if (bgId === 'cabin') {
        const roomWind = windField.sample(w * 0.85, h * 0.65, time);
        for (const em of this.embers) {
          const turbX = Math.sin(time * 5.2 + em.phase) * 28 + roomWind.wx * 0.25;
          em.rx += (turbX / Math.max(200, w)) * dt * 2.2;
          em.ry += (em.vy / Math.max(180, h)) * dt * 1.45;
          em.temp = clamp(em.ry, 0.1, 1);
          if (em.ry < 0 || em.rx < -0.1 || em.rx > 1.1) {
            em.ry = 0.95 + Math.random() * 0.05;
            em.rx = 0.18 + Math.random() * 0.64;
            em.vy = -45 - Math.random() * 65;
          }
        }

        // Mantle stockings gentle thermal updraft pendulum
        for (let i = 0; i < 3; i++) {
          const updraft = Math.sin(time * 2.4 + i * 1.5) * 0.35 + roomWind.wx * 0.004;
          const acc = -18 * this.stockingAngles[i] - 3.2 * this.stockingVels[i] + updraft;
          this.stockingVels[i] += acc * dt;
          this.stockingAngles[i] = clamp(this.stockingAngles[i] + this.stockingVels[i] * dt, -0.45, 0.45);
        }
      }

      // C. Pastel dusk floating hot-air wish lanterns
      if (bgId === 'pastel_dusk') {
        for (const l of this.lanterns) {
          const lx = l.x * w;
          const ly = l.y * h;
          const wind = windField.sample(lx, ly, time);
          const targetVx = wind.wx * 0.38 + Math.sin(time * 0.7 + l.phase) * 14;
          const targetVy = -14 * l.scale - 8 + wind.wy * 0.22;
          l.vx += (targetVx - l.vx) * Math.min(1, dt * 2.2);
          l.vy += (targetVy - l.vy) * Math.min(1, dt * 2.2);

          l.x += (l.vx * dt) / w;
          l.y += (l.vy * dt) / h;

          // Physical tilt in response to horizontal wind velocity
          const targetTilt = clamp(l.vx * 0.0045, -0.35, 0.35);
          l.tilt += (targetTilt - l.tilt) * Math.min(1, dt * 4);

          if (l.y < -0.09) {
            l.y = 0.92 + Math.random() * 0.12;
            l.x = 0.05 + Math.random() * 0.9;
          }
          if (l.x < -0.06) l.x = 1.05;
          if (l.x > 1.06) l.x = -0.05;
        }
      }
    }
  }

  XmasStudio.physics = {
    WindField,
    VerletStrand,
    SnowPhysics,
    ThermalSystem
  };
})(window);
