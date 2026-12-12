/**
 * Pluggable Gravity Field Engine.
 *
 * Supported field types:
 *  - none:     Classic zero-G Breakout
 *  - uniform:  Constant acceleration vector (gx, gy)
 *  - wells:    Point-mass attractors (strength > 0) and repulsors (strength < 0)
 *  - vortex:   Tangential swirl around a center point
 *  - tidal:    Sinusoidally rotating / oscillating vector field
 *  - reactive: Uniform or well field that flips polarity on Prism brick breaks
 */

export class GravityField {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.config = { type: 'none' };
    this.time = 0;
    this.polarity = 1;
    this.dampenerTimer = 0;
    this.strengthScale = 1;
    this.wells = [];
  }

  configure(config = { type: 'none' }, { strengthScale = 1 } = {}) {
    this.config = config || { type: 'none' };
    this.time = 0;
    this.polarity = 1;
    this.dampenerTimer = 0;
    this.strengthScale = Number.isFinite(strengthScale) ? strengthScale : 1;
    this.wells = (this.config.wells || []).map((w) => ({
      x: w.x * this.width,
      y: w.y * this.height,
      baseX: w.x * this.width,
      baseY: w.y * this.height,
      strength: w.strength,
      radius: w.radius || 220,
      orbitRadius: w.orbitRadius || 0,
      orbitSpeed: w.orbitSpeed || 0,
      phase: w.phase || 0,
    }));
  }

  activateDampener(duration = 10) {
    this.dampenerTimer = Math.max(this.dampenerTimer, duration);
  }

  flipPolarity() {
    this.polarity *= -1;
  }

  setStrengthScale(scale) {
    if (Number.isFinite(scale) && scale > 0) {
      this.strengthScale = scale;
    }
  }

  update(dt) {
    this.time += dt;
    if (this.dampenerTimer > 0) {
      this.dampenerTimer = Math.max(0, this.dampenerTimer - dt);
    }

    for (const w of this.wells) {
      if (w.orbitRadius > 0) {
        const ang = this.time * w.orbitSpeed + w.phase;
        w.x = w.baseX + Math.cos(ang) * w.orbitRadius;
        w.y = w.baseY + Math.sin(ang) * w.orbitRadius * 0.55;
      }
    }
  }

  isActive() {
    return this.config.type !== 'none' && this.dampenerTimer <= 0;
  }

  /**
   * Evaluate acceleration vector { ax, ay } at world position (x, y).
   */
  sample(x, y) {
    if (!this.isActive()) return { ax: 0, ay: 0 };

    const type = this.config.type;
    const pol = this.polarity;
    let ax = 0;
    let ay = 0;

    if (type === 'uniform' || type === 'reactive') {
      ax += (this.config.gx || 0) * pol;
      ay += (this.config.gy || 0) * pol;
    }

    if (type === 'tidal' || this.config.tidalStrength) {
      const mag = (this.config.strength ?? this.config.tidalStrength ?? 220) * pol;
      const period = this.config.period || 6.0;
      const angle = (this.time / period) * Math.PI * 2;
      ax += Math.cos(angle) * mag * 0.85;
      ay += Math.sin(angle) * mag;
    }

    if (type === 'vortex') {
      const cx = (this.config.cx ?? 0.5) * this.width;
      const cy = (this.config.cy ?? 0.45) * this.height;
      const dx = x - cx;
      const dy = y - cy;
      const distSq = dx * dx + dy * dy + 6400;
      const dist = Math.sqrt(distSq);
      const strength = (this.config.strength || 360) * pol;
      // Tangential swirl + gentle inward pull
      const falloff = Math.min(1, 260 / dist);
      ax += (-dy / dist) * strength * falloff - (dx / dist) * strength * 0.16 * falloff;
      ay += (dx / dist) * strength * falloff - (dy / dist) * strength * 0.16 * falloff;
    }

    if (this.wells.length > 0) {
      for (const w of this.wells) {
        const dx = w.x - x;
        const dy = w.y - y;
        const distSq = dx * dx + dy * dy;
        const softSq = distSq + 6400; // Softening prevents extreme slingshot spikes
        const dist = Math.sqrt(softSq);
        const force = (w.strength * pol * 9500000) / softSq;
        const clamped = Math.max(-760, Math.min(760, force));
        ax += (dx / dist) * clamped;
        ay += (dy / dist) * clamped;
      }
    }

    return { ax: ax * this.strengthScale, ay: ay * this.strengthScale };
  }

  /**
   * Compute normalized proximity [0..1] of a ball to the nearest active gravity well
   * (used to modulate Tartlet's sustained gravity-well hum).
   */
  nearestWellInfluence(balls) {
    if (!this.isActive() || this.wells.length === 0 || balls.length === 0) {
      return { influence: 0, speedNorm: 0 };
    }
    let maxInf = 0;
    let maxSpd = 0;
    for (const ball of balls) {
      if (ball.stuck) continue;
      const spd = Math.hypot(ball.vx, ball.vy);
      for (const w of this.wells) {
        const d = Math.hypot(ball.x - w.x, ball.y - w.y);
        const inf = Math.max(0, 1 - d / (w.radius * 1.4));
        if (inf > maxInf) {
          maxInf = inf;
          maxSpd = Math.min(1, spd / 720);
        }
      }
    }
    return { influence: maxInf, speedNorm: maxSpd };
  }

  getLabel() {
    if (this.dampenerTimer > 0) return `ZERO-G (${Math.ceil(this.dampenerTimer)}s)`;
    switch (this.config.type) {
      case 'uniform':
        return this.polarity > 0 ? 'GRAVITY ↓' : 'GRAVITY ↑';
      case 'wells':
        return this.wells.length > 1 ? 'TWIN WELLS' : 'SINGULARITY';
      case 'vortex':
        return 'VORTEX';
      case 'tidal':
        return 'TIDAL FIELD';
      case 'reactive':
        return this.polarity > 0 ? 'REACTIVE ↓' : 'REACTIVE ↑';
      default:
        return 'ZERO-G';
    }
  }
}
