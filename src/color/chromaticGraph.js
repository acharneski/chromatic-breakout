import { themes, defaultTheme, applyTheme } from '../../themes.js';
import { themePaths } from '../../theme-paths.js';
import { parseOklchToOklab, lerpOklch, tweakOklab, oklabToCss } from './oklab.js';

/**
 * ChromaticGraph
 *
 * Treats ThemeCAD-solved themes as vertices in a perceptual color graph.
 * Continuously interpolates between vertices in OKLab space based on:
 *   - Level biome region (pairs/triads of solved themes)
 *   - Time / ambient orbital drift along graph edges
 *   - Combo momentum (shifts toward higher-energy neighboring vertices)
 *   - Invader danger proximity (pulls smoothly toward rosewood / danger energy)
 *   - Prism brick impulses (triggers a smooth wave-leap to a new graph vertex)
 *
 * Updates both an in-memory OKLab palette for the Canvas renderer AND
 * live CSS custom properties on `:root` so HUD + `<tartlet-player>` stay in sync.
 */

const TOKEN_MAP = {
  canvas: '--color-canvas',
  surface1: '--color-surface-1',
  surface2: '--color-surface-2',
  text: '--color-text',
  textMuted: '--color-text-muted',
  border: '--color-border',
  brand: '--color-brand',
  brandHover: '--color-brand-hover',
  link: '--color-link',
  accent: '--color-accent',
  onAccent: '--color-on-accent',
  paddle: '--color-paddle',
  ball: '--color-ball',
  brick1: '--color-brick-1',
  brick2: '--color-brick-2',
  brick3: '--color-brick-3',
  brick4: '--color-brick-4',
  brick5: '--color-brick-5',
  brick6: '--color-brick-6',
  gravity: '--color-gravity',
  portal: '--color-portal',
  danger: '--color-danger',
  warning: '--color-warning',
  success: '--color-success',
};

const TOKEN_KEYS = Object.keys(TOKEN_MAP);

// Graph adjacency: connects smoothly interpolable same-polarity themes.
// Cross-polarity (dark <-> light) transitions are forbidden because the WCAG
// contrast manifold is topologically disconnected across mid-gray.
const GRAPH_EDGES = {
  mainMenu: ['synthwave', 'hydroZone', 'solstice', 'jungleBiome'],
  synthwave: ['hydroZone', 'solstice', 'jungleBiome', 'rosewood', 'mainMenu'],
  hydroZone: ['synthwave', 'solstice', 'amberCrt', 'jungleBiome', 'mainMenu'],
  jungleBiome: ['synthwave', 'solstice', 'hydroZone', 'amberCrt', 'mainMenu'],
  rosewood: ['synthwave', 'amberCrt', 'solstice'],
  amberCrt: ['rosewood', 'hydroZone', 'jungleBiome', 'solstice'],
  solstice: ['synthwave', 'hydroZone', 'jungleBiome', 'rosewood', 'amberCrt', 'mainMenu'],
  newGame: ['questLog', 'powerUp'],
  questLog: ['powerUp', 'newGame'],
  powerUp: ['questLog', 'newGame'],
  hardcoreMode: ['mainMenu', 'synthwave', 'hydroZone'],
};

const MAX_SMOOTH_KEYFRAME_STEP = 0.25;

function clonePalette(palette) {
  const out = {};
  for (const key of TOKEN_KEYS) {
    const c = palette[key];
    out[key] = { L: c.L, a: c.a, b: c.b };
  }
  return out;
}

function isPathContinuous(keyframes) {
  if (!keyframes || keyframes.length < 2) return true;
  for (let i = 1; i < keyframes.length; i++) {
    const a = keyframes[i - 1].tokens;
    const b = keyframes[i].tokens;
    const polA = a.text[0] >= a.canvas[0];
    const polB = b.text[0] >= b.canvas[0];
    if (polA !== polB) return false;
    const dCanvas = Math.hypot(
      b.canvas[0] - a.canvas[0],
      b.canvas[1] - a.canvas[1],
      b.canvas[2] - a.canvas[2]
    );
    const dText = Math.hypot(b.text[0] - a.text[0], b.text[1] - a.text[1], b.text[2] - a.text[2]);
    if (dCanvas > MAX_SMOOTH_KEYFRAME_STEP || dText > MAX_SMOOTH_KEYFRAME_STEP) {
      return false;
    }
  }
  return true;
}

