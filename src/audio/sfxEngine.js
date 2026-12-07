import {
  check,
  compile,
  locator,
  rat,
  eq,
  sub,
  toNumber,
  AudioEngine,
} from '../../vendor/tartlet-player.mjs';

/**
 * Procedural Tartlet SFX Engine with dynamic game-state modifiers.
 *
 * Uses Tartlet's headless Web Audio pipeline + master limiter (zero MP3/WAV files).
 * Supports both one-shot compiled pattern SFX and sustained polyphonic voices
 * (e.g. continuous gravity-well hum modulated smoothly via updateVoice).
 */

const OPTS = { documentId: 'chromatic-sfx', blobIndex: '0' };
// D minor pentatonic / natural minor MIDI notes for melodic brick-break escalation
const SCALE_NOTES = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81];

export class SfxEngine {
  constructor(player = null) {
    this.player = player;
    this.engine = null;
    this.muted = false;
    this.volume = 0.85;
    this._cache = new Map();
    this._gravityVoiceActive = false;
    this._gravityVoiceId = 'gravity-hum';
  }

  /**
   * Must be invoked inside a user gesture (click / pointerdown / keydown).
   */
  async unlock() {
    if (!this.engine) {
      this.engine = await AudioEngine.create();
    }
    if (this.engine?.ctx && this.engine.ctx.state === 'suspended') {
      await this.engine.ctx.resume();
    }
    return this.engine;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopGravityHum();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  /**
   * Trigger a single synthesized voice directly through Tartlet's AudioEngine
   * with full dynamic modifiers (pitch, filter cutoff, stereo pan, reverb, ADSR).
   */
  _triggerVoice(controls, dur = 0.16, delayOffset = 0) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    const now = this.engine.ctx.currentTime + 0.006 + delayOffset;
    const gain = Math.min(0.65, (controls.gain ?? 0.25) * this.volume);
    const normalized = { ...controls, gain };
    if (typeof normalized.note === 'number') {
      normalized.note = { kind: 'midi', value: normalized.note };
    }
    this.engine.play(normalized, now, dur);
  }

  /**
   * Compile and play a short Tartlet pattern snippet (cached by source string).
   */
  _playPattern(source, gainScale = 1) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    let compiled = this._cache.get(source);
    if (!compiled) {
      const r = check(source, OPTS);
      if (!r.program) return;
      const program = compile(r.program, { locate: locator(source), ...OPTS });
      const cps = toNumber(r.program.settings.cps);
      compiled = { program, cps };
      this._cache.set(source, compiled);
    }

