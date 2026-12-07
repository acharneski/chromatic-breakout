/**
 * Visual effects manager: particles, shockwave rings, floating score popups, and screen shake.
 * All colors reference ChromaticGraph token keys (zero hardcoded literals).
 */

export class EffectsManager {
  constructor() {
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
    this.reducedMotion = false;
  }

  clear() {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.popups.length = 0;
    this.shakeTime = 0;
    this.shakeMagnitude = 0;
  }

  addShake(magnitude = 6, duration = 0.16) {
    if (this.reducedMotion) return;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  spawnBurst(x, y, token = 'accent', count = 14, speed = 220) {
    const n = this.reducedMotion ? Math.max(3, Math.floor(count * 0.3)) : count;
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: 2.5 + Math.random() * 3.5,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        token,
      });
    }
  }

  spawnShockwave(x, y, token = 'brand', maxRadius = 110, duration = 0.4) {
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius,
      life: duration,
      maxLife: duration,
      token,
    });
  }

  spawnPopup(x, y, text, token = 'text') {
    this.popups.push({
      x,
      y,
      vy: -56,
      text,
      life: 0.85,
      maxLife: 0.85,
      token,
    });
  }

  update(dt) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeMagnitude = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      s.radius = 8 + (s.maxRadius - 8) * (1 - Math.pow(1 - progress, 3));
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 0.95;
    }
  }

  getShakeOffset() {
    if (this.shakeTime <= 0 || this.reducedMotion) return { x: 0, y: 0 };
    const mag = this.shakeMagnitude * (this.shakeTime / 0.18);
    return {
      x: (Math.random() - 0.5) * 2 * mag,
      y: (Math.random() - 0.5) * 2 * mag,
    };
  }
}
