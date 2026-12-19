# Chromatic Breakout

[![CI](https://github.com/acharneski/chromatic-breakout/actions/workflows/ci.yml/badge.svg)](https://github.com/acharneski/chromatic-breakout/actions/workflows/ci.yml)
[![Play on GitHub Pages](https://img.shields.io/badge/Play-GitHub%20Pages-brightgreen)](https://acharneski.github.io/chromatic-breakout/)
[![Cognotik Games](https://img.shields.io/badge/Arcade-Cognotik%20Games-blue)](https://games.cognotik.com/games/chromatic-breakout/)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)

> **Bounce a glowing ball off your paddle to smash walls of bricks while live OKLab colors and procedural music shift with your combos, gravity wells, wrap-around portals, and marching brick waves.**

![Chromatic Breakout screenshot](demo/series/01-first-light/screenshots/03-live-rally.webp)

## Play Online

- **Play this repo (GitHub Pages):** https://acharneski.github.io/chromatic-breakout/
- **Play in the arcade:** https://games.cognotik.com/games/chromatic-breakout/
- **Player guide & game overview:** See [`COGNOTIK.md`](COGNOTIK.md).

## Quick Start (Local Development)

Requires **Node.js 20+** ([download here](https://nodejs.org/)).

```bash
git clone https://github.com/acharneski/chromatic-breakout.git
cd chromatic-breakout
./setup
./serve
```

Open **http://localhost:8080** in your browser.
_(On Windows PowerShell/CMD, run `npm run setup` and `npm run serve`.)_

## Fork & Make It Yours

This repo is designed to be forked, customized, and self-hosted for free on GitHub Pages:

1. Click **Fork** at the top right of this repository.
2. In your fork, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any change to `main` — your live playable version will automatically deploy to `https://<your-username>.github.io/chromatic-breakout/`!

### Easy First Tweaks (5-Minute Experiments)

- **Design a custom brick arena:** Edit the ASCII grids in `src/game/levels.js` (`1`–`6` standard, `A`/`H` armored, `P` prism, `N` nova, `X` bumper) and adjust `gravity`, `walls`, or `advance` rules.
- **Tune ball speed and paddle feel:** Adjust `MIN_BALL_SPEED`, `MAX_BALL_SPEED`, and bounce angles in `src/engine/physics.js`, or paddle dimensions in `src/game/entities.js`.
- **Rebalance powerup drops:** Edit drop weights in `POWERUP_TYPES` inside `src/game/powerups.js`.
- **Remix colors or music:** Edit `theme.themecad.js` and run `npm run solve:theme`, or tweak `audio/soundtrack.tartlet` and validate with `npm run check:audio`.

## Project Map

```text
├── index.html          # Main entry page & HUD shell
├── style.css           # Layout & theme-aware UI styles
├── src/
│   ├── engine/         # Pure physics, gravity fields, boundaries & loop (unit-tested)
│   ├── game/           # Entities, levels, formation waves, powerups & game state
│   ├── color/          # OKLab math, Chromatic Graph interpolation & theme sync
│   ├── audio/          # Tartlet adaptive music & procedural Web Audio SFX
│   ├── render/         # Canvas renderer & particle/trail effects
│   └── main.js         # Entrypoint wiring input, HUD & modals
├── audio/              # Tartlet procedural soundtrack (.tartlet)
├── tests/              # Fast unit tests (*.test.js) & Playwright specs (*.spec.js)
├── e2e/                # Narrated demo recording suite
├── theme.themecad.js   # ThemeCAD color palette definitions
├── COGNOTIK.md         # Player-facing arcade description
├── setup / serve / build / test / check  # Standard lifecycle scripts
└── .github/workflows/  # CI validation & GitHub Pages auto-deploy
```

## Scripts

| Command   | Windows / npm   | What it does                                            |
| :-------- | :-------------- | :------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies       |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`      |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`              |
| `./check` | `npm run check` | Runs format, lint, theme/audio checks, tests, and build |

## Contributing & License

Ideas, bug reports, custom arenas, and pull requests are all welcome! See [`CONTRIBUTING.md`](CONTRIBUTING.md) for a beginner-friendly walkthrough.

Licensed under the [Apache License 2.0](LICENSE).