    const now = this.engine.ctx.currentTime + 0.01;
    const { program, cps } = compiled;
    const events = program.query({ begin: rat(0), end: rat(1) }, { provenance: false }).events;
    for (const ev of events) {
      if (!ev.whole || !eq(ev.whole.begin, ev.part.begin)) continue;
      const at = now + toNumber(ev.whole.begin) / cps;
      const dur = toNumber(sub(ev.whole.end, ev.whole.begin)) / cps;
      const val = {
        ...ev.value,
        gain: Math.min(0.65, (ev.value.gain ?? 0.28) * this.volume * gainScale),
      };
      this.engine.play(val, at, dur);
    }
  }

  /**
   * Brick hit/break: pitch climbs the D-minor scale with combo & row;
   * filter brightness (`lpf`) and reverb (`room`) respond to combo, danger, and slow-mo.
   */
  playBrickHit({
    combo = 1,
    xNorm = 0.5,
    type = 'standard',
    broken = true,
    danger = 0,
    slowMo = false,
  }) {
    const idx = Math.min(SCALE_NOTES.length - 1, Math.max(0, (combo - 1) % SCALE_NOTES.length));
    const midi = SCALE_NOTES[idx] + (type === 'prism' ? 12 : 0);
    const pan = 0.15 + Math.max(0, Math.min(1, xNorm)) * 0.7;
    const lpf = Math.min(4800, 950 + combo * 240 + danger * 900);
    const room = slowMo ? 0.62 : 0.18 + Math.min(0.32, combo * 0.025);

    if (!broken) {
      // Armored metallic clink
      this._triggerVoice(
        {
          note: midi - 12,
          s: 'square',
          lpf: 1200,
          lpq: 6,
          attack: 0.002,
          decay: 0.06,
          sustain: 0.05,
          release: 0.07,
          pan,
          room: 0.12,
          gain: 0.22,
        },
        0.09
      );
      return;
    }

    if (type === 'nova') {
      this._triggerVoice(
        {
          note: 38,
          s: 'sawtooth',
          lpf: 1800,
          lpq: 4,
          attack: 0.005,
          decay: 0.25,
          sustain: 0.1,
          release: 0.35,
          pan,
          room: 0.5,
          gain: 0.38,
        },
        0.38
      );
      this._triggerVoice(
        {
          note: midi + 7,
          s: 'triangle',
          lpf: 3400,
          attack: 0.004,
          release: 0.28,
          pan,
          room: 0.45,
          gain: 0.26,
        },
        0.24,
        0.03
      );
      return;
    }

    if (type === 'prism') {
      // Shimmering chromatic chord arpeggio
      this._triggerVoice(
        { note: midi, s: 'sine', lpf: 3800, attack: 0.004, release: 0.32, pan, room: 0.55, gain: 0.28 },
        0.24
      );
      this._triggerVoice(
        { note: midi + 4, s: 'triangle', lpf: 3600, attack: 0.005, release: 0.34, pan: 1 - pan, room: 0.55, gain: 0.24 },
        0.24,
        0.045
      );
      this._triggerVoice(
        { note: midi + 7, s: 'sine', lpf: 4000, attack: 0.005, release: 0.38, pan: 0.5, room: 0.6, gain: 0.22 },
        0.26,
        0.09
      );
      return;
    }

    // Standard brick break
    this._triggerVoice(
      {
        note: midi,
        s: combo > 6 ? 'sawtooth' : 'triangle',
        lpf,
        lpq: 2 + danger * 4,
        attack: 0.004,
        decay: 0.08,
        sustain: 0.15,
        release: slowMo ? 0.32 : 0.14,
        pan,
        room,
        gain: 0.28,
      },
      slowMo ? 0.26 : 0.13
    );
  }

  playPaddleBounce({ offset = 0, xNorm = 0.5, wide = false }) {
    const pan = 0.2 + Math.max(0, Math.min(1, xNorm)) * 0.6;
    const midi = 45 + Math.round(Math.abs(offset) * 7);
    this._triggerVoice(
      {
        note: midi,
        s: wide ? 'triangle' : 'sine',
        lpf: wide ? 1500 : 1100,
        attack: 0.003,
        decay: 0.07,
        sustain: 0.05,
        release: 0.09,
        pan,
        room: 0.14,
        gain: 0.32,
      },
      0.11
    );
  }

  playWallBounce({ side = 'left' }) {
    const pan = side === 'left' ? 0.12 : side === 'right' ? 0.88 : 0.5;
    this._triggerVoice(
      {
        note: side === 'top' ? 69 : 62,
        s: 'sine',
        lpf: 1600,
        attack: 0.002,
        release: 0.06,
        pan,
        room: 0.08,
        gain: 0.16,
      },
      0.06
    );
  }

  playWrapWhoosh({ side = 'left' }) {
    const startPan = side === 'left' ? 0.1 : 0.9;
    const endPan = 1 - startPan;
    this._triggerVoice(
      { note: 62, s: 'sine', lpf: 2200, attack: 0.01, release: 0.14, pan: startPan, room: 0.42, gain: 0.2 },
      0.11
    );
    this._triggerVoice(
      { note: 69, s: 'triangle', lpf: 2600, attack: 0.01, release: 0.18, pan: endPan, room: 0.45, gain: 0.18 },
      0.13,
      0.045
    );
  }

  playInvaderStep({ danger = 0 }) {
    const midi = danger > 0.6 ? 41 : 38;
    this._triggerVoice(
      {
        note: midi,
        s: 'sawtooth',
        lpf: 320 + danger * 650,
        lpq: 3 + danger * 4,
        attack: 0.005,
        release: 0.14,
        pan: 0.5,
        room: 0.15,
        gain: 0.22 + danger * 0.1,
      },
      0.14
    );
  }

  playPowerup(type) {
    if (type === 'SLOW' || type === 'ZERO_G') {
      this._playPattern(
        'setcpm(180/4); $: note("d5 a5 d6").s("sine").attack(0.01).release(0.32).room(0.55).gain(0.28);'
      );
    } else {
      this._playPattern(
        'setcpm(200/4); $: note("d5 f5 a5 d6").s("triangle").attack(0.005).release(0.22).room(0.35).gain(0.3);'
      );
    }
  }

  playLifeLost({ finalLife = false }) {
    const src = finalLife
      ? 'setcpm(110/4); $: note("a3 f3 d3 a2").s("sawtooth").lpf(900).release(0.35).room(0.5).gain(0.34);'
      : 'setcpm(150/4); $: note("a3 f3 d3").s("sawtooth").lpf(1100).release(0.22).room(0.35).gain(0.3);';
    this._playPattern(src);
  }

  playLevelClear() {
    this._playPattern(
      'setcpm(180/4); $: note("d4 f4 a4 d5 f5 a5").s("triangle").lpf(3200).attack(0.008).release(0.35).room(0.45).gain(0.3);'
    );
  }

  /**
   * Sustained gravity-well hum modulated continuously via `<tartlet-player>` noteOn/updateVoice/noteOff.
   */
  updateGravityHum(influence, speedNorm = 0) {
    if (this.muted || !this.player || this.volume <= 0.01 || influence < 0.05) {
      this.stopGravityHum();
      return;
    }

    const controls = {
      note: 38 + influence * 14 + speedNorm * 5,
      s: 'sine',
      lpf: 300 + influence * 1500,
      room: 0.45,
      gain: Math.min(0.22, influence * 0.2 * this.volume),
    };

    if (!this._gravityVoiceActive) {
      if (typeof this.player.noteOn === 'function') {
        this._gravityVoiceActive = true;
        this.player.noteOn(this._gravityVoiceId, controls).catch(() => {
          this._gravityVoiceActive = false;
        });
      }
    } else if (typeof this.player.updateVoice === 'function') {
      this.player.updateVoice(this._gravityVoiceId, controls, 0.06);
    }
  }

  stopGravityHum() {
    if (this._gravityVoiceActive && this.player && typeof this.player.noteOff === 'function') {
      this.player.noteOff(this._gravityVoiceId);
    }
    this._gravityVoiceActive = false;
  }
}