export class ChromaticGraph {
  constructor() {
    this.nodes = new Map();
    for (const t of themes) {
      const parsed = {};
      for (const key of TOKEN_KEYS) {
        const prop = TOKEN_MAP[key];
        parsed[key] = parseOklchToOklab(t.tokens[prop]);
      }
      this.nodes.set(t.id, {
        id: t.id,
        label: t.label,
        colorScheme: t.colorScheme,
        tokens: parsed,
      });
    }

    this.locked = false;
    this.lockedThemeId = defaultTheme;
    this.biomeNodes = ['synthwave', 'hydroZone'];
    this.activeVertex = defaultTheme;
    this.targetVertex = this.biomeNodes[1] || defaultTheme;
    this.edgeProgress = 0;
    this._fromPalette = null;

    // Live reactive drivers (smoothed)
    this.comboEnergy = 0;
    this.dangerWeight = 0;
    this.prismFlash = 0;
    this.powerupBoost = 0;
    this.paddleFlash = 0;
    this.portalWarp = 0;
    this.novaFlash = 0;
    this.transitionBoost = 0;
    this._paddleShiftCooldown = 0;
    this.time = 0;

    // Current interpolated OKLab palette and cached CSS strings
    this.current = {};
    this.css = {};
    this._domSyncAccum = 0;

    this._setPaletteFromNode(defaultTheme);
  }

  _setPaletteFromNode(id) {
    const node = this.nodes.get(id) || this.nodes.get(defaultTheme);
    for (const key of TOKEN_KEYS) {
      this.current[key] = { ...node.tokens[key] };
      this.css[key] = oklabToCss(this.current[key]);
    }
  }

  /**
   * Returns true iff transitioning between `idA` and `idB` is continuously smooth
   * (same light/dark polarity and no discontinuous keyframe jump).
   */
  isTransitionAllowed(idA, idB) {
    if (idA === idB) return true;
    const nodeA = this.nodes.get(idA);
    const nodeB = this.nodes.get(idB);
    if (!nodeA || !nodeB) return false;
    if (nodeA.colorScheme !== nodeB.colorScheme) return false;
    const key = idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
    const keyframes = themePaths[key];
    if (keyframes && !isPathContinuous(keyframes)) return false;
    return true;
  }

  /**
   * Return allowed smooth neighbors of `id` in the theme graph.
   */
  getAllowedNeighbors(id) {
    const raw = GRAPH_EDGES[id] || [];
    const allowed = raw.filter((n) => n !== id && this.isTransitionAllowed(id, n));
    if (allowed.length > 0) return allowed;
    // Fallback: any other theme with the same polarity
    const out = [];
    for (const otherId of this.nodes.keys()) {
      if (otherId !== id && this.isTransitionAllowed(id, otherId)) out.push(otherId);
    }
    return out;
  }

  /**
   * Configure the level's biome region (array of 2+ theme IDs).
   * Automatically filters out any forbidden/discontinuous transitions so every
   * level glides smoothly within a single continuous component of the theme graph.
   */
  setBiome(nodeIds) {
    const existing = (nodeIds || []).filter((id) => this.nodes.has(id));
    if (existing.length === 0) return;
    const anchor = existing[0];
    const compatible = existing.filter((id) => this.isTransitionAllowed(anchor, id));
    if (compatible.length < 2) {
      const neighbors = this.getAllowedNeighbors(anchor);
      if (neighbors.length > 0) compatible.push(neighbors[0]);
    }
    this.biomeNodes = compatible;
    if (!this.locked) {
      this.activeVertex = compatible[0];
      this.targetVertex = compatible[1] || compatible[0];
      this.edgeProgress = 0;
      this._fromPalette = null;
      this._setPaletteFromNode(this.activeVertex);
    }
  }

