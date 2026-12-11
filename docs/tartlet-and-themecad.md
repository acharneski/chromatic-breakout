# How Chromatic Breakout Uses ThemeCAD & Tartlet

Chromatic Breakout is built around two live, reactive subsystems that run entirely in the browser with no external backend or pre-rendered audio files:

- **[ThemeCAD](https://pcad.cognotik.com/onboarding.html)** solves nine perceptually uniform OKLab/OKLCH palettes under strict WCAG contrast and sRGB gamut constraints, then feeds both the DOM (`tokens.css`) and a live runtime color-graph engine (`ChromaticGraph`).
- **[Tartlet](https://tartlet.cognotik.com/onboarding.html)** powers both the adaptive multi-track synth soundtrack (`<tartlet-player>`) and a zero-asset procedural Web Audio SFX engine (`SfxEngine`) using Tartlet's headless compiler and audio pipeline.

The two systems are also wired together: `ChromaticGraph` continuously updates `:root` CSS custom properties at ~20 Hz, and `style.css` maps `<tartlet-player>`'s `--tt-*` styling variables directly to ThemeCAD's `--color-*` tokens so the live synth drawer shifts color in lockstep with the arena.

---

## Architecture Overview

```text
Build / Authoring Time
─────────────────────────────────────────────────────────────────────────
theme.themecad.js ──▶ .themecad/themecad.mjs solve ──▶ tokens.css + themes.js
                  ──▶ scripts/build-theme-paths.mjs ──▶ theme-paths.js
audio/soundtrack.tartlet ──▶ .tartlet/tartlet.mjs check & sanity

Runtime (Browser)
─────────────────────────────────────────────────────────────────────────
GameState (combo, danger, slowMo, gravity, prism breaks, walls)
   ├──▶ ChromaticGraph (src/color/chromaticGraph.js)
   │       ├── OKLCH/OKLab interpolation across solved theme graph edges
   │       ├── Canvas 2D renderer (src/render/renderer.js) via colorGraph.get(...)
   │       └── :root CSS custom properties (~20 Hz) ──▶ HUD + <tartlet-player>
   │
   └──▶ AudioManager (src/audio/audioManager.js)
           ├── <tartlet-player> live param(...) steering (~12 Hz)
           │     (cutoff, energy, space, tension)
           └── SfxEngine (src/audio/sfxEngine.js)
                 ├── Direct voice synthesis via AudioEngine.play(...)
                 ├── Cached Tartlet pattern snippets via check() + compile()
                 └── Sustained gravity hum via noteOn / updateVoice / noteOff
```

---

## Part 1: ThemeCAD — Constraint-Solved Perceptual Color

### 1. Declarative Constraint Source (`theme.themecad.js`)

All 21 exported color tokens are defined in `theme.themecad.js` in OKLab space (`space oklab`, `gamut srgb`) and solved with ThemeCAD's Gauss-Newton solver (`solver gauss-newton iterations 200 tolerance 1e-6`).

Tokens are grouped into functional families:

| Family                  | Tokens                                   | Key Constraints                                                                                                                             |
| ----------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Surfaces**            | `canvas`, `surface1`, `surface2`         | Stepped lightness (`dL = stepL`), minimum separation (`distance >= 0.05`), analogous hue rotation (`dH = 10°`), locked chroma               |
| **Typography & Chrome** | `text`, `textMuted`, `border`, `link`    | `contrast text canvas >= 7`, `text surface1 >= 5.5`, `text surface2 >= 4.5`, `textMuted canvas >= 4.5`, `border canvas >= 3`                |
| **Focal Entities**      | `brand`, `accent`, `paddle`, `ball`      | `accent` offset `175°` from `brand`; `paddle` and `ball` enforce `contrast >= 7` against `canvas`                                           |
| **Brick Chord**         | `brick1`–`brick6`                        | 6-color hexagonal hue chord (`+30°`, `+90°`, `+150°`, `-150°`, `-90°`, `-30°`) around `brand`, each with `contrast >= 4.5` against `canvas` |
| **Rule & Status**       | `gravity`, `portal`, `danger`, `success` | `gravity` (`+135°`) and `portal` (`-135°`) around `brand`; `danger` and `success` locked to semantic reference hues, all `contrast >= 4.5`  |

Every exported token also carries a strict sRGB gamut constraint (`gamut <token> <= 0 weight 30`) so colors stay vivid without clipping out of sRGB.

Nine themes are defined in `theme.themecad.js`:

- **Dark themes (7):** `synthwave` (default), `blueprint`, `forest`, `rosewood`, `amberCrt`, `solstice`, `highContrast`
- **Light themes (2):** `terracotta`, `matcha`

### 2. Generated Artifacts (`tokens.css`, `themes.js`, `theme-paths.js`)

Running ThemeCAD produces three files consumed at runtime:

- **`tokens.css`** — Static CSS custom properties (`--color-canvas`, `--color-brand`, `--color-brick-1`, etc.) in `oklch(...)` format for `:root`, `[data-theme="<id>"]`, and `.theme-<id>`.
- **`themes.js`** — ES module manifest exporting `themes`, `defaultTheme`, and `applyTheme(id)`. `src/main.js` uses `themes` to dynamically populate the **Spectrum** picker with live color swatches (`canvas`, `brand`, `accent`) and persist the user's choice in `localStorage`.
- **`theme-paths.js`** — Generated by `scripts/build-theme-paths.mjs` using `.themecad/themecad.mjs interpolate` (`--tolerance 0.05 --max-depth 4 --max-keyframes 24`). It pre-computes adaptive keyframe paths across cross-polarity edges and filters out any local-minimum outliers that fail WCAG contrast or canvas chroma checks.

### 3. Live Color Graph (`src/color/chromaticGraph.js` & `src/color/oklab.js`)

At runtime, `ChromaticGraph` parses each theme's `oklch(...)` strings from `themes.js` into Cartesian OKLab `{ L, a, b }` objects and treats the nine solved themes as vertices in a graph:

- **Same-polarity adjacency (`GRAPH_EDGES`)**: Dark themes connect to dark themes, and light themes (`terracotta` ↔ `matcha`) connect to each other. Cross-polarity (dark ↔ light) live drift is deliberately prevented by `isTransitionAllowed()` because the WCAG contrast manifold is topologically disconnected across mid-gray.
- **Polar OKLCH interpolation (`lerpOklch`)**: Same-polarity transitions interpolate lightness, chroma, and shortest-arc hue angle in polar OKLCH rather than straight-line Cartesian OKLab, preventing colors from desaturating through muddy gray when hues are far apart.
- **Gameplay drivers**:
  - **Level biomes (`setBiome`)**: Each of the 10 levels in `src/game/levels.js` specifies a 2–5 vertex biome (e.g., Level 1: `['synthwave', 'blueprint']`; Level 2: `['matcha', 'terracotta']`; Level 10: 5-theme cycle). The graph drifts smoothly along biome edges over time.
  - **Paddle bounces (`triggerPaddleShift`)**: Every paddle hit snapshots `this.current` into `_fromPalette` and glides briskly to a neighboring vertex (left-edge hits step backward, right-edge hits step forward) with a brief `paddleFlash` and shockwave ripple.
  - **Combo momentum & surges (`triggerComboSurge`)**: Higher combos accelerate edge traversal (`driftSpeed`) and blend up to 28% toward a polarity-matched high-energy vertex (`synthwave` for dark themes, `matcha` for light themes), with a celebratory vertex shift every 5× combo.
  - **Danger proximity**: As advancing invader rows approach the danger line, `dangerWeight` blends up to 55% toward a polarity-matched warning vertex (`rosewood` for dark themes, `terracotta` for light themes).
  - **Prism bricks, Nova blasts & wrap portals**: Breaking a Prism brick (`triggerPrismShift`) or detonating a Nova brick (`triggerNovaShift`) triggers a zero-jump boosted glide to a new neighboring vertex with decaying color boosts; wrap portals (`triggerPortalWarp`) add a portal hue pulse and transition boost; powerups trigger a `powerupBoost` pulse on `paddle` and `accent`.
- **Dual output (Canvas + DOM)**:
  - `GameRenderer` (`src/render/renderer.js`) reads `colorGraph.get(token, alpha)` and `colorGraph.getBrickColor(slot, hpRatio)` every frame to paint the playfield, 6-color bricks, gravity wells, portals, paddle, ball, and particles.
  - Every `50 ms` (~20 Hz), `ChromaticGraph.update()` syncs all 21 `--color-*` variables and `color-scheme` onto `document.documentElement.style` so the HUD, overlays, and `<tartlet-player>` breathe continuously without layout thrashing.
- **Lock Theme**: Enabling **Lock Theme** in the **Spectrum** menu calls `colorGraph.setLocked(true)`, removes inline `:root` overrides, and hands control back to ThemeCAD's static `[data-theme]` rules in `tokens.css` (ideal for static **High Contrast** play).

---

## Part 2: Tartlet — Adaptive Soundtrack & Procedural SFX

### 1. Adaptive Soundtrack (`audio/soundtrack.tartlet`)

The background music is a 50-line Tartlet pattern script running at `116 / 4` cycles per minute in D minor with five layered voices:

- **`drums`**: Euclidean kick `bd(3,8)`, snare `[~ sd]*2`, and eighth-note hi-hats `hh*8`.
- **`bass`**: Sawtooth bassline (`d2 f2 c2 bb1 a1`) routed through a resonant low-pass filter (`lpf(filterHz).lpq(3)`).
- **`chords`**: Slow triangle-wave pad with reverb depth driven by `spaceAmt`.
- **`arp`**: Stereopanning D-minor sine arpeggio with feedback delay, reversing every 4 cycles, with gain controlled by `energyLvl` and filter controlled by `filterHz`.
- **`tension`**: Upper-register triangle motif gated by `tensionLvl` and `spaceAmt`.

Four live parameters are declared via `param(name, default, min, max)`:

| Parameter | Range         | Default | Gameplay Mapping (`AudioManager.update`)                                                                            |
| --------- | ------------- | ------- | ------------------------------------------------------------------------------------------------------------------- |
| `cutoff`  | `350–4200 Hz` | `1200`  | Drops to `680 Hz` during Time Dilation; otherwise opens with `1050 + combo * 210 + danger * 850` (capped at `4000`) |
| `energy`  | `0.15–0.95`   | `0.45`  | Climbs with `0.32 + combo * 0.045 + danger * 0.25` (capped at `0.92`)                                               |
| `space`   | `0.05–0.72`   | `0.28`  | Expands to `0.68` in Time Dilation, `0.48` when wrap portals are active, or `0.22 + gravityInfo.influence * 0.35`   |
| `tension` | `0.10–0.90`   | `0.20`  | Tracks advancing formation danger: `0.14 + danger * 0.72` (clamped to `0.12–0.88`)                                  |

### 2. Player Lifecycle & Gesture Unlock (`src/audio/audioManager.js`)

`AudioManager` registers the vendored `<tartlet-player>` custom element via `defineTartletPlayer()` from `vendor/tartlet-player.mjs`:

1. On startup, `src/main.js` preloads `./audio/soundtrack.tartlet` into `player.source` without starting audio.
2. On the first user gesture (clicking **Play Campaign**, clicking the canvas, pressing `Space`/`Enter`, or toggling **Sound**), `unlockAndStartMusic()` resumes the Web Audio context and calls `player.play()`.
3. During active gameplay, `AudioManager.update()` exponentially smooths (`k = 0.25`) the four target parameters and pushes them to `player.setParams(...)` at ~12 Hz (`0.085 s` interval) to keep scheduler updates light.
4. Clicking **Synth** in the top bar opens `#audio-drawer`, exposing the live `<tartlet-player>` UI so players can inspect, tweak, or watch parameters morph in real time.

### 3. Procedural SFX Engine (`src/audio/sfxEngine.js`)

Rather than shipping MP3 or WAV files, `SfxEngine` imports Tartlet's headless engine primitives (`AudioEngine`, `check`, `compile`, `locator`, `rat`, `eq`, `sub`, `toNumber`) from `vendor/tartlet-player.mjs` and uses three synthesis modes:

1. **Direct voice triggers (`engine.play(controls, time, dur)`)**:
   - **Brick hits (`playBrickHit`)**: Climbs a 14-note D-minor scale (`SCALE_NOTES`) with `combo`, pans across stereo based on horizontal brick position (`xNorm`), switches from `triangle` to `sawtooth` above combo 6, and adjusts `lpf` and `room` from combo, danger, and Time Dilation. Special bricks get distinct voicings: armored metallic square clinks, Nova sub-bass sawtooth blasts, and shimmering 3-note Prism arpeggios.
   - **Paddle, walls, portals & invader steps**: `playPaddleBounce`, `playWallBounce`, `playWrapWhoosh` (cross-panned stereo pair), and `playInvaderStep` (low sawtooth thump whose pitch and filter rise with `danger`).
2. **Compiled Tartlet pattern snippets (`_playPattern`)**:
   - Multi-note stingers for powerups (`playPowerup`), life loss / game over (`playLifeLost`), and level clear (`playLevelClear`) are written as inline Tartlet source strings, compiled once via `check()` + `compile()`, cached in a `Map`, and scheduled over cycle `[0, 1]`.
3. **Sustained polyphonic voice modulation (`noteOn` / `updateVoice` / `noteOff`)**:
   - When balls enter a gravity well, `updateGravityHum(influence, speedNorm)` opens a continuous `'gravity-hum'` sine voice on `<tartlet-player>` and smoothly modulates its MIDI pitch, low-pass cutoff, and gain (`0.06 s` ramp) until the ball leaves or gameplay pauses.

---

## Part 3: The ThemeCAD ↔ Tartlet Bridge

In `style.css`, `<tartlet-player>`'s theming API is mapped directly onto ThemeCAD's live CSS custom properties:

```css
tartlet-player {
  display: block;
  --tt-accent: var(--color-brand);
  --tt-accent-2: var(--color-accent);
  --tt-bg: var(--color-surface-2);
  --tt-fg: var(--color-text);
  --tt-muted: var(--color-text-muted);
  --tt-border: var(--color-border);
  --tt-error: var(--color-danger);
  --tt-warning: var(--color-gravity);
  --tt-info: var(--color-portal);
}
```

Because `ChromaticGraph` updates those `--color-*` tokens on `:root` at ~20 Hz, the Tartlet player drawer automatically adopts the current interpolated palette — including light themes (`terracotta`, `matcha`) and `highContrast` — with zero extra JavaScript glue.

---

## Authoring & Verification Commands

All tooling is vendored locally inside `.themecad/` and `.tartlet/` and exposed via `package.json` scripts:

| Command               | What it does                                                                                                                                                                                                                           |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run solve:theme` | Runs `.themecad/themecad.mjs solve theme.themecad.js --strict --json` to regenerate `tokens.css` and `themes.js` and verify all constraints pass strictly                                                                              |
| `npm run solve:paths` | Runs `scripts/build-theme-paths.mjs` to regenerate `theme-paths.js` via ThemeCAD's adaptive `interpolate` command                                                                                                                      |
| `npm run check:audio` | Validates `audio/soundtrack.tartlet` with `.tartlet/tartlet.mjs check` and simulates 8 cycles with `sanity`                                                                                                                            |
| `npm test`            | Runs the Playwright E2E suite (`tests/game.spec.js`), verifying ThemeCAD CSS tokens, all 9 themes + Lock Theme, WCAG contrast & chroma across all 10 levels, smooth Prism shifts, zero Tartlet diagnostics/worker errors, and gameplay |

---

## File Reference

- [`theme.themecad.js`](../theme.themecad.js) — Constraint-based OKLab palette specification for all 9 themes
- [`tokens.css`](../tokens.css) — Generated ThemeCAD CSS custom properties
- [`themes.js`](../themes.js) — Generated ThemeCAD theme manifest and `applyTheme()` helper
- [`theme-paths.js`](../theme-paths.js) — Generated ThemeCAD interpolated transition keyframes
- [`scripts/build-theme-paths.mjs`](../scripts/build-theme-paths.mjs) — Keyframe path generator & contrast/chroma health filter
- [`src/color/oklab.js`](../src/color/oklab.js) — OKLCH parsing, polar `lerpOklch`, OKLab tweaks, and CSS formatting
- [`src/color/chromaticGraph.js`](../src/color/chromaticGraph.js) — Runtime theme graph, gameplay drivers, and `:root` CSS sync
- [`audio/soundtrack.tartlet`](../audio/soundtrack.tartlet) — 5-track adaptive D-minor Tartlet soundtrack
- [`vendor/tartlet-player.mjs`](../vendor/tartlet-player.mjs) — Vendored `<tartlet-player>` custom element and headless Tartlet engine
- [`src/audio/audioManager.js`](../src/audio/audioManager.js) — Soundtrack loader, gesture unlock, and ~12 Hz parameter steering
- [`src/audio/sfxEngine.js`](../src/audio/sfxEngine.js) — Procedural Tartlet SFX, cached pattern stingers, and sustained gravity hum
