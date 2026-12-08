import { themes } from '../themes.js';
import { ChromaticGraph } from './color/chromaticGraph.js';
import { createThemeSync } from './color/themeSync.js';
import { AudioManager } from './audio/audioManager.js';
import { createAudioSync } from './audio/audioSync.js';
import { createUrlSettings, parsers } from './urlSettings.js';
import { GameLoop } from './engine/loop.js';
import { GameRenderer } from './render/renderer.js';
import { GameState } from './game/state.js';
import { WORLD_WIDTH } from './game/entities.js';

const canvas = document.getElementById('game-canvas');
const tartletPlayer = document.getElementById('soundtrack-player');

// HUD elements
const scoreEl = document.getElementById('hud-score');
const highEl = document.getElementById('hud-high');
const livesEl = document.getElementById('hud-lives');
const levelEl = document.getElementById('hud-level');
const comboEl = document.getElementById('hud-combo');
const pillGravity = document.getElementById('pill-gravity');
const pillWalls = document.getElementById('pill-walls');
const pillAdvance = document.getElementById('pill-advance');
const pillSpectrum = document.getElementById('pill-spectrum');

// Overlays & controls
const overlay = document.getElementById('game-overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const overlayMeta = document.getElementById('overlay-meta');
const primaryBtn = document.getElementById('btn-primary');
const pauseBtn = document.getElementById('btn-pause');
const muteBtn = document.getElementById('btn-mute');
const audioDrawerBtn = document.getElementById('btn-audio-drawer');
const audioDrawer = document.getElementById('audio-drawer');
const themeMenu = document.getElementById('theme-list');
const lockThemeToggle = document.getElementById('toggle-lock-theme');

// Initialize core systems
const colorGraph = new ChromaticGraph();
const audio = new AudioManager(tartletPlayer);
const renderer = new GameRenderer(canvas);

// Site-wide audio preference sync (`cognotik:audio` + `cognotik:audiochange`)
const audioSync = createAudioSync({
  onApply: (prefs) => {
    audio.applyPrefs(prefs);
    muteBtn.textContent = prefs.muted ? 'Sound: Off' : 'Sound: On';
    muteBtn.setAttribute('aria-pressed', String(prefs.muted));
  },
});

// Linkable URL settings (`?level=`, `?lockTheme=1`)
const urlSettings = createUrlSettings({
  schema: {
    level: {
      default: 1,
      parse: parsers.int(1, 99, 1),
    },
    lockTheme: {
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
  },
});
const initialUrlSettings = urlSettings.read();
let configuredStartLevel = initialUrlSettings.level;
let urlSyncReady = false;

// Respect prefers-reduced-motion
const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
const game = new GameState({
  colorGraph,
  audio,
  onStateChange: syncOverlay,
});
game.effects.reducedMotion = motionMedia.matches;
motionMedia.addEventListener('change', (e) => {
  game.effects.reducedMotion = e.matches;
});

// Preload soundtrack text (playback remains locked until user gesture)
audio.loadSoundtrack('./audio/soundtrack.tartlet');

// Build extensible theme switcher dynamically from ThemeCAD's themes.js manifest
let themeSync;
function updateThemePickerActive(activeId) {
  for (const el of themeMenu.querySelectorAll('.theme-option')) {
    el.classList.toggle('active', el.dataset.themeId === activeId);
  }
}

function buildThemePicker() {
  themeMenu.innerHTML = '';
  for (const t of themes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-option';
    btn.dataset.themeId = t.id;

    const chips = document.createElement('span');
    chips.className = 'theme-chips';
    for (const swatchKey of ['canvas', 'brand', 'accent']) {
      const dot = document.createElement('i');
      dot.style.background = t.swatches[swatchKey];
      chips.append(dot);
    }

    const label = document.createElement('span');
    label.textContent = t.label;

    btn.append(chips, label);
    btn.addEventListener('click', () => {
      themeSync.select(t.id);
    });
    themeMenu.append(btn);
  }

  themeSync = createThemeSync({
    gameId: 'chromatic-breakout',
    themes,
    legacyStorageKeys: ['chromatic-theme'],
    onApply: (themeId) => {
      colorGraph.selectTheme(themeId);
      updateThemePickerActive(themeId);
    },
  });
}
buildThemePicker();

if (initialUrlSettings.lockTheme) {
  lockThemeToggle.checked = true;
  colorGraph.setLocked(true);
}

if (configuredStartLevel !== 1) {
  game.loadLevel(configuredStartLevel, 'title');
}
urlSyncReady = true;

lockThemeToggle.addEventListener('change', (e) => {
  colorGraph.setLocked(e.target.checked);
  urlSettings.write({ lockTheme: e.target.checked });
});

urlSettings.onNavigate((next) => {
  lockThemeToggle.checked = next.lockTheme;
  colorGraph.setLocked(next.lockTheme);
  configuredStartLevel = next.level;
  if (next.level !== game.levelNumber) {
    game.loadLevel(next.level, game.phase === 'playing' ? 'playing' : 'title');
  }
});

// Overlay management
function syncOverlay(state = game) {
  const { phase, levelConfig, score, highScore } = state;
  if (urlSyncReady) {
    urlSettings.write({ level: state.levelNumber });
  }
  if (phase === 'playing') {
    overlay.hidden = true;
    pauseBtn.textContent = 'Pause';
    return;
  }

  overlay.hidden = false;
  if (phase === 'title') {
    overlayTitle.textContent = 'Chromatic Breakout';
    overlaySubtitle.textContent =
      'Dynamic OKLab color spectrums, adaptive Tartlet audio, creative gravity fields, wrap portals, and advancing block formations.';
    overlayMeta.textContent = 'Move: Mouse / Touch / A-D / ←-→  •  Launch: Click or Space  •  Pause: P';
    primaryBtn.textContent = 'Play Campaign';
    primaryBtn.hidden = false;
  } else if (phase === 'levelIntro') {
    overlayTitle.textContent = `Level ${levelConfig.id}: ${levelConfig.title}`;
    overlaySubtitle.textContent = levelConfig.subtitle;
    overlayMeta.textContent = `${state.gravity.getLabel()}  •  ${state.boundaries.getLabel()}  •  ${state.formation.getLabel()}`;
    primaryBtn.hidden = true;
  } else if (phase === 'paused') {
    overlayTitle.textContent = 'Paused';
    overlaySubtitle.textContent = `Level ${levelConfig.id}: ${levelConfig.title}`;
    overlayMeta.textContent = `Score: ${score.toLocaleString()}  •  High: ${highScore.toLocaleString()}`;
    primaryBtn.textContent = 'Resume';
    primaryBtn.hidden = false;
    pauseBtn.textContent = 'Resume';
  } else if (phase === 'levelClear') {
    overlayTitle.textContent = `Level ${levelConfig.id} Clear!`;
    overlaySubtitle.textContent = 'Spectrum synchronized — advancing to next arena...';
    overlayMeta.textContent = `Score: ${score.toLocaleString()}`;
    primaryBtn.hidden = true;
  } else if (phase === 'gameOver') {
    overlayTitle.textContent = 'Game Over';
    overlaySubtitle.textContent = `Reached Level ${levelConfig.id}: ${levelConfig.title}`;
    overlayMeta.textContent = `Final Score: ${score.toLocaleString()}  •  Best: ${highScore.toLocaleString()}`;
    primaryBtn.textContent = 'Play Again';
    primaryBtn.hidden = false;
  }
}

// Primary action button (also serves as Web Audio user gesture)
primaryBtn.addEventListener('click', async () => {
  primaryBtn.blur();
  await audio.unlockAndStartMusic();
  if (game.phase === 'title' || game.phase === 'gameOver') {
    game.startNewGame(configuredStartLevel);
  } else if (game.phase === 'paused') {
    game.togglePause();
  }
});

pauseBtn.addEventListener('click', () => {
  if (game.phase === 'playing' || game.phase === 'paused') {
    game.togglePause();
  }
});

muteBtn.addEventListener('click', async () => {
  const next = audioSync.toggleMute();
  if (!next.muted && !audio.unlocked) {
    await audio.unlockAndStartMusic();
  }
});

audioDrawerBtn.addEventListener('click', () => {
  const open = !audioDrawer.hidden;
  audioDrawer.hidden = open;
  audioDrawerBtn.setAttribute('aria-expanded', String(!open));
});

// Pointer & touch controls mapped into logical canvas coordinates
function updatePointerFromClient(clientX) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0) return;
  game.pointerX = ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
}

