import { themes, defaultTheme, applyTheme } from '../../themes.js';
import { parseOklchToOklab, blendOklab, tweakOklab, oklabToCss } from './oklab.js';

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
  link: '--color-link',
  accent: '--color-accent',
  paddle: '--color-paddle',
  ball: '--color-ball',
  brick1: '--color-brick-1',
  brick2: '--color-brick-2',
  brick3: '--color-brick-3',
  brick4: '--color-brick-4',
  gravity: '--color-gravity',
  portal: '--color-portal',
  danger: '--color-danger',
  success: '--color-success',
};

const TOKEN_KEYS = Object.keys(TOKEN_MAP);

// Graph adjacency: connects genuinely distinct themes for smooth chromatic journeys
const GRAPH_EDGES = {
  synthwave: ['blueprint', 'solstice', 'forest', 'rosewood'],
  blueprint: ['synthwave', 'matcha', 'solstice', 'amberCrt'],
  forest: ['synthwave', 'matcha', 'amberCrt', 'solstice'],
  rosewood: ['synthwave', 'amberCrt', 'terracotta', 'solstice'],
  amberCrt: ['rosewood', 'terracotta', 'blueprint', 'forest'],
  solstice: ['synthwave', 'blueprint', 'forest', 'rosewood'],
  terracotta: ['amberCrt', 'matcha', 'rosewood'],
  matcha: ['blueprint', 'forest', 'terracotta'],
  highContrast: ['synthwave', 'blueprint'],
};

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
    this.biomeNodes = ['synthwave', 'blueprint'];
    this.activeVertex = defaultTheme;
    this.targetVertex = this.biomeNodes[1] || defaultTheme;
    this.edgeProgress = 0;

    // Live reactive drivers (smoothed)
    this.comboEnergy = 0;
    this.dangerWeight = 0;
    this.prismFlash = 0;
    this.powerupBoost = 0;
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
   * Configure the level's biome region (array of 2+ theme IDs).
   */
  setBiome(nodeIds) {
    const valid = (nodeIds || []).filter((id) => this.nodes.has(id));
    if (valid.length === 0) return;
    this.biomeNodes = valid;
    if (!this.locked) {
      this.activeVertex = valid[0];
      this.targetVertex = valid[1] || valid[0];
      this.edgeProgress = 0;
    }
  }

  /**
   * User selects a base theme from the theme picker.
   */
  selectTheme(id) {
    if (!this.nodes.has(id)) return;
    this.lockedThemeId = id;
    this.activeVertex = id;
    const neighbors = GRAPH_EDGES[id] || [defaultTheme];
    this.targetVertex = neighbors[0];
    this.edgeProgress = 0;
    applyTheme(id);
    if (this.locked) {
      this._setPaletteFromNode(id);
      this._clearInlineOverrides();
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
   * Trigger a chromatic leap to an adjacent graph vertex (e.g. Prism brick break).
   */
  triggerPrismShift() {
    this.prismFlash = 1.0;
    if (this.locked) return;
    const neighbors = GRAPH_EDGES[this.targetVertex] || this.biomeNodes;
    // Prefer a neighbor different from current activeVertex
    const choices = neighbors.filter((n) => n !== this.activeVertex && this.nodes.has(n));
    this.activeVertex = this.targetVertex;
    this.targetVertex =
      choices.length > 0
        ? choices[Math.floor(Math.random() * choices.length)]
        : this.biomeNodes[0];
    this.edgeProgress = 0;
  }

  triggerPowerupPulse() {
    this.powerupBoost = 1.0;
  }

  /**
   * Advance chromatic graph interpolation and game-driven color feedback.
   */
  update(dt, { combo = 0, danger = 0, reducedMotion = false } = {}) {
    this.time += dt;

    if (this.locked) {
      this.prismFlash = Math.max(0, this.prismFlash - dt * 2.5);
      this.powerupBoost = Math.max(0, this.powerupBoost - dt * 2.0);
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

    // Ambient + combo-accelerated traversal along current graph edge
    const driftSpeed = (reducedMotion ? 0.025 : 0.065) + this.comboEnergy * 0.08;
    this.edgeProgress += dt * driftSpeed;
    if (this.edgeProgress >= 1) {
      this.edgeProgress -= 1;
      this.activeVertex = this.targetVertex;
      // Pick next vertex in biome cycle or neighbor
      const idx = this.biomeNodes.indexOf(this.activeVertex);
      if (idx >= 0 && this.biomeNodes.length > 1) {
        this.targetVertex = this.biomeNodes[(idx + 1) % this.biomeNodes.length];
      } else {
        this.targetVertex = this.biomeNodes[0] || defaultTheme;
      }
    }

    // Smoothstep along edge
    const t = this.edgeProgress * this.edgeProgress * (3 - 2 * this.edgeProgress);
    const nodeA = this.nodes.get(this.activeVertex) || this.nodes.get(defaultTheme);
    const nodeB = this.nodes.get(this.targetVertex) || nodeA;
    const dangerNode = this.nodes.get('rosewood') || nodeA;
    const highEnergyNode = this.nodes.get('synthwave') || nodeB;

    const wDanger = this.dangerWeight * 0.55;
    const wCombo = this.comboEnergy * 0.28;
    const baseScale = Math.max(0.15, 1 - wDanger - wCombo);
    const wA = (1 - t) * baseScale;
    const wB = t * baseScale;

    for (const key of TOKEN_KEYS) {
      let blended = blendOklab([
        { color: nodeA.tokens[key], weight: wA },
        { color: nodeB.tokens[key], weight: wB },
        { color: dangerNode.tokens[key], weight: wDanger },
        { color: highEnergyNode.tokens[key], weight: wCombo },
      ]);

      // Subtle feedback boosts for prism flash & powerup pulse
      if (this.prismFlash > 0.01 && (key === 'accent' || key === 'ball' || key === 'brand')) {
        blended = tweakOklab(blended, this.prismFlash * 0.08, 1 + this.prismFlash * 0.15, this.prismFlash * 24);
      } else if (this.powerupBoost > 0.01 && (key === 'paddle' || key === 'accent')) {
        blended = tweakOklab(blended, this.powerupBoost * 0.06, 1 + this.powerupBoost * 0.12, 0);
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
      rootStyle.colorScheme = this.current.canvas.L > 0.55 ? 'light' : 'dark';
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
    const keys = ['brick1', 'brick2', 'brick3', 'brick4'];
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
