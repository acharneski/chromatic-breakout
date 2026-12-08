import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { SfxEngine } from './sfxEngine.js';

/**
 * Coordinates the adaptive Tartlet soundtrack (`<tartlet-player>`) and procedural SfxEngine.
 * Strictly defers Web Audio startup until the first user gesture.
 *
 * Performance safeguards:
 *  - Batches & debounces `player.setParams()` (~200ms continuous cadence, 60ms min debounce
 *    floor for discrete powerup/multiball transitions)
 *  - Quantizes and diffs every parameter against the last sent snapshot, sending only
 *    changed keys and skipping worker IPC completely when nothing meaningfully changed
 *  - Throttles continuous gravity-well voice modulation to ~10Hz with deadband
 */

export const BALL_VOICES = [
  'Crystal Glass',
  'Woody Marimba',
  'Chiptune Pulse',
  'Overdriven Reed',
];

const PARAM_BATCH_INTERVAL = 0.2; // 5Hz steady-state batching
const PARAM_URGENT_DEBOUNCE = 0.06; // Min debounce floor for discrete state changes
const GRAVITY_UPDATE_INTERVAL = 0.1; // 10Hz gravity hum updates

function quantize(val, step) {
  return Math.round(val / step) * step;
}

export class AudioManager {
  constructor(playerElement) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine(playerElement);
    this.unlocked = false;
    this.muted = false;
    this.musicEnabled = true;
    this._sourceLoaded = false;

    // Batch / debounce timers
    this._paramAccum = 0;
    this._urgentDirty = false;
    this._gravityAccum = 0;
    this._lastGravityInfluence = -1;
    this._lastGravitySpeed = -1;

    // Rotating base voice for the foreground ball track
    this._ballVoiceIndex = 0;
    this._powerupBurst = 0;
    this._lastParams = null;
    this._sentParams = {};
    this._paramFlushCount = 0;
    this._prevDiscreteKey = '';

    // Smoothed soundtrack parameters
    this._cutoff = 1200;
    this._energy = 0.45;
    this._space = 0.28;
    this._tension = 0.2;

