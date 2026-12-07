/**
 * Fixed-timestep requestAnimationFrame loop with accumulator and pause control.
 */
export class GameLoop {
  constructor({ fixedDt = 1 / 120, maxFrameDt = 0.05, onUpdate, onRender }) {
    this.fixedDt = fixedDt;
    this.maxFrameDt = maxFrameDt;
    this.onUpdate = onUpdate;
    this.onRender = onRender;

    this._running = false;
    this._rafId = null;
    this._lastTime = 0;
    this._accum = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._lastTime = performance.now();
    this._accum = 0;
    this._rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _tick(now) {
    if (!this._running) return;
    let frameDt = (now - this._lastTime) / 1000;
    this._lastTime = now;
    if (frameDt > this.maxFrameDt) frameDt = this.maxFrameDt;
    if (frameDt < 0) frameDt = 0;

    this._accum += frameDt;
    let steps = 0;
    while (this._accum >= this.fixedDt && steps < 8) {
      this.onUpdate(this.fixedDt);
      this._accum -= this.fixedDt;
      steps++;
    }

    const alpha = this._accum / this.fixedDt;
    this.onRender(frameDt, alpha);
    this._rafId = requestAnimationFrame(this._tick);
  }
}
