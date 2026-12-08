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
 * Procedural Tartlet SFX Engine with dynamic game-state modifiers and voice-budget protection.
 *
 * Uses Tartlet's headless Web Audio pipeline + master limiter (zero MP3/WAV files).
 * Performance safeguards:
 *  - Avoids per-hit ConvolverNodes (`body`) on rapid-fire collisions in favor of lightweight
 *    FM + resonant peaking filters (`peak` / `peakfreq` / `peakq`)
 *  - Enforces per-category cooldowns and a sliding-window polyphony cap so multiball bursts
 *    and nova detonations stay crisp without causing frame drops
 */

const OPTS = { documentId: 'chromatic-sfx', blobIndex: '0' };
// A minor pentatonic / natural minor MIDI notes for melodic brick-break escalation
const SCALE_NOTES = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];

const CATEGORY_COOLDOWNS_MS = {
  brick: 32,
  brickSpecial: 18,
  wall: 50,
  paddle: 38,
  bumper: 42,
  wrap: 70,
  step: 80,
};

const VOICE_WINDOW_MS = 250;
const MAX_VOICES_PER_WINDOW = 10;

/**
 * Six chromatic brick material timbres mapped to brick `slot % 6`.
 * Uses lightweight oscillator + FM + filter shaping (zero per-hit convolvers).
 */
export const BRICK_TIMBRES = [
  // Slot 0: Woody Marimba (FM sine with warm woody midrange peak)
  {
    name: 'marimba',
    controls: { s: 'sine', fm: 0.65, fmh: 4, peak: 6, peakfreq: 920, peakq: 2.4 },
    env: { attack: 0.002, decay: 0.11, sustain: 0.04, release: 0.12 },
    gain: 0.3,
  },
  // Slot 1: Kalimba Tine (high-ratio FM pluck with bright wooden resonance)
  {
    name: 'kalimba',
    controls: { s: 'sine', fm: 0.9, fmh: 5.4, peak: 5, peakfreq: 1350, peakq: 2.8 },
    env: { attack: 0.002, decay: 0.13, sustain: 0.02, release: 0.15 },
    gain: 0.29,
  },
  // Slot 2: Glass Crystal (glass triangle with crisp upper shimmer)
  {
    name: 'glass',
    controls: { s: 'triangle', timbre: 'glass', peak: 4, peakfreq: 2800, peakq: 2.0 },
    env: { attack: 0.003, decay: 0.12, sustain: 0.08, release: 0.18 },
    gain: 0.27,
  },
  // Slot 3: Steel Pan (close FM with singing upper-mid peak)
  {
    name: 'steelpan',
    controls: { s: 'sine', fm: 1.45, fmh: 2, peak: 5, peakfreq: 1600, peakq: 2.2 },
    env: { attack: 0.002, decay: 0.13, sustain: 0.06, release: 0.15 },
    gain: 0.28,
  },
  // Slot 4: Harpsichord / Pulse Pluck (narrow PWM square with crisp bite)
  {
    name: 'harpsichord',
    controls: { s: 'square', pw: 0.2, peak: 4, peakfreq: 1150, peakq: 1.8 },
    env: { attack: 0.002, decay: 0.09, sustain: 0.04, release: 0.11 },
    gain: 0.24,
  },
  // Slot 5: Vibraphone Bell (bright FM bar with gentle motor tremolo)
  {
    name: 'vibraphone',
    controls: { s: 'sine', fm: 2.0, fmh: 3.5, trem: 6, tremdepth: 0.3 },
    env: { attack: 0.002, decay: 0.16, sustain: 0.05, release: 0.2 },
    gain: 0.26,
  },
];

