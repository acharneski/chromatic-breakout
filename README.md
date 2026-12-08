# Chromatic Breakout

Breakout, reimagined with live perceptual color graphs, adaptive synth audio, creative gravity fields, wrap-around portals, and advancing block formations.

## What is this?

Classic Breakout is a clean loop — bounce a ball, clear a wall of bricks, catch powerups — which makes it an ideal canvas for twisting the rules of physics, color, and sound all at once. **Chromatic Breakout** pairs a 10-level curated campaign (followed by an escalating Endless Chromatic Loop) with two live reactive systems:

- **A dynamic color-spectrum graph** built from [ThemeCAD](https://pcad.cognotik.com/onboarding.html) palettes interpolated in perceptual OKLab space, where the entire arena and UI shift continuously in response to your play.
- **An adaptive soundtrack and procedural SFX engine** powered by [Tartlet](https://tartlet.cognotik.com/onboarding.html), whose synth filter cutoff, energy, stereo space, and harmonic tension morph in real time with your combo, ball speed, gravity influence, and danger level.

## Color as gameplay feedback

Rather than picking a single static palette, Chromatic Breakout treats nine ThemeCAD-solved themes — **Synthwave**, **Blueprint**, **Forest**, **Rosewood**, **Amber CRT**, **Solstice**, **Terracotta**, **Matcha**, and **High Contrast** — as vertices in a connected color graph.

As you play, the renderer and HUD continuously interpolate along graph edges in OKLab space so contrast stays legible even mid-transition:

- **Level biomes** anchor each stage in its own pair or triad of palettes that drift over time, with a 6-color hexagonal brick chord solved per theme.
- **Paddle bounces** smoothly transition to a neighboring palette (left/right edge hits steer direction around the graph) with a subtle chromatic ripple.
- **Combo momentum & surges** accelerate traversal, pull toward higher-energy vertices, and trigger a chromatic surge every 5× combo.
- **Danger proximity** smoothly warms the arena toward Rosewood (or Terracotta in light themes) as advancing blocks approach the paddle line.
- **Prism bricks, Nova blasts & wrap portals** trigger immediate smooth chromatic glides and color-wave pulses across the arena.

Open the **Spectrum** menu in the top bar at any time to jump to a specific theme or enable **Lock Theme** to disable dynamic drift (including a dedicated High Contrast preset). For constraint rules, OKLCH interpolation, and graph details, see [ThemeCAD & Tartlet Architecture](./docs/tartlet-and-themecad.md#part-1-themecad--constraint-solved-perceptual-color).

## Adaptive Tartlet audio

Audio unlocks on your first click or keypress and runs entirely in the browser:

- The background soundtrack is driven by a live `<tartlet-player>` instance whose `cutoff`, `energy`, `space`, and `tension` parameters update continuously from gameplay state — opening up as combos climb, darkening during Time Dilation, widening through wrap portals, and building tension as blocks close in.
- A procedural Web Audio SFX layer adds pitch-scaled combo hits, prism chimes, nova blasts, portal warps, and a continuous hum that tracks gravity-well pull.
- Click **Synth** in the header to open the live Tartlet drawer and watch (or tweak) the adaptive soundtrack while you play, or press `M` to toggle sound. For parameter formulas, procedural SFX synthesis, and the ThemeCAD ↔ Tartlet styling bridge, see [ThemeCAD & Tartlet Architecture](./docs/tartlet-and-themecad.md#part-2-tartlet--adaptive-soundtrack--procedural-sfx).

## Special rules & mechanics

Each level layers new physical and tactical twists onto the classic formula:

- **Dynamic Gravity Fields**: Beyond classic Zero-G, arenas introduce uniform planetary gravity, point-mass attractors and repulsors (including orbiting twin wells), swirling vortices, rotating tidal fields, and reactive gravity whose polarity flips whenever you break a Prism brick.
- **Bounce, Wrap & Phased Walls**: Side walls can behave as standard reflectors, toroidal portals that wrap the ball cleanly to the opposite edge, or phased barriers that cycle between solid and portal states.
- **Advancing Formations**: Inspired by Space Invaders, later formations march down in rhythmic steps or creep steadily toward the danger line while swaying side to side.
- **Special Bricks**: Standard multi-slot bricks are joined by 2-HP and 3-HP **Armored** bricks, **Prism** bricks (spectrum leap + reactive gravity flip), **Nova** bricks (3×3 chain explosions), and indestructible **Bumpers**.
- **Powerups**: Destroyed bricks drop capsules for **Multi-Ball (`×3`)**, **Wide Paddle (`⇔`)**, **Prism Pierce (`◆`)**, **Phase Shield (`═`)**, **Zero-G Dampener (`◎`)**, and **Time Dilation (`◷`)**.

## Campaign & Endless Loop

The campaign introduces each rule in sequence across ten handcrafted stages:

1. **First Light** — Classic Zero-G arena; build combos to shift the spectrum.
2. **Wrap Horizon** — Toroidal side portals for cross-arena bank shots.
3. **Heavy Arc** — Planetary downward gravity bends every shot into a parabola.
4. **March of Prisms** — Stepped, swaying invader formation advancing toward the danger line.
5. **Singularity** — Central gravity well paired with wrap-around walls.
6. **Tidal Shift** — Rotating gravity tide, phased walls, and creeping blocks.
7. **Twin Orbit** — Orbiting attractor and repulsor wells with marching rows.
8. **Chromatic Vortex** — Swirling vortex currents, phased portals, and bumper-guarded armor.
9. **Invasion Cascade** — Prism breaks invert gravity polarity while the swarm marches.
10. **Spectrum Core** — Orbiting well, tidal pull, phased walls, and armored core combined.

Clearing Level 10 transitions seamlessly into the **Endless Chromatic Loop**, cycling through all ten arenas with faster descent speeds and reinforced pressure.

## Controls

- **Move Paddle**: Mouse, touch drag, `A` / `D`, or `←` / `→`
- **Launch Ball / Start**: Click, tap, `Space`, or `Enter`
- **Pause / Resume**: `P` or `Esc`
- **Mute / Unmute**: `M`

## Architecture & Technical Docs

For a deep dive into how Chromatic Breakout integrates **ThemeCAD** (constraint-solved OKLab palettes, `theme-paths.js`, and live `ChromaticGraph` interpolation) and **Tartlet** (adaptive `soundtrack.tartlet` parameter steering, headless procedural SFX, and CSS token bridging), plus CLI commands (`solve:theme`, `solve:paths`, `check:audio`), read:

- **[ThemeCAD & Tartlet Architecture (Markdown)](./docs/tartlet-and-themecad.md)**
- **[Interactive ThemeCAD-Styled Guide (HTML)](./docs/tartlet-and-themecad.html)** — also linked directly from the **Docs** button, **Spectrum** menu, and **Synth** drawer in the game UI.

No build step or external backend is required — Chromatic Breakout runs entirely client-side in any modern web browser.
