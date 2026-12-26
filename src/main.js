import { themes } from '../themes.js';
import { ChromaticGraph } from './color/chromaticGraph.js';
import { createThemeSync } from './color/themeSync.js';
import { AudioManager } from './audio/audioManager.js';
import { createAudioSync } from './audio/audioSync.js';
import { createUrlSettings, parsers } from './urlSettings.js';
import { createDifficultySync, DEFAULT_DIFFICULTY, normalizeDifficulty } from './difficultySync.js';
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
const classicBadge = document.getElementById('hud-classic-badge');
const difficultyBadge = document.getElementById('hud-difficulty-badge');
const comboEl = document.getElementById('hud-combo');
const pillGravity = document.getElementById('pill-gravity');
const pillWalls = document.getElementById('pill-walls');
const pillAdvance = document.getElementById('pill-advance');
const pillSpectrum = document.getElementById('pill-spectrum');

// Overlays & controls
const stageWrap = document.querySelector('.stage-wrap');
const overlay = document.getElementById('game-overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const overlayMeta = document.getElementById('overlay-meta');
const modeSwitcher = document.getElementById('mode-switcher');
const btnModeSignature = document.getElementById('btn-mode-signature');
const btnModeClassic = document.getElementById('btn-mode-classic');
const modeDesc = document.getElementById('mode-desc');
const difficultyPicker = document.getElementById('difficulty-picker');
const difficultySelect = document.getElementById('select-difficulty');
const primaryBtn = document.getElementById('btn-primary');
const overlaySecondaryRow = document.querySelector('.overlay-secondary-row');
const overlayMenuBtn = document.getElementById('btn-overlay-menu');
const overlayHelpBtn = document.getElementById('btn-overlay-help');
const pauseBtn = document.getElementById('btn-pause');
const muteBtn = document.getElementById('btn-mute');
const audioDrawerBtn = document.getElementById('btn-audio-drawer');
const audioDrawer = document.getElementById('audio-drawer');
const themeDropdown = document.querySelector('.theme-dropdown');
const themeMenu = document.getElementById('theme-list');
const lockThemeToggle = document.getElementById('toggle-lock-theme');
const helpBtn = document.getElementById('btn-help');
const helpModal = document.getElementById('help-modal');
const helpCloseBtn = document.getElementById('btn-help-close');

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

// Linkable URL settings (`?classic=1`, `?level=`, `?lockTheme=1`, `?difficulty=`)
const urlSettings = createUrlSettings({
  schema: {
    classic: {
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    level: {
      default: 1,
      parse: parsers.int(1, 99, 1),
    },
    lockTheme: {
      default: false,
      parse: parsers.bool,
      serialize: (v) => (v ? '1' : null),
    },
    difficulty: {
      default: DEFAULT_DIFFICULTY,
      parse: (raw) => normalizeDifficulty(raw),
      serialize: (v) => (v === DEFAULT_DIFFICULTY ? null : v),
    },
  },
});
const rawSearchParams = new URLSearchParams(window.location.search);
const initialUrlSettings = urlSettings.read();
const initialClassicMode = initialUrlSettings.classic || rawSearchParams.get('mode') === 'classic';
const shouldAutostart =
  parsers.bool(rawSearchParams.get('autostart') || '') || rawSearchParams.has('room');
let configuredStartLevel = initialUrlSettings.level;
let urlSyncReady = false;

// Site-wide 11-level difficulty sync (`cognotik:difficulty`, `cognotik:difficultychange`, `?difficulty=`)
let game = null;
function syncDifficultyUi(info) {
  if (difficultySelect && difficultySelect.value !== info.id) {
    difficultySelect.value = info.id;
  }
  if (difficultyBadge) {
    const isNormal = info.id === DEFAULT_DIFFICULTY;
    difficultyBadge.hidden = isNormal;
    difficultyBadge.textContent = info.label;
    difficultyBadge.title = `Difficulty: ${info.label}`;
  }
}

const difficultySync = createDifficultySync({
  onApply(info, { source }) {
    syncDifficultyUi(info);
    if (game) {
      game.setDifficulty(info.id);
    }
    if (urlSyncReady && (source === 'game' || source === 'bar' || source === 'storage')) {
      urlSettings.write({ difficulty: info.id });
    }
  },
});

if (difficultySelect) {
  difficultySync.populateSelect(difficultySelect);
  difficultySelect.addEventListener('change', (e) => {
    difficultySync.set(e.target.value);
  });
}

// Respect prefers-reduced-motion
const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
game = new GameState({
  colorGraph,
  audio,
  classicMode: initialClassicMode,
  difficulty: difficultySync.get(),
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

function syncClassicModeUi(classicModeOverride) {
  const isClassic =
    typeof classicModeOverride === 'boolean' ? classicModeOverride : Boolean(game?.classicMode);
  classicBadge.hidden = !isClassic;
  btnModeSignature.classList.toggle('active', !isClassic);
  btnModeSignature.setAttribute('aria-pressed', String(!isClassic));
  btnModeClassic.classList.toggle('active', isClassic);
  btnModeClassic.setAttribute('aria-pressed', String(isClassic));
  modeDesc.textContent = isClassic
    ? 'Static horizontal brick rows · flat paddle · straight-line speed progression'
    : 'Gravity wells · wrap portals · marching waves · powerup capsules';
}

function setClassicMode(enabled, { syncUrl = true } = {}) {
  const next = Boolean(enabled);
  game.setClassicMode(next);
  syncClassicModeUi();
  if (syncUrl && urlSyncReady) {
    urlSettings.write({ classic: next });
  }
}

btnModeSignature.addEventListener('click', () => setClassicMode(false));
btnModeClassic.addEventListener('click', () => setClassicMode(true));

if (initialUrlSettings.lockTheme) {
  lockThemeToggle.checked = true;
  colorGraph.setLocked(true);
}

if (configuredStartLevel !== 1) {
  game.loadLevel(configuredStartLevel, 'title');
}
syncClassicModeUi();
urlSyncReady = true;

lockThemeToggle.addEventListener('change', (e) => {
  colorGraph.setLocked(e.target.checked);
  urlSettings.write({ lockTheme: e.target.checked });
});

urlSettings.onNavigate((next) => {
  lockThemeToggle.checked = next.lockTheme;
  colorGraph.setLocked(next.lockTheme);
  const navParams = new URLSearchParams(window.location.search);
  const nextClassic = next.classic || navParams.get('mode') === 'classic';
  if (nextClassic !== game.classicMode) {
    setClassicMode(nextClassic, { syncUrl: false });
  }
  configuredStartLevel = next.level;
  if (next.level !== game.levelNumber) {
    game.loadLevel(next.level, game.phase === 'playing' ? 'playing' : 'title');
  }
  if (next.difficulty !== difficultySync.get()) {
    difficultySync.set(next.difficulty);
  }
});

// Help modal controls
let lastFocusBeforeHelp = null;
function openHelpModal() {
  if (!helpModal.hidden) return;
  lastFocusBeforeHelp = document.activeElement;
  if (game.phase === 'playing') {
    game.togglePause();
  }
  helpModal.hidden = false;
  helpCloseBtn.focus({ preventScroll: true });
}

function closeHelpModal() {
  if (helpModal.hidden) return;
  helpModal.hidden = true;
  if (lastFocusBeforeHelp && typeof lastFocusBeforeHelp.focus === 'function') {
    lastFocusBeforeHelp.focus({ preventScroll: true });
  }
  lastFocusBeforeHelp = null;
}

helpBtn.addEventListener('click', () => {
  if (helpModal.hidden) openHelpModal();
  else closeHelpModal();
});
overlayHelpBtn.addEventListener('click', () => openHelpModal());
helpCloseBtn.addEventListener('click', () => closeHelpModal());
helpModal.addEventListener('click', (e) => {
  if (e.target === helpModal) closeHelpModal();
});

overlayMenuBtn.addEventListener('click', () => {
  game.loadLevel(configuredStartLevel, 'title');
});

// Overlay management
function syncOverlay(state = game) {
  const { phase, levelConfig, score, highScore, classicMode } = state;
  syncClassicModeUi(classicMode);
  if (urlSyncReady) {
    urlSettings.write({ level: state.levelNumber, classic: classicMode });
  }
  if (phase === 'playing') {
    overlay.hidden = true;
    pauseBtn.textContent = 'Pause';
    return;
  }

  overlay.hidden = false;
  if (phase === 'title') {
    overlayTitle.textContent = 'Chromatic Breakout';
    overlaySubtitle.textContent = classicMode
      ? 'Pure classic Breakout — static horizontal brick rows, flat paddle reflection, and progressive ball speed.'
      : 'Dynamic OKLab color spectrums, adaptive Tartlet audio, creative gravity fields, wrap portals, and advancing block formations.';
    overlayMeta.textContent = `Best (${classicMode ? 'Classic' : 'Signature'}): ${highScore.toLocaleString()}  •  Move: Mouse / Touch / A-D / ←-→  •  Launch: Click or Space`;
    modeSwitcher.hidden = false;
    modeDesc.hidden = false;
    difficultyPicker.hidden = false;
    primaryBtn.textContent = classicMode ? 'Play Classic' : 'Play Campaign';
    primaryBtn.hidden = false;
    overlaySecondaryRow.hidden = false;
    overlayMenuBtn.hidden = true;
    overlayHelpBtn.hidden = false;
  } else if (phase === 'levelIntro') {
    overlayTitle.textContent = `Level ${levelConfig.id}: ${levelConfig.title}`;
    overlaySubtitle.textContent = levelConfig.subtitle;
    overlayMeta.textContent = `${state.gravity.getLabel()}  •  ${state.boundaries.getLabel()}  •  ${state.formation.getLabel()}`;
    modeSwitcher.hidden = true;
    modeDesc.hidden = true;
    difficultyPicker.hidden = true;
    primaryBtn.hidden = true;
    overlaySecondaryRow.hidden = true;
  } else if (phase === 'paused') {
    overlayTitle.textContent = 'Paused';
    overlaySubtitle.textContent = `${classicMode ? 'Classic · ' : ''}Level ${levelConfig.id}: ${levelConfig.title}`;
    overlayMeta.textContent = `Score: ${score.toLocaleString()}  •  High: ${highScore.toLocaleString()}`;
    modeSwitcher.hidden = true;
    modeDesc.hidden = true;
    difficultyPicker.hidden = true;
    primaryBtn.textContent = 'Resume';
    primaryBtn.hidden = false;
    overlaySecondaryRow.hidden = false;
    overlayMenuBtn.hidden = false;
    overlayHelpBtn.hidden = false;
    pauseBtn.textContent = 'Resume';
  } else if (phase === 'levelClear') {
    overlayTitle.textContent = `Level ${levelConfig.id} Clear!`;
    overlaySubtitle.textContent = classicMode
      ? 'Wall cleared — advancing to next classic stage...'
      : 'Spectrum synchronized — advancing to next arena...';
    overlayMeta.textContent = `Score: ${score.toLocaleString()}`;
    modeSwitcher.hidden = true;
    modeDesc.hidden = true;
    difficultyPicker.hidden = true;
    primaryBtn.hidden = true;
    overlaySecondaryRow.hidden = true;
  } else if (phase === 'gameOver') {
    overlayTitle.textContent = 'Game Over';
    overlaySubtitle.textContent = `Reached ${classicMode ? 'Classic ' : ''}Level ${levelConfig.id}: ${levelConfig.title}`;
    overlayMeta.textContent = `Final Score: ${score.toLocaleString()}  •  Best: ${highScore.toLocaleString()}`;
    modeSwitcher.hidden = false;
    modeDesc.hidden = false;
    difficultyPicker.hidden = false;
    primaryBtn.textContent = 'Play Again';
    primaryBtn.hidden = false;
    overlaySecondaryRow.hidden = false;
    overlayMenuBtn.hidden = false;
    overlayHelpBtn.hidden = false;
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

canvas.addEventListener('pointercancel', () => {
  game.pointerX = null;
});

// Keyboard controls
window.addEventListener('keydown', async (e) => {
  const active = document.activeElement;
  const isFormField =
    active &&
    (active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT' ||
      active.isContentEditable);

  // Escape always closes topmost modal/drawer first, then toggles pause
  if (e.key === 'Escape') {
    if (!helpModal.hidden) {
      e.preventDefault();
      closeHelpModal();
      return;
    }
    if (themeDropdown?.open) {
      e.preventDefault();
      themeDropdown.open = false;
      return;
    }
    if (!audioDrawer.hidden) {
      e.preventDefault();
      audioDrawer.hidden = true;
      audioDrawerBtn.setAttribute('aria-expanded', 'false');
      return;
    }
    if (isFormField) {
      active.blur();
      return;
    }
    game.togglePause();
    return;
  }

  // Never fire single-key shortcuts inside form fields or with browser modifiers
  if (isFormField) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === '?' || e.key === 'F1') {
    e.preventDefault();
    if (helpModal.hidden) openHelpModal();
    else closeHelpModal();
    return;
  }

  if (!helpModal.hidden) return;

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    if (e.key === 'ArrowLeft' && game.phase === 'playing') e.preventDefault();
    game.keys.left = true;
    game.pointerX = null;
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    if (e.key === 'ArrowRight' && game.phase === 'playing') e.preventDefault();
    game.keys.right = true;
    game.pointerX = null;
  } else if (e.key === ' ' || e.key === 'Enter') {
    if (active?.tagName === 'BUTTON' && !active.hidden && active.offsetParent !== null) return;
    e.preventDefault();
    await audio.unlockAndStartMusic();
    if (game.phase === 'title' || game.phase === 'gameOver') {
      game.startNewGame(configuredStartLevel);
    } else {
      game.launchBalls();
    }
  } else if (e.key === 'p' || e.key === 'P') {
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

// Auto-pause on background tab switch & prevent stuck keys on blur
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.keys.left = false;
    game.keys.right = false;
    if (game.phase === 'playing') {
      game.togglePause();
    }
  }
});

window.addEventListener('blur', () => {
  game.keys.left = false;
  game.keys.right = false;
});

window.addEventListener('resize', () => renderer.resize());
if (typeof ResizeObserver !== 'undefined' && stageWrap) {
  const ro = new ResizeObserver(() => renderer.resize());
  ro.observe(stageWrap);
}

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
if (shouldAutostart) {
  game.startNewGame(configuredStartLevel);
} else if (!primaryBtn.hidden) {
  primaryBtn.focus({ preventScroll: true });
}
loop.start();

// Expose state for automated Playwright testing and inspection
window.__chromatic = {
  game,
  colorGraph,
  audio,
  themeSync,
  audioSync,
  difficultySync,
  urlSettings,
};

// Standardized read-only playtest observation adapter (visible state only; no cheating)
window.__cognotikPlaytest = Object.freeze({
  version: 1,
  gameId: 'chromatic-breakout',
  getConfig() {
    const diffId = game.difficultyId || difficultySync.get();
    const params = new URLSearchParams();
    if (diffId && diffId !== DEFAULT_DIFFICULTY) params.set('difficulty', diffId);
    if (game.classicMode) params.set('classic', '1');
    if (game.levelNumber && game.levelNumber !== 1) params.set('level', String(game.levelNumber));
    const seed = new URLSearchParams(window.location.search).get('seed');
    if (seed) params.set('seed', seed);
    const qs = params.toString();
    const cfg = game.difficultyConfig || {};
    return {
      difficultyId: diffId,
      levelOrMode: game.classicMode ? `classic-L${game.levelNumber}` : `L${game.levelNumber}`,
      seed: seed || undefined,
      params: {
        ballSpeedScale: cfg.ballSpeedScale,
        paddleWidth: cfg.paddleWidth,
        startingLives: cfg.startingLives,
        extraLifeScore: cfg.extraLifeScore,
      },
      shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
    };
  },
  getPhase() {
    if (game.phase === 'levelClear' || game.phase === 'victory') return 'won';
    if (game.phase === 'gameOver') return 'lost';
    if (game.phase === 'paused') return 'paused';
    if (game.phase === 'title') return 'title';
    return 'playing';
  },
  getMetrics() {
    const totalBricks = game.bricks.filter((b) => !b.indestructible).length;
    const remaining = game.bricks.filter((b) => b.alive && !b.indestructible).length;
    const progress = totalBricks > 0 ? (totalBricks - remaining) / totalBricks : 0;
    const startLives = game.difficultyConfig?.startingLives ?? 3;
    return {
      score: game.score,
      elapsedMs: Math.round((game.levelTime ?? 0) * 1000),
      lives: game.lives,
      moves: game.paddleHits ?? 0,
      progress: Math.max(0, Math.min(1, progress)),
      mistakes: Math.max(0, startLives - game.lives),
      custom: { level: game.levelNumber, bricksRemaining: remaining, combo: game.combo },
    };
  },
  getVisibleState() {
    const rect = canvas.getBoundingClientRect();
    return {
      worldWidth: WORLD_WIDTH,
      canvasRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      paddle: { x: game.paddle.x, y: game.paddle.y, w: game.paddle.w },
      balls: game.balls.map((b) => ({
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        stuck: Boolean(b.stuck),
      })),
      powerups: game.powerups.filter((p) => p.alive).map((p) => ({ x: p.x, y: p.y, type: p.type })),
      bricksRemaining: game.bricks.filter((b) => b.alive && !b.indestructible).length,
    };
  },
});