export class SfxEngine {
  constructor(player = null) {
    this.player = player;
    this.engine = null;
    this.muted = false;
    this.volume = 0.85;
    this._cache = new Map();
    this._gravityVoiceActive = false;
    this._gravityVoiceId = 'gravity-hum';
    this._lastCategoryMs = new Map();
    this._voiceTimestamps = [];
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

  _nowMs() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  _pruneVoiceWindow(nowMs) {
    const cutoff = nowMs - VOICE_WINDOW_MS;
    while (this._voiceTimestamps.length > 0 && this._voiceTimestamps[0] < cutoff) {
      this._voiceTimestamps.shift();
    }
  }

  /**
   * Rate-limit rapid-fire collision SFX by category cooldown and sliding-window budget.
   */
  _canPlayCategory(category, priority = false) {
    const nowMs = this._nowMs();
    const cooldown = CATEGORY_COOLDOWNS_MS[category] ?? 0;
    if (cooldown > 0) {
      const prev = this._lastCategoryMs.get(category) ?? -Infinity;
      if (nowMs - prev < cooldown) return false;
    }

    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) {
      return false;
    }

    if (cooldown > 0) {
      this._lastCategoryMs.set(category, nowMs);
    }
    return true;
  }

  _hasHeadroom(maxActive = 6) {
    this._pruneVoiceWindow(this._nowMs());
    return this._voiceTimestamps.length < maxActive;
  }

