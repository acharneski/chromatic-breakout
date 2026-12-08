# Chromatic Breakout

**Breakout reimagined with live perceptual color graphs, adaptive synth audio, dynamic gravity fields, wrap-around portals, and advancing brick formations.**

## What is this?

**Chromatic Breakout** takes the familiar arcade loop of classic Breakout — bounce a ball, clear a wall of bricks, catch falling powerups — and turns color, sound, and physics into live gameplay feedback. You play through a 10-stage curated campaign that steadily layers new arena rules, followed by an escalating **Endless Chromatic Loop** that keeps cycling faster and tougher formations.

Every bounce, combo, portal warp, and advancing wave ripples through both the screen and the speakers. Standard multi-color bricks are joined by multi-hit **Armored** bricks, spectrum-shifting **Prism** bricks, chain-detonating **Nova** bricks, and indestructible **Bumpers**, while six powerups — **Multi-Ball**, **Wide Paddle**, **Prism Pierce**, **Phase Shield**, **Zero-G Dampener**, and **Time Dilation** — help you stay ahead of the field.

## The idea in brief

Instead of locking each level to a single static color scheme and background loop, Chromatic Breakout connects eleven constraint-solved [ThemeCAD](https://pcad.cognotik.com/onboarding.html) palettes into a perceptual OKLab color graph and pairs them with a procedural [Tartlet](https://tartlet.cognotik.com/onboarding.html) synth engine. Because transitions travel along verified OKLab paths, the arena can morph continuously from cool blues to neon synthwave or warm danger tones without ever losing contrast between ball, paddle, bricks, and UI.

At the same time, the soundtrack and sound effects are synthesized live in the browser. Combos brighten the synth filter, multiball stacks harmonies and echoes, powerups rotate the ball's lead timbre, and gravity wells add a continuous resonant hum as your shot curves around them.

## Why it's interesting

- **Color as live gameplay feedback.** Each stage anchors in its own biome of palettes that drift as you play. Paddle edge hits steer around the color graph, 5× combos trigger chromatic surges, Prism breaks glide smoothly into new palettes, and advancing blocks warm the arena as they near the danger line.
- **Physics that keep evolving across ten arenas.** Beyond classic Zero-G, levels introduce planetary downward gravity, central and orbiting point-mass gravity wells, swirling vortices, rotating tidal pulls, and reactive gravity whose polarity flips whenever you shatter a Prism brick.
- **Portals and marching formations.** Side walls switch between solid reflectors, toroidal wrap-around portals for cross-arena bank shots, and phased barriers that cycle between the two. Inspired by Space Invaders, later walls march downward in rhythmic steps or creep steadily toward your paddle.
- **Adaptive synth soundtrack you can inspect.** Click **Synth** in the top bar to open the live Tartlet drawer and watch the soundtrack respond to your rally in real time, or open **Spectrum** to jump to any of the eleven themes — including a **Lock Theme** toggle and a high-contrast **Hardcore Mode** palette.

### The 10-stage campaign

1. **First Light** — Classic Zero-G arena; build combos to drift across the spectrum.
2. **Wrap Horizon** — Toroidal side portals for cross-arena bank shots.
3. **Heavy Arc** — Planetary downward gravity bends every shot into a parabola.
4. **March of Prisms** — Stepped, swaying invader formation advancing toward the danger line.
5. **Singularity** — Central gravity well paired with wrap-around walls.
6. **Tidal Shift** — Rotating gravity tide, phased walls, and creeping blocks.
7. **Twin Orbit** — Orbiting attractor and repulsor wells with marching rows.
8. **Chromatic Vortex** — Swirling vortex currents, phased portals, and bumper-guarded armor.
9. **Invasion Cascade** — Prism breaks invert gravity polarity while the swarm marches.
10. **Spectrum Core** — Orbiting well, tidal pull, phased walls, and an armored chromatic core.

Clearing Level 10 transitions seamlessly into the **Endless Chromatic Loop**, cycling through all ten arenas with faster descent speeds and reinforced pressure.

## Who might enjoy this

- Fans of classic arcade brick-breakers looking for fresh physics twists, portals, and tactical formations.
- Players who love reactive audio-visual feedback where combos, danger, and powerups visibly and audibly transform the arena.
- Quick-session arcade players chasing high scores through the 10-level campaign and Endless Chromatic Loop, as well as anyone curious about perceptual OKLab color graphs and procedural Web Audio synthesis.

## Playing a game

Move the paddle with your **mouse**, **touch drag**, **`A` / `D`**, or **`←` / `→`**. Launch the ball or start a run with **click**, **tap**, **`Space`**, or **`Enter`**. Press **`P`** or **`Esc`** to pause, and **`M`** to mute or unmute audio.

Your current stage (`?level=`) and theme-lock preference (`?lockTheme=1`) stay synced in the page URL alongside site-wide theme and sound settings, so you can bookmark or share any starting arena directly. Chromatic Breakout runs entirely in any modern browser with zero installs — and for a deeper look at how its color and synth systems work, open the **Docs** link in the header.
