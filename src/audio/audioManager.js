import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';

/**
 * Coordinates the adaptive Tartlet soundtrack (`<tartlet-player>`) and procedural SfxEngine.
 * Strictly defers Web Audio startup until the first user gesture.
 */

export class AudioManager {
  constructor(playerElement) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine(playerElement);
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this._sourceLoaded = false;
    this._paramAccum = 0;

    // Smoothed soundtrack parameters
    this._cutoff = 1200;
    this._energy = 0.45;
    this._space = 0.28;
    this._tension = 0.2;
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
    } catch (err) {
      console.warn('Could not load Tartlet soundtrack:', err);
    }
  }

  /**
   * Call inside a user gesture (click, pointerdown, keydown) to unlock Web Audio.
   */
  async unlockAndStartMusic() {
    await this.sfx.unlock();
    this.unlocked = true;
    if (!this._sourceLoaded) {
      await this.loadSoundtrack();
    }
    if (!this.muted && this.musicEnabled && this.player && !this.player.playing) {
      try {
        await this.player.play();
      } catch (err) {
        console.warn('Tartlet player play() deferred:', err);
      }
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.sfx.setMuted(this.muted);
    if (!this.player) return;
    if (this.muted) {
      if (this.player.playing) this.player.stop();
    } else if (this.unlocked && this.musicEnabled && !this.player.playing) {
      this.player.play().catch(() => {});
    }
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (!this.player) return;
    if (!this.musicEnabled && this.player.playing) {
      this.player.stop();
    } else if (this.musicEnabled && !this.muted && this.unlocked && !this.player.playing) {
      this.player.play().catch(() => {});
    }
  }

  /**
   * Continuously steer Tartlet soundtrack `param(...)` values and sustained SFX
   * from live gameplay telemetry.
   */
  update(dt, { combo = 0, danger = 0, slowMo = false, wrapActive = false, gravityInfo = null }) {
    if (!this.unlocked || this.muted) return;

    // Continuous gravity well hum
    if (gravityInfo) {
      this.sfx.updateGravityHum(gravityInfo.influence, gravityInfo.speedNorm);
    } else {
      this.sfx.stopGravityHum();
    }

    // Smooth soundtrack parameters at ~12Hz to avoid excessive scheduler updates
    this._paramAccum += dt;
    if (this._paramAccum < 0.085 || !this.player || !this.player.playing) return;
    this._paramAccum = 0;

    const targetCutoff = slowMo
      ? 680
      : Math.min(4000, 1050 + combo * 210 + danger * 850);
    const targetEnergy = Math.min(0.92, 0.32 + combo * 0.045 + danger * 0.25);
    const targetSpace = slowMo
      ? 0.68
      : wrapActive
        ? 0.48
        : 0.22 + (gravityInfo ? gravityInfo.influence * 0.35 : 0);
    const targetTension = Math.max(0.12, Math.min(0.88, 0.14 + danger * 0.72));

    const k = 0.25;
    this._cutoff += (targetCutoff - this._cutoff) * k;
    this._energy += (targetEnergy - this._energy) * k;
    this._space += (targetSpace - this._space) * k;
    this._tension += (targetTension - this._tension) * k;

    this.player.setParams({
      cutoff: Math.round(this._cutoff),
      energy: Number(this._energy.toFixed(3)),
      space: Number(this._space.toFixed(3)),
      tension: Number(this._tension.toFixed(3)),
    });
  }
}
