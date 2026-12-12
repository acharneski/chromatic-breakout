import { DANGER_LINE_Y, WORLD_WIDTH } from './entities.js';

/**
 * Space Invaders-inspired Advancing Block Formation controller.
 *
 * Supports:
 *  - mode: 'none' | 'creep' | 'step'
 *  - smooth downward creep or rhythmic step-descents
 *  - optional horizontal sinusoidal sway
 *  - normalized dangerLevel [0..1] based on lowest destructible brick proximity
 *  - breach detection + shockwave pushback recovery
 */
export class FormationController {
  constructor() {
    this.config = { mode: 'none' };
    this.offsetY = 0;
    this.offsetX = 0;
    this.time = 0;
    this.stepTimer = 0;
    this.dangerLevel = 0;
    this.lastStepFlash = 0;
    this.speedScale = 1;
  }

  configure(config = { mode: 'none' }, { speedScale = 1 } = {}) {
    this.config = config || { mode: 'none' };
    this.offsetY = 0;
    this.offsetX = 0;
    this.time = 0;
    this.stepTimer = 0;
    this.dangerLevel = 0;
    this.lastStepFlash = 0;
    this.speedScale = Number.isFinite(speedScale) && speedScale > 0 ? speedScale : 1;
  }

  setSpeedScale(scale) {
    if (Number.isFinite(scale) && scale > 0) {
      this.speedScale = scale;
    }
  }

  /**
   * Update formation positions, returning events: { stepped: boolean, breached: boolean }.
   */
  update(dt, bricks, timeScale = 1) {
    const scaledDt = dt * timeScale;
    this.time += scaledDt;
    this.lastStepFlash = Math.max(0, this.lastStepFlash - dt * 2.5);

    const mode = this.config.mode || 'none';
    let stepped = false;

    if (mode === 'creep') {
      const speed = (this.config.speed || 10) * this.speedScale;
      this.offsetY += speed * scaledDt;
    } else if (mode === 'step') {
      const interval = Math.max(1.2, (this.config.stepInterval || 3.2) / this.speedScale);
      const stepSize = this.config.stepSize || 22;
      this.stepTimer += scaledDt;
      if (this.stepTimer >= interval) {
        this.stepTimer -= interval;
        this.offsetY += stepSize;
        this.lastStepFlash = 1.0;
        stepped = true;
      }
    }

    // Horizontal sway (clamped so bricks never leave playfield)
    const swayAmp = this.config.swayAmplitude || 0;
    const swaySpeed = this.config.swaySpeed || 0.7;
    if (swayAmp > 0) {
      this.offsetX = Math.sin(this.time * swaySpeed) * swayAmp;
    } else {
      this.offsetX = 0;
    }

    // Apply offsets and measure lowest destructible brick
    let lowestY = 0;
    let hasDestructible = false;
    for (const b of bricks) {
      if (!b.alive) continue;
      if (b.type === 'bumper') {
        // Bumpers stay anchored or sway gently without advancing into paddle
        b.x = b.baseX + this.offsetX * 0.5;
        b.y = b.baseY;
        continue;
      }
      hasDestructible = true;
      b.x = Math.max(8, Math.min(WORLD_WIDTH - b.w - 8, b.baseX + this.offsetX));
      b.y = b.baseY + this.offsetY;
      const bottom = b.y + b.h;
      if (bottom > lowestY) lowestY = bottom;
    }

    if (!hasDestructible) {
      this.dangerLevel = 0;
      return { stepped, breached: false };
    }

    // Danger ramps up smoothly as lowest brick travels from y=440 toward DANGER_LINE_Y
    const warnStart = 440;
    this.dangerLevel = Math.max(
      0,
      Math.min(1, (lowestY - warnStart) / (DANGER_LINE_Y - warnStart))
    );

    const breached = lowestY >= DANGER_LINE_Y;
    return { stepped, breached };
  }

  /**
   * Push formation back up after a danger-line breach so the player has room to recover.
   */
  pushBack(bricks, amount = 110) {
    this.offsetY = Math.max(0, this.offsetY - amount);
    for (const b of bricks) {
      if (!b.alive || b.type === 'bumper') continue;
      b.y = b.baseY + this.offsetY;
    }
    this.dangerLevel = Math.max(0, this.dangerLevel - 0.45);
  }

  isAdvancing() {
    return this.config.mode && this.config.mode !== 'none';
  }

  getLabel() {
    if (this.config.mode === 'step') return 'INVADER MARCH';
    if (this.config.mode === 'creep') return 'ADVANCING';
    return 'STATIC GRID';
  }
}