  /**
   * User selects a base theme from the theme picker.
   */
  selectTheme(id) {
    if (!this.nodes.has(id)) return;
    this.lockedThemeId = id;
    this.activeVertex = id;
    const neighbors = this.getAllowedNeighbors(id);
    this.targetVertex = neighbors[0] || id;
    this.edgeProgress = 0;
    this._fromPalette = null;
    applyTheme(id);
    this._setPaletteFromNode(id);
    this._clearInlineOverrides();
    const node = this.nodes.get(id);
    if (node && typeof document !== 'undefined') {
      document.documentElement.dataset.themeScheme = node.colorScheme;
    }
  }

  /**
   * Toggle whether dynamic color graph interpolation is locked to the chosen theme.
   */
  setLocked(locked) {
    this.locked = Boolean(locked);
    if (this.locked) {
      applyTheme(this.lockedThemeId);
      this._setPaletteFromNode(this.lockedThemeId);
      this._clearInlineOverrides();
    }
  }

  /**
   * Begin a smooth, zero-jump glide from the current palette to `nextTarget`.
   */
  _beginSmoothShift(nextTarget, { boost = 0.45 } = {}) {
    if (!nextTarget || !this.nodes.has(nextTarget)) return false;
    if (!this.isTransitionAllowed(this.activeVertex, nextTarget)) return false;
    this._fromPalette = clonePalette(this.current);
    this.targetVertex = nextTarget;
    this.edgeProgress = 0;
    this.transitionBoost = Math.max(this.transitionBoost, boost);
    return true;
  }

