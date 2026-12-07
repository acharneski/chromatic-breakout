/**
 * Horizontal Boundary Controller:
 *  - 'bounce': classic solid reflective side walls
 *  - 'wrap':   toroidal horizontal wrap-around with seamless ghost rendering
 *  - 'phased': alternates between bounce and wrap on a timer (with telegraph warning)
 */

export class BoundarySystem {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.mode = 'bounce'; // 'bounce' | 'wrap' | 'phased'
    this.phaseInterval = 7.5;
    this.phaseTimer = 0;
    this.phasedIsWrap = false;
    this.topInset = 0;
  }

  configure(config = { mode: 'bounce' }) {
    if (typeof config === 'string') {
      this.mode = config;
      this.phaseInterval = 7.5;
    } else {
      this.mode = config.mode || 'bounce';
      this.phaseInterval = config.phaseInterval || 7.5;
    }
    this.phaseTimer = 0;
    this.phasedIsWrap = false;
  }

  update(dt) {
    if (this.mode !== 'phased') return;
    this.phaseTimer += dt;
    if (this.phaseTimer >= this.phaseInterval) {
      this.phaseTimer -= this.phaseInterval;
      this.phasedIsWrap = !this.phasedIsWrap;
    }
  }

  isWrapActive() {
    if (this.mode === 'wrap') return true;
    if (this.mode === 'phased') return this.phasedIsWrap;
    return false;
  }

  /**
   * Returns 0..1 telegraph urgency when a phased wall is about to flip (< 1.8s left).
   */
  getPhaseWarning() {
    if (this.mode !== 'phased') return 0;
    const remaining = this.phaseInterval - this.phaseTimer;
    if (remaining > 1.8) return 0;
    return 1 - remaining / 1.8;
  }

  /**
   * Apply top and left/right boundary behavior to a ball.
   * Returns an event object `{ type: 'wall' | 'wrap', side: 'left' | 'right' | 'top' }` or null.
   */
  resolveBall(ball) {
    let event = null;

    // Top wall always bounces
    if (ball.y - ball.radius < this.topInset) {
      ball.y = this.topInset + ball.radius;
      if (ball.vy < 0) ball.vy = -ball.vy;
      event = { type: 'wall', side: 'top' };
    }

    if (this.isWrapActive()) {
      if (ball.x < 0) {
        ball.x += this.width;
        event = { type: 'wrap', side: 'left' };
      } else if (ball.x > this.width) {
        ball.x -= this.width;
        event = { type: 'wrap', side: 'right' };
      }
    } else {
      if (ball.x - ball.radius < 0) {
        ball.x = ball.radius;
        if (ball.vx < 0) ball.vx = -ball.vx;
        event = { type: 'wall', side: 'left' };
      } else if (ball.x + ball.radius > this.width) {
        ball.x = this.width - ball.radius;
        if (ball.vx > 0) ball.vx = -ball.vx;
        event = { type: 'wall', side: 'right' };
      }
    }

    return event;
  }

  getLabel() {
    if (this.mode === 'wrap') return 'WRAP WALLS';
    if (this.mode === 'phased') {
      return this.phasedIsWrap ? 'PHASE: WRAP' : 'PHASE: BOUNCE';
    }
    return 'BOUNCE WALLS';
  }
}