  /**
   * Trigger a single synthesized voice directly through Tartlet's AudioEngine
   * with full dynamic modifiers (pitch, filter cutoff, stereo pan, reverb, ADSR).
   */
  _triggerVoice(controls, dur = 0.16, delayOffset = 0, priority = false) {
    if (this.muted || !this.engine || this.volume <= 0.01) return;
    const nowMs = this._nowMs();
    this._pruneVoiceWindow(nowMs);
    if (!priority && this._voiceTimestamps.length >= MAX_VOICES_PER_WINDOW) return;

    this._voiceTimestamps.push(nowMs);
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
   * Brick hit/break:
   *  - Standard bricks use 6 chromatic material timbres (`BRICK_TIMBRES[slot % 6]`)
   *  - Pitch climbs the D-minor scale with combo & row height
   *  - Armored bricks clang & crack progressively as HP drops, then shatter with FM + noise
   *  - Prism bricks cascade a shimmering glass chord arpeggio
   *  - Nova bricks detonate with a falling sub-drop, bit-crushed noise burst, and overtone flare
   *  - Piercing hits add a crisp laser-slice transient when voice headroom allows
   */
  playBrickHit({
    combo = 1,
    xNorm = 0.5,
    type = 'standard',
    slot = 0,
    row = 0,
    hp = 0,
    maxHp = 1,
    broken = true,
    danger = 0,
    slowMo = false,
    piercing = false,
  }) {
    const isSpecial = type === 'nova' || type === 'prism';
    if (!this._canPlayCategory(isSpecial ? 'brickSpecial' : 'brick', isSpecial)) {
      return;
    }

    // Higher rows (lower row index) sing slightly higher in the D-minor scale
    const rowLift = Math.max(0, 3 - Math.min(3, row));
    const idx = Math.min(
      SCALE_NOTES.length - 1,
      Math.max(0, ((combo - 1) + rowLift) % SCALE_NOTES.length)
    );
    const midi = SCALE_NOTES[idx] + (type === 'prism' ? 12 : 0);
    const pan = 0.14 + Math.max(0, Math.min(1, xNorm)) * 0.72;
    const lpf = Math.min(5200, 1100 + combo * 220 + danger * 850);
    const room = slowMo ? 0.62 : 0.18 + Math.min(0.32, combo * 0.024);

    // Armored non-breaking hit: metallic anvil clang that tightens & crackles as armor weakens
    if (!broken) {
      const cracked = maxHp > 1 && hp === 1;
      this._triggerVoice(
        {
          note: midi - (cracked ? 5 : 12),
          s: 'sine',
          fm: cracked ? 3.8 : 2.9,
          fmh: 2.76,
          peak: 6,
          peakfreq: cracked ? 2100 : 1400,
          peakq: 3.5,
          lpf: cracked ? 2800 : 1600,
          lpq: 5,
          attack: 0.002,
          decay: 0.08,
          sustain: 0.04,
          release: 0.09,
          pan,
          room: 0.18,
          gain: 0.26,
        },
        0.1
      );
      if (this._hasHeadroom(6)) {
        this._triggerVoice(
          {
            s: 'click',
            hpf: cracked ? 2800 : 1600,
            speed: cracked ? 1.35 : 0.9,
            decay: 0.03,
            sustain: 0,
            pan,
            gain: 0.22,
          },
          0.05
        );
      }
      return;
    }

    // Armored brick shatter: metallic bell + crushed shatter burst
    if (type === 'armored') {
      this._triggerVoice(
        {
          note: midi,
          s: 'sine',
          fm: 3.4,
          fmh: 2.76,
          peak: 6,
          peakfreq: 1900,
          peakq: 3,
          lpf: 3600,
          attack: 0.002,
          decay: 0.18,
          sustain: 0.06,
          release: 0.2,
          pan,
          room: Math.max(0.3, room),
          gain: 0.3,
        },
        0.2
      );
      if (this._hasHeadroom(7)) {
        this._triggerVoice(
          {
            s: 'white',
            hpf: 1800,
            lpf: 5200,
            attack: 0.002,
            decay: 0.1,
            sustain: 0,
            release: 0.08,
            pan,
            room: 0.25,
            gain: 0.2,
          },
          0.11
        );
      }
      return;
    }

    // Nova detonation: falling sub-drop + filtered explosion noise + bright overtone flare
    if (type === 'nova') {
      this._triggerVoice(
        {
          note: 38,
          s: 'sine',
          penv: 24,
          pdecay: 0.18,
          attack: 0.004,
          decay: 0.34,
          sustain: 0.04,
          release: 0.3,
          pan,
          room: 0.5,
          gain: 0.42,
        },
        0.36,
        0,
        true
      );
      this._triggerVoice(
        {
          s: 'white',
          crush: 5,
          lpf: 1700,
          attack: 0.004,
          decay: 0.32,
          sustain: 0,
          release: 0.24,
          pan,
          room: 0.45,
          gain: 0.28,
        },
        0.32,
        0,
        true
      );
      if (this._hasHeadroom(8)) {
        this._triggerVoice(
          {
            note: midi + 7,
            s: 'sawtooth',
            timbre: 'bright',
            lpf: 3600,
            attack: 0.005,
            decay: 0.2,
            sustain: 0.08,
            release: 0.24,
            pan: 1 - pan,
            room: 0.42,
            gain: 0.22,
          },
          0.22,
          0.03,
          true
        );
      }
      return;
    }

    // Prism brick: shimmering stereo glass-bell chord arpeggio
    if (type === 'prism') {
      this._triggerVoice(
        {
          note: midi,
          s: 'triangle',
          timbre: 'glass',
          fm: 1.6,
          fmh: 3.5,
          lpf: 4400,
          attack: 0.003,
          decay: 0.2,
          sustain: 0.06,
          release: 0.32,
          pan,
          room: 0.55,
          gain: 0.28,
        },
        0.24,
        0,
        true
      );
      this._triggerVoice(
        {
          note: midi + 4,
          s: 'sine',
          fm: 2.0,
          fmh: 3.5,
          lpf: 4200,
          attack: 0.004,
          decay: 0.22,
          sustain: 0.05,
          release: 0.34,
          pan: 1 - pan,
          room: 0.58,
          gain: 0.24,
        },
        0.24,
        0.045,
        true
      );
      if (this._hasHeadroom(8)) {
        this._triggerVoice(
          {
            note: midi + 7,
            s: 'triangle',
            timbre: 'glass',
            lpf: 4600,
            attack: 0.004,
            decay: 0.24,
            sustain: 0.04,
            release: 0.38,
            pan: 0.5,
            room: 0.6,
            gain: 0.22,
          },
          0.26,
          0.09,
          true
        );
      }
      return;
    }

    // Standard brick: pick chromatic material voice by slot % 6
    const timbreDef = BRICK_TIMBRES[Math.abs(slot) % BRICK_TIMBRES.length];
    this._triggerVoice(
      {
        note: midi,
        ...timbreDef.controls,
        lpf,
        lpq: 1.8 + danger * 3.5,
        attack: timbreDef.env.attack,
        decay: slowMo ? timbreDef.env.decay * 1.6 : timbreDef.env.decay,
        sustain: timbreDef.env.sustain,
        release: slowMo ? timbreDef.env.release * 1.8 : timbreDef.env.release,
        pan,
        room,
        gain: timbreDef.gain,
      },
      slowMo ? 0.24 : 0.13
    );

    // Secondary sparkle / laser-slice transient only when voice headroom is comfortable
    if (piercing && this._hasHeadroom(6)) {
      this._triggerVoice(
        {
          note: midi + 12,
          s: 'square',
          pw: 0.2,
          penv: 14,
          pdecay: 0.045,
          lpf: 4200,
          attack: 0.001,
          decay: 0.06,
          sustain: 0,
          release: 0.05,
          pan,
          room: 0.22,
          gain: 0.15,
        },
        0.07
      );
    } else if (combo >= 5 && this._hasHeadroom(5)) {
      this._triggerVoice(
        {
          note: midi + 12,
          s: 'sine',
          fm: 1.5,
          fmh: 3,
          attack: 0.002,
          decay: 0.08,
          sustain: 0,
          release: 0.11,
          pan: 1 - pan,
          room: room + 0.08,
          gain: 0.12,
        },
        0.1,
        0.018
      );
    }
  }

  /**
   * Indestructible bumper hit: punchy pinball boing + metallic rim click.
   */
  playBumperHit({ xNorm = 0.5 } = {}) {
    if (!this._canPlayCategory('bumper')) return;
    const pan = 0.15 + Math.max(0, Math.min(1, xNorm)) * 0.7;
    this._triggerVoice(
      {
        note: 57,
        s: 'sine',
        fm: 1.8,
        fmh: 2.76,
        penv: -10,
        pdecay: 0.08,
        attack: 0.002,
        decay: 0.12,
        sustain: 0.02,
        release: 0.1,
        pan,
        room: 0.2,
        gain: 0.3,
      },
      0.12
    );
    if (this._hasHeadroom(6)) {
      this._triggerVoice(
        {
          s: 'rim',
          speed: 1.35,
          pan,
          gain: 0.2,
        },
        0.06
      );
    }
  }

  playPaddleBounce({ offset = 0, xNorm = 0.5, wide = false }) {
    if (!this._canPlayCategory('paddle')) return;
    const pan = 0.2 + Math.max(0, Math.min(1, xNorm)) * 0.6;
    const midi = 45 + Math.round(Math.abs(offset) * 7);
    this._triggerVoice(
      {
        note: midi,
        s: wide ? 'triangle' : 'sine',
        timbre: wide ? 'soft' : undefined,
        unison: wide ? 2 : 1,
        detune: wide ? 12 : 0,
        lpf: wide ? 1700 : 1200,
        attack: 0.003,
        decay: 0.07,
        sustain: 0.05,
        release: 0.09,
        pan,
        room: wide ? 0.22 : 0.14,
        gain: 0.32,
      },
      0.11
    );
  }

  playWallBounce({ side = 'left' }) {
    if (!this._canPlayCategory('wall')) return;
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
    if (!this._canPlayCategory('wrap')) return;
    const startPan = side === 'left' ? 0.1 : 0.9;
    const endPan = 1 - startPan;
    this._triggerVoice(
      {
        note: 62,
        s: 'sine',
        fm: 1.2,
        fmh: 2,
        lpf: 2200,
        attack: 0.01,
        release: 0.14,
        pan: startPan,
        room: 0.42,
        gain: 0.2,
      },
      0.11
    );
    if (this._hasHeadroom(7)) {
      this._triggerVoice(
        {
          note: 69,
          s: 'triangle',
          timbre: 'glass',
          lpf: 2600,
          attack: 0.01,
          release: 0.16,
          pan: endPan,
          room: 0.42,
          gain: 0.18,
        },
        0.12,
        0.045
      );
    }
  }

  playInvaderStep({ danger = 0 }) {
    if (!this._canPlayCategory('step')) return;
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

  /**
   * Distinct procedural Tartlet fanfare for each powerup type.
   */
  playPowerup(type) {
    switch (type) {
      case 'MULTIBALL':
        // Multiplying echoed glass triad (A minor)
        this._playPattern(
          'setcpm(210/4); $: note("a4 c5 e5 a5").echo(2, 1/12, 0.62).s("triangle").timbre("glass").attack(0.004).decay(0.14).sustain(0.05).release(0.22).room(0.45).gain(0.28);'
        );
        break;
      case 'WIDE':
        // Warm widening stereo chorus fifth (A minor)
        this._playPattern(
          'setcpm(180/4); $: note("[a4,e5] [c5,g5] [e5,a5]").s("triangle").unison(2).detune(20).attack(0.008).release(0.26).room(0.42).gain(0.28);'
        );
        break;
      case 'PIERCE':
        // Sharp laser-blade pulse run with pitch sweep & soft clip (A minor)
        this._playPattern(
          'setcpm(220/4); $: note("a4 e5 a5 c6").s("square").pw(0.22).penv(12).pdecay(0.05).shape(0.32).attack(0.003).decay(0.12).sustain(0.05).release(0.18).room(0.35).gain(0.26);'
        );
        break;
      case 'SHIELD':
        // Shimmering FM + ring-modulated barrier chime (A minor)
        this._playPattern(
          'setcpm(175/4); $: note("a4 e5 b5").s("sine").fm(2).fmh(2.76).ringmod(220).ringmix(0.24).attack(0.006).release(0.34).room(0.55).gain(0.28);'
        );
        break;
      case 'ZERO_G':
        // Weightless floating hollow flute vibrato chime (A minor)
        this._playPattern(
          'setcpm(170/4); $: note("a4 e5 a5").s("sine").timbre("hollow").vib(6).vibdepth(0.4).attack(0.015).release(0.36).room(0.6).gain(0.28);'
        );
        break;
      case 'SLOW':
        // Dreamy descending time-dilation sweep with delay (A minor)
        this._playPattern(
          'setcpm(160/4); $: note("a5 e5 c5 a4").s("triangle").lpf(1100).shape(0.25).delay(0.42).delaytime(0.25).delayfeedback(0.45).attack(0.01).release(0.32).room(0.62).gain(0.28);'
        );
        break;
      default:
        this._playPattern(
          'setcpm(200/4); $: note("a4 c5 e5 a5").s("triangle").attack(0.005).release(0.22).room(0.35).gain(0.3);'
        );
        break;
    }
  }

  playLifeLost({ finalLife = false }) {
    const src = finalLife
      ? 'setcpm(110/4); $: note("e4 c4 a3 e3").s("sawtooth").lpf(900).release(0.35).room(0.5).gain(0.34);'
      : 'setcpm(150/4); $: note("e4 c4 a3").s("sawtooth").lpf(1100).release(0.22).room(0.35).gain(0.3);';
    this._playPattern(src);
  }

  playLevelClear() {
    this._playPattern(
      'setcpm(180/4); $: note("a3 c4 e4 a4 c5 e5").s("triangle").timbre("glass").lpf(3400).attack(0.008).release(0.35).room(0.48).gain(0.3);'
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
      this.player.updateVoice(this._gravityVoiceId, controls, 0.1);
    }
  }

  stopGravityHum() {
    if (this._gravityVoiceActive && this.player && typeof this.player.noteOff === 'function') {
      this.player.noteOff(this._gravityVoiceId);
    }
    this._gravityVoiceActive = false;
  }
}