  /**
   * Pick a smooth neighboring vertex, optionally stepping forward (+1) or backward (-1).
   */
  _pickNextVertex({ direction = 0, excludeTarget = true } = {}) {
    const neighbors = this.getAllowedNeighbors(this.activeVertex);
    if (neighbors.length === 0) return null;
    const pool = excludeTarget ? neighbors.filter((n) => n !== this.targetVertex) : neighbors;
    const candidates = pool.length > 0 ? pool : neighbors;
    if (direction !== 0) {
      const idx = candidates.indexOf(this.targetVertex);
      const step = direction > 0 ? 1 : -1;
      const nextIdx =
        idx >= 0
          ? (idx + step + candidates.length) % candidates.length
          : direction > 0
            ? 0
            : candidates.length - 1;
      return candidates[nextIdx];
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  /**
   * Trigger a snappy chromatic transition whenever the ball bounces off the paddle.
   * Hit offset steers direction: left edge steps backward, right edge steps forward.
   */
  triggerPaddleShift(hitOffset = 0) {
    this.paddleFlash = 0.75;
    if (this.locked || this._paddleShiftCooldown > 0) return false;
    this._paddleShiftCooldown = 0.18;
    const dir = hitOffset < -0.2 ? -1 : hitOffset > 0.2 ? 1 : 0;
    const next = this._pickNextVertex({ direction: dir, excludeTarget: true });
    return this._beginSmoothShift(next, { boost: 0.48 });
  }

  /**
   * Trigger a smooth chromatic glide to a valid neighboring graph vertex (e.g. Prism brick break).
   * Snapshots the current palette as the starting state so there is never a single-frame jump.
   */
  triggerPrismShift() {
    this.prismFlash = 1.0;
    if (this.locked) return false;
    const next = this._pickNextVertex({ direction: 0, excludeTarget: true });
    return this._beginSmoothShift(next, { boost: 0.65 });
  }

  /**
   * Trigger a high-impact chromatic jump on Nova brick detonation.
   */
  triggerNovaShift() {
    this.novaFlash = 1.0;
    if (this.locked) return false;
    const next = this._pickNextVertex({ direction: 0, excludeTarget: true });
    return this._beginSmoothShift(next, { boost: 0.78 });
  }

  /**
   * Trigger a chromatic warp pulse when a ball passes through a wrap portal.
   */
  triggerPortalWarp() {
    this.portalWarp = 1.0;
    if (!this.locked) {
      this.transitionBoost = Math.max(this.transitionBoost, 0.25);
    }
  }

  /**
   * Trigger a celebratory chromatic surge on combo milestones (e.g. 5x, 10x, 15x).
   */
  triggerComboSurge() {
    this.powerupBoost = 1.0;
    if (this.locked) return false;
    const next = this._pickNextVertex({ direction: 1, excludeTarget: true });
    return this._beginSmoothShift(next, { boost: 0.58 });
  }

  triggerPowerupPulse() {
    this.powerupBoost = 1.0;
  }

  /**
   * Sample the ThemeCAD-solved perceptual transition path between two theme vertices.
   * For cross-polarity (dark <-> light) segments where text/canvas polarity flips across
   * the infeasible mid-gray barrier, snaps cleanly across the narrow flip boundary so
   * every rendered frame preserves WCAG contrast.
   */
  _sampleEdge(idA, idB, t) {
    const nodeA = this.nodes.get(idA) || this.nodes.get(defaultTheme);
    const nodeB = this.nodes.get(idB) || nodeA;
    if (idA === idB) return nodeA.tokens;

    const forward = idA < idB;
    const key = forward ? `${idA}|${idB}` : `${idB}|${idA}`;
    const keyframes = themePaths[key];

    if (keyframes && keyframes.length >= 2) {
      const uRaw = forward ? t : 1 - t;
      const u = uRaw <= 0 ? 0 : uRaw >= 1 ? 1 : uRaw;

      let hi = 1;
      while (hi < keyframes.length - 1 && keyframes[hi].u < u) {
        hi++;
      }
      const kf0 = keyframes[hi - 1];
      const kf1 = keyframes[hi];
      const span = kf1.u - kf0.u;
      const alpha = span > 1e-6 ? Math.max(0, Math.min(1, (u - kf0.u) / span)) : 0;

      // Detect polarity-flip segment (text flips from lighter-than-canvas to darker-than-canvas)
      const pol0 = kf0.tokens.text[0] >= kf0.tokens.canvas[0];
      const pol1 = kf1.tokens.text[0] >= kf1.tokens.canvas[0];
      const out = {};

      if (pol0 !== pol1) {
        const chosen = alpha < 0.5 ? kf0.tokens : kf1.tokens;
        for (const k of TOKEN_KEYS) {
          const v = chosen[k];
          out[k] = { L: v[0], a: v[1], b: v[2] };
        }
        return out;
      }

      for (const k of TOKEN_KEYS) {
        const v0 = kf0.tokens[k];
        const v1 = kf1.tokens[k];
        out[k] = lerpOklch(
          { L: v0[0], a: v0[1], b: v0[2] },
          { L: v1[0], a: v1[1], b: v1[2] },
          alpha
        );
      }
      return out;
    }

    // Fallback for pairs not pre-solved in themePaths: never linearly cross dark <-> light
    if (nodeA.colorScheme !== nodeB.colorScheme) {
      return t < 0.5 ? nodeA.tokens : nodeB.tokens;
    }
    const out = {};
    for (const k of TOKEN_KEYS) {
      out[k] = lerpOklch(nodeA.tokens[k], nodeB.tokens[k], t);
    }
    return out;
  }

  /**
   * Advance chromatic graph interpolation and game-driven color feedback.
   */
  update(dt, { combo = 0, danger = 0, reducedMotion = false } = {}) {
    this.time += dt;

    if (this.locked) {
      this.prismFlash = Math.max(0, this.prismFlash - dt * 2.5);
      this.powerupBoost = Math.max(0, this.powerupBoost - dt * 2.0);
      this.paddleFlash = Math.max(0, this.paddleFlash - dt * 3.0);
      this.portalWarp = Math.max(0, this.portalWarp - dt * 2.8);
      this.novaFlash = Math.max(0, this.novaFlash - dt * 2.2);
      this.transitionBoost = Math.max(0, this.transitionBoost - dt * 1.4);
      this._paddleShiftCooldown = Math.max(0, this._paddleShiftCooldown - dt);
      return;
    }

    // Smooth reactive weights
    const targetCombo = Math.min(1, combo / 12);
    const targetDanger = Math.max(0, Math.min(1, danger));
    const rate = reducedMotion ? 1.5 : 4.0;
    this.comboEnergy += (targetCombo - this.comboEnergy) * Math.min(1, dt * rate);
    this.dangerWeight += (targetDanger - this.dangerWeight) * Math.min(1, dt * rate);
    this.prismFlash = Math.max(0, this.prismFlash - dt * 2.2);
    this.powerupBoost = Math.max(0, this.powerupBoost - dt * 1.6);
    this.paddleFlash = Math.max(0, this.paddleFlash - dt * 2.8);
    this.portalWarp = Math.max(0, this.portalWarp - dt * 2.4);
    this.novaFlash = Math.max(0, this.novaFlash - dt * 2.0);
    this.transitionBoost = Math.max(0, this.transitionBoost - dt * 0.55);
    this._paddleShiftCooldown = Math.max(0, this._paddleShiftCooldown - dt);

    // Ambient + combo + event-boosted traversal along current graph edge
    const boost = reducedMotion ? this.transitionBoost * 0.35 : this.transitionBoost;
    const driftSpeed = (reducedMotion ? 0.03 : 0.085) + this.comboEnergy * 0.12 + boost;
    this.edgeProgress += dt * driftSpeed;
    if (this.edgeProgress >= 1) {
      this.edgeProgress -= 1;
      this.activeVertex = this.targetVertex;
      this._fromPalette = null;
      // Pick next valid smooth vertex in biome cycle or allowed neighbors
      const idx = this.biomeNodes.indexOf(this.activeVertex);
      let next = null;
      if (idx >= 0 && this.biomeNodes.length > 1) {
        const candidate = this.biomeNodes[(idx + 1) % this.biomeNodes.length];
        if (this.isTransitionAllowed(this.activeVertex, candidate)) {
          next = candidate;
        }
      }
      if (!next) {
        const allowed = this.getAllowedNeighbors(this.activeVertex);
        next = allowed[0] || this.activeVertex;
      }
      this.targetVertex = next;
    }

    // Smoothstep along current transition (gliding from _fromPalette if mid-prism-shift)
    const t = this.edgeProgress * this.edgeProgress * (3 - 2 * this.edgeProgress);
    let basePalette;
    if (this._fromPalette) {
      const targetNode = this.nodes.get(this.targetVertex) || this.nodes.get(defaultTheme);
      basePalette = {};
      for (const k of TOKEN_KEYS) {
        basePalette[k] = lerpOklch(this._fromPalette[k], targetNode.tokens[k], t);
      }
    } else {
      basePalette = this._sampleEdge(this.activeVertex, this.targetVertex, t);
    }

    // Polarity-matched reactive targets so danger/combo never pull light themes into mid-gray
    const isLight = basePalette.canvas.L > 0.55;
    const dangerNode =
      this.nodes.get(isLight ? 'questLog' : 'rosewood') || this.nodes.get(defaultTheme);
    const highEnergyNode = this.nodes.get(isLight ? 'powerUp' : 'synthwave') || dangerNode;

    const wDanger = this.dangerWeight * 0.55;
    const wCombo = this.comboEnergy * 0.28;

    for (const key of TOKEN_KEYS) {
      let blended = basePalette[key];
      if (wDanger > 0.005) blended = lerpOklch(blended, dangerNode.tokens[key], wDanger);
      if (wCombo > 0.005) blended = lerpOklch(blended, highEnergyNode.tokens[key], wCombo);

      // Subtle feedback boosts for prism flash, paddle hit, portal warp, nova blast & powerups
      if (this.prismFlash > 0.01 && (key === 'accent' || key === 'ball' || key === 'brand')) {
        blended = tweakOklab(
          blended,
          this.prismFlash * (isLight ? -0.06 : 0.08),
          1 + this.prismFlash * 0.15,
          this.prismFlash * 24
        );
      } else if (this.novaFlash > 0.01 && (key === 'danger' || key === 'brand' || key === 'ball')) {
        blended = tweakOklab(
          blended,
          this.novaFlash * (isLight ? -0.05 : 0.07),
          1 + this.novaFlash * 0.14,
          -this.novaFlash * 16
        );
      } else if (this.portalWarp > 0.01 && (key === 'portal' || key === 'accent')) {
        blended = tweakOklab(
          blended,
          this.portalWarp * (isLight ? -0.04 : 0.06),
          1 + this.portalWarp * 0.12,
          this.portalWarp * 20
        );
      } else if (this.paddleFlash > 0.01 && (key === 'paddle' || key === 'brand')) {
        blended = tweakOklab(
          blended,
          this.paddleFlash * (isLight ? -0.04 : 0.05),
          1 + this.paddleFlash * 0.1,
          this.paddleFlash * 10
        );
      } else if (this.powerupBoost > 0.01 && (key === 'paddle' || key === 'accent')) {
        blended = tweakOklab(
          blended,
          this.powerupBoost * (isLight ? -0.05 : 0.06),
          1 + this.powerupBoost * 0.12,
          0
        );
      }

      this.current[key] = blended;
      this.css[key] = oklabToCss(blended);
    }

    // Sync CSS variables to DOM at ~20Hz so HUD & <tartlet-player> breathe smoothly without layout churn
    this._domSyncAccum += dt;
    if (this._domSyncAccum >= 0.05) {
      this._domSyncAccum = 0;
      const rootStyle = document.documentElement.style;
      for (const key of TOKEN_KEYS) {
        rootStyle.setProperty(TOKEN_MAP[key], this.css[key]);
      }
      // Keep native UI controls legible based on canvas lightness
      const scheme = this.current.canvas.L > 0.55 ? 'light' : 'dark';
      rootStyle.colorScheme = scheme;
      document.documentElement.dataset.themeScheme = scheme;
    }
  }

  _clearInlineOverrides() {
    const rootStyle = document.documentElement.style;
    for (const key of TOKEN_KEYS) {
      rootStyle.removeProperty(TOKEN_MAP[key]);
    }
  }

  /**
   * Get CSS color string for a token with optional alpha.
   */
  get(key, alpha = 1) {
    const c = this.current[key] || this.current.brand;
    if (alpha >= 0.999) return this.css[key] || oklabToCss(c);
    return oklabToCss(c, alpha);
  }

  /**
   * Get a brick color with optional lightness/chroma tweak (e.g. for armored damage states).
   */
  getBrickColor(slotIndex, hpRatio = 1, alpha = 1) {
    const keys = ['brick1', 'brick2', 'brick3', 'brick4', 'brick5', 'brick6'];
    const base = this.current[keys[slotIndex % keys.length]] || this.current.brand;
    const dL = (1 - hpRatio) * (this.current.canvas.L > 0.55 ? 0.12 : -0.14);
    const c = tweakOklab(base, dL, 0.85 + hpRatio * 0.15, 0);
    return oklabToCss(c, alpha);
  }

  /**
   * Return human-readable current chromatic state for HUD display.
   */
  getStatusLabel() {
    if (this.locked) {
      const node = this.nodes.get(this.lockedThemeId);
      return node ? `${node.label} (Locked)` : 'Locked';
    }
    const a = this.nodes.get(this.activeVertex)?.label || this.activeVertex;
    const b = this.nodes.get(this.targetVertex)?.label || this.targetVertex;
    return a === b ? a : `${a} → ${b}`;
  }
}