canvas.addEventListener('pointermove', (e) => {
  updatePointerFromClient(e.clientX);
});

canvas.addEventListener('pointerdown', async (e) => {
  updatePointerFromClient(e.clientX);
  await audio.unlockAndStartMusic();
  if (game.phase === 'title' || game.phase === 'gameOver') {
    game.startNewGame(configuredStartLevel);
  } else {
    game.launchBalls();
  }
});

// Keyboard controls
window.addEventListener('keydown', async (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    game.keys.left = true;
    game.pointerX = null;
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    game.keys.right = true;
    game.pointerX = null;
  } else if (e.key === ' ' || e.key === 'Enter') {
    const active = document.activeElement;
    if (active?.tagName === 'BUTTON' && !active.hidden && active.offsetParent !== null) return;
    e.preventDefault();
    await audio.unlockAndStartMusic();
    if (game.phase === 'title' || game.phase === 'gameOver') {
      game.startNewGame(configuredStartLevel);
    } else {
      game.launchBalls();
    }
  } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
    game.togglePause();
  } else if (e.key === 'm' || e.key === 'M') {
    const next = audioSync.toggleMute();
    if (!next.muted && !audio.unlocked) {
      await audio.unlockAndStartMusic();
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    game.keys.left = false;
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    game.keys.right = false;
  }
});

window.addEventListener('resize', () => renderer.resize());

// HUD refresh throttled lightly per frame
let hudAccum = 0;
function updateHud(dt) {
  hudAccum += dt;
  if (hudAccum < 0.08) return;
  hudAccum = 0;

  scoreEl.textContent = game.score.toLocaleString();
  highEl.textContent = game.highScore.toLocaleString();
  livesEl.textContent = '●'.repeat(Math.max(0, game.lives));
  levelEl.textContent = `${game.levelNumber} · ${game.levelConfig.title}`;
  comboEl.textContent = game.combo > 1 ? `×${game.combo}` : '—';
  comboEl.classList.toggle('hot', game.combo >= 4);

  pillGravity.textContent = game.gravity.getLabel();
  pillWalls.textContent = game.boundaries.getLabel();
  pillAdvance.textContent = game.formation.getLabel();
  pillSpectrum.textContent = colorGraph.getStatusLabel();
}

// Start fixed-timestep game loop
const loop = new GameLoop({
  fixedDt: 1 / 120,
  onUpdate: (dt) => {
    game.update(dt);
  },
  onRender: (frameDt) => {
    renderer.render(frameDt, game, colorGraph);
    updateHud(frameDt);
  },
});

syncOverlay(game);
loop.start();

// Expose state for automated Playwright testing and inspection
window.__chromatic = { game, colorGraph, audio, themeSync, audioSync, urlSettings };