    // Smoothed foreground ball track parameters
    this._ballPan = 0.5;
    this._ballDegree = 0;
    this._ballLpf = 2100;
    this._ballLpq = 2;
    this._ballRoom = 0.24;
    this._ballDetune = 0;
    this._ballDelay = 0.14;
    this._ballDelayTime = 0.1875;
    this._ballDelayFb = 0.22;
    this._ballFm = 0.9;
    this._ballVib = 0;
    this._ballVibDepth = 0;
    this._ballTrem = 0;
    this._ballTremDepth = 0;
    this._ballShape = 0;
    this._ballRingFreq = 0;
    this._ballFshift = 0;
    this._ballVoices = [0.34, 0, 0, 0];
    this._multiGain = 0;
  }

  get ballVoiceIndex() {
    return this._ballVoiceIndex;
  }

  get paramFlushCount() {
    return this._paramFlushCount;
  }

  getActiveBallVoiceName() {
    return BALL_VOICES[this._ballVoiceIndex] || BALL_VOICES[0];
  }

  getLastParams() {
    return this._lastParams ? { ...this._lastParams } : null;
  }

  resetBallVoice() {
    this._ballVoiceIndex = 0;
    this._powerupBurst = 0;
    this._urgentDirty = true;
  }

  /**
   * Called whenever a powerup capsule is collected:
   * rotates the foreground ball's base timbre, flags an urgent debounced flush,
   * and triggers the powerup SFX.
   */
  onPowerupCollected(type) {
    this._ballVoiceIndex = (this._ballVoiceIndex + 1) % BALL_VOICES.length;
    this._powerupBurst = 1.0;
    this._urgentDirty = true;
    this.sfx.playPowerup(type);
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
      this._sentParams = {};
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

  applyPrefs({ muted = false, musicMuted = false, sfxMuted = false, volume = 1 } = {}) {
    this.muted = Boolean(muted);
    this.musicEnabled = !musicMuted;
    this.sfx.setMuted(Boolean(muted || sfxMuted));
    this.sfx.setVolume(0.85 * Math.max(0, Math.min(1, Number(volume) || 0)));
    if (!this.player) return;
    if (this.muted || !this.musicEnabled) {
      if (this.player.playing) this.player.stop();
    } else if (this.unlocked && this._sourceLoaded && !this.player.playing) {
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
   * from live gameplay telemetry, with debouncing, batching, and delta-diffing.
   */
  update(
    dt,
    {
      combo = 0,
      danger = 0,
      slowMo = false,
      wrapActive = false,
      gravityInfo = null,
      ballCount = 1,
      activeBallCount = 1,
      ballXNorm = 0.5,
      ballYNorm = 0.5,
      ballSpeedNorm = 0.5,
      wideActive = false,
      pierceActive = false,
      shieldActive = false,
      zeroGActive = false,
    } = {}
  ) {
    if (this._powerupBurst > 0) {
      this._powerupBurst = Math.max(0, this._powerupBurst - dt * 1.4);
    }

    if (!this.unlocked || this.muted) return;

    // Throttled gravity well hum (~10Hz with deadband instead of 60Hz)
    if (gravityInfo) {
      this._gravityAccum += dt;
      if (this._gravityAccum >= GRAVITY_UPDATE_INTERVAL) {
        this._gravityAccum = 0;
        const inf = gravityInfo.influence;
        const spd = gravityInfo.speedNorm;
        if (
          Math.abs(inf - this._lastGravityInfluence) > 0.03 ||
          Math.abs(spd - this._lastGravitySpeed) > 0.05
        ) {
          this._lastGravityInfluence = inf;
          this._lastGravitySpeed = spd;
          this.sfx.updateGravityHum(inf, spd);
        }
      }
    } else if (this._lastGravityInfluence >= 0) {
      this._lastGravityInfluence = -1;
      this._lastGravitySpeed = -1;
      this._gravityAccum = 0;
      this.sfx.stopGravityHum();
    }

    // Detect discrete gameplay state changes that warrant a faster debounced flush
    const discreteKey = `${ballCount}|${activeBallCount > 0 ? 1 : 0}|${slowMo ? 1 : 0}|${wideActive ? 1 : 0}|${pierceActive ? 1 : 0}|${shieldActive ? 1 : 0}|${zeroGActive ? 1 : 0}|${this._ballVoiceIndex}`;
    if (discreteKey !== this._prevDiscreteKey) {
      this._prevDiscreteKey = discreteKey;
      this._urgentDirty = true;
    }

    this._paramAccum += dt;
    const minInterval = this._urgentDirty ? PARAM_URGENT_DEBOUNCE : PARAM_BATCH_INTERVAL;
    if (this._paramAccum < minInterval || !this.player || !this.player.playing) return;
    this._paramAccum = 0;
    this._urgentDirty = false;

    // --- Global backing bed targets ---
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

    // --- Foreground ball track targets ---
    const ballsInFlight = Math.max(0, activeBallCount);
    const effectiveBalls = Math.max(1, ballCount);
    const isMultiball = effectiveBalls > 1;

    // Ball position -> stereo pan & D-minor scale degree shift (higher on screen = higher pitch)
    const clampedX = Math.max(0, Math.min(1, ballXNorm));
    const clampedY = Math.max(0, Math.min(1, ballYNorm));
    const targetBallPan = 0.1 + clampedX * 0.8;
    const targetBallDegree =
      ballsInFlight > 0
        ? Math.round((1 - clampedY) * 5) + (pierceActive ? 2 : 0)
        : 0;

    // Multiball multiplication: ply (note density), unison (voice stacking), delay & echo layer
    const ballPly = isMultiball ? 2 : 1;
    const ballUnison = Math.min(3, effectiveBalls + (wideActive ? 1 : 0));
    const targetMultiGain = isMultiball
      ? Math.min(0.36, 0.16 + (effectiveBalls - 2) * 0.05)
      : 0;

    let targetBallDetune = isMultiball ? Math.min(32, 10 + (effectiveBalls - 1) * 6) : 0;
    let targetBallDelay = isMultiball
      ? Math.min(0.74, 0.34 + (effectiveBalls - 2) * 0.12)
      : 0.14;
    let targetBallDelayTime = 0.1875;
    let targetBallDelayFb = isMultiball
      ? Math.min(0.68, 0.42 + (effectiveBalls - 2) * 0.08)
      : 0.22;
    let targetBallLpf = Math.min(
      5800,
      1550 + ballSpeedNorm * 1100 + combo * 160 + this._powerupBurst * 900
    );
    let targetBallLpq = 2 + danger * 3;
    let targetBallRoom = 0.22 + (wrapActive ? 0.16 : 0);
    let targetBallFm = 0.9 + Math.min(1.4, combo * 0.1) + this._powerupBurst * 0.8;
    let targetBallVib = 0;
    let targetBallVibDepth = 0;
    let targetBallTrem = 0;
    let targetBallTremDepth = 0;
    let targetBallShape = 0;
    let targetBallRingFreq = 0;
    let targetBallFshift = 0;

    // Powerup-specific DSP effects applied to the foreground ball track
    if (wideActive) {
      targetBallDetune = Math.max(targetBallDetune, 16);
      targetBallVib = Math.max(targetBallVib, 3.8);
      targetBallVibDepth = Math.max(targetBallVibDepth, 0.18);
      targetBallRoom = Math.max(targetBallRoom, 0.36);
    }
    if (pierceActive) {
      targetBallShape = 0.42;
      targetBallFm = Math.min(4.4, targetBallFm + 1.8);
      targetBallLpf = Math.min(6000, targetBallLpf + 1400);
      targetBallLpq = Math.max(targetBallLpq, 6.5);
      targetBallFshift = 110;
    }
    if (shieldActive) {
      targetBallRingFreq = 330;
      targetBallRoom = Math.max(targetBallRoom, 0.42);
      targetBallFshift = targetBallFshift || 45;
    }
    if (zeroGActive) {
      targetBallVib = 5.5;
      targetBallVibDepth = 0.45;
      targetBallDelay = Math.max(targetBallDelay, 0.42);
      targetBallRoom = Math.max(targetBallRoom, 0.52);
    }
    if (slowMo) {
      targetBallLpf = 780;
      targetBallShape = Math.max(targetBallShape, 0.25);
      targetBallTrem = 4.2;
      targetBallTremDepth = 0.45;
      targetBallDelay = Math.max(targetBallDelay, 0.54);
      targetBallDelayTime = 0.375;
      targetBallDelayFb = Math.max(targetBallDelayFb, 0.56);
      targetBallRoom = 0.68;
    }

    // Active base voice gain (gently hushed while ball sits on paddle, prominent in flight)
    const activeBallGain =
      ballsInFlight > 0
        ? Math.min(0.46, 0.3 + Math.min(0.1, combo * 0.01) + this._powerupBurst * 0.08)
        : 0.14;

    const k = 0.45;
    this._cutoff += (targetCutoff - this._cutoff) * k;
    this._energy += (targetEnergy - this._energy) * k;
    this._space += (targetSpace - this._space) * k;
    this._tension += (targetTension - this._tension) * k;

    this._ballPan += (targetBallPan - this._ballPan) * 0.55;
    this._ballDegree += (targetBallDegree - this._ballDegree) * 0.5;
    this._ballLpf += (targetBallLpf - this._ballLpf) * k;
    this._ballLpq += (targetBallLpq - this._ballLpq) * k;
    this._ballRoom += (targetBallRoom - this._ballRoom) * k;
    this._ballDetune += (targetBallDetune - this._ballDetune) * k;
    this._ballDelay += (targetBallDelay - this._ballDelay) * k;
    this._ballDelayTime += (targetBallDelayTime - this._ballDelayTime) * k;
    this._ballDelayFb += (targetBallDelayFb - this._ballDelayFb) * k;
    this._ballFm += (targetBallFm - this._ballFm) * k;
    this._ballVib += (targetBallVib - this._ballVib) * k;
    this._ballVibDepth += (targetBallVibDepth - this._ballVibDepth) * k;
    this._ballTrem += (targetBallTrem - this._ballTrem) * k;
    this._ballTremDepth += (targetBallTremDepth - this._ballTremDepth) * k;
    this._ballShape += (targetBallShape - this._ballShape) * k;
    this._ballRingFreq = targetBallRingFreq;
    this._ballFshift += (targetBallFshift - this._ballFshift) * k;
    this._multiGain += (targetMultiGain - this._multiGain) * 0.5;
    if (!isMultiball && this._multiGain < 0.01) this._multiGain = 0;

    // Snap inactive conditional effects cleanly to 0 so Tartlet skips those DSP nodes
    if (targetBallShape === 0 && this._ballShape < 0.02) this._ballShape = 0;
    if (targetBallVib === 0 && this._ballVib < 0.1) {
      this._ballVib = 0;
      this._ballVibDepth = 0;
    }
    if (targetBallTrem === 0 && this._ballTrem < 0.1) {
      this._ballTrem = 0;
      this._ballTremDepth = 0;
    }
    if (targetBallFshift === 0 && Math.abs(this._ballFshift) < 5) this._ballFshift = 0;

    // Crossfade rotating base voices (snap inactive voices cleanly to 0 so they cost 0 CPU)
    for (let i = 0; i < 4; i++) {
      const targetV = i === this._ballVoiceIndex ? activeBallGain : 0;
      this._ballVoices[i] += (targetV - this._ballVoices[i]) * 0.55;
      if (targetV === 0 && this._ballVoices[i] < 0.015) {
        this._ballVoices[i] = 0;
      }
    }

    // Quantize to suppress sub-audible jitter and enable clean delta-diffing
    const nextParams = {
      cutoff: quantize(this._cutoff, 50),
      energy: Number(quantize(this._energy, 0.02).toFixed(2)),
      space: Number(quantize(this._space, 0.02).toFixed(2)),
      tension: Number(quantize(this._tension, 0.02).toFixed(2)),
      ballPan: Number(quantize(this._ballPan, 0.04).toFixed(2)),
      ballDegree: Math.round(this._ballDegree),
      ballLpf: quantize(this._ballLpf, 50),
      ballLpq: Number(quantize(this._ballLpq, 0.5).toFixed(1)),
      ballRoom: Number(quantize(this._ballRoom, 0.02).toFixed(2)),
      ballPly,
      ballUnison,
      ballDetune: quantize(this._ballDetune, 2),
      ballDelay: Number(quantize(this._ballDelay, 0.02).toFixed(2)),
      ballDelayTime: Number(quantize(this._ballDelayTime, 0.02).toFixed(3)),
      ballDelayFb: Number(quantize(this._ballDelayFb, 0.02).toFixed(2)),
      ballFm: Number(quantize(this._ballFm, 0.1).toFixed(1)),
      ballVib: Number(quantize(this._ballVib, 0.2).toFixed(1)),
      ballVibDepth: Number(quantize(this._ballVibDepth, 0.04).toFixed(2)),
      ballTrem: Number(quantize(this._ballTrem, 0.2).toFixed(1)),
      ballTremDepth: Number(quantize(this._ballTremDepth, 0.04).toFixed(2)),
      ballShape: Number(quantize(this._ballShape, 0.05).toFixed(2)),
      ballRingFreq: quantize(this._ballRingFreq, 10),
      ballFshift: quantize(this._ballFshift, 10),
      ballV0: Number(quantize(this._ballVoices[0], 0.02).toFixed(2)),
      ballV1: Number(quantize(this._ballVoices[1], 0.02).toFixed(2)),
      ballV2: Number(quantize(this._ballVoices[2], 0.02).toFixed(2)),
      ballV3: Number(quantize(this._ballVoices[3], 0.02).toFixed(2)),
      multiGain: Number(quantize(this._multiGain, 0.02).toFixed(2)),
    };

    // Only transmit changed parameters to the Tartlet worker & scheduler
    const delta = {};
    let changed = false;
    for (const key in nextParams) {
      if (this._sentParams[key] !== nextParams[key]) {
        delta[key] = nextParams[key];
        this._sentParams[key] = nextParams[key];
        changed = true;
      }
    }

    this._lastParams = nextParams;
    if (changed) {
      this._paramFlushCount += 1;
      this.player.setParams(delta);
    }
  }
}
