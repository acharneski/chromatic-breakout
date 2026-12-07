import { createBrick, WORLD_WIDTH } from './entities.js';

/**
 * 10-Level Curated Campaign + Endless Chromatic Loop generator.
 *
 * Grid legend:
 *   '.' = empty
 *   '1','2','3','4' = standard brick (color slot 0..3)
 *   'A' = armored brick (2 HP)
 *   'H' = heavy armored brick (3 HP)
 *   'P' = prism brick (shifts Chromatic Graph + reactive gravity)
 *   'N' = nova brick (explodes 3x3 neighbors)
 *   'X' = indestructible bumper
 */

export const LEVELS = [
  {
    id: 1,
    title: 'First Light',
    subtitle: 'Classic zero-G arena — build your combo to shift the spectrum',
    biome: ['synthwave', 'blueprint'],
    gravity: { type: 'none' },
    walls: { mode: 'bounce' },
    advance: { mode: 'none' },
    layout: [
      '1111P1111',
      '222222222',
      '333N3N333',
      '444444444',
      '.112P211.',
    ],
  },
  {
    id: 2,
    title: 'Wrap Horizon',
    subtitle: 'Side walls are toroidal portals — bank shots wrap across the arena',
    biome: ['blueprint', 'matcha'],
    gravity: { type: 'none' },
    walls: { mode: 'wrap' },
    advance: { mode: 'none' },
    layout: [
      '222.P.222',
      '11A111A11',
      '3333N3333',
      '44P444P44',
      '111.2.111',
    ],
  },
  {
    id: 3,
    title: 'Heavy Arc',
    subtitle: 'Planetary gravity bends every shot into a parabolic arc',
    biome: ['amberCrt', 'terracotta'],
    gravity: { type: 'uniform', gx: 0, gy: 240 },
    walls: { mode: 'bounce' },
    advance: { mode: 'none' },
    layout: [
      'AA11P11AA',
      '2222N2222',
      '33A333A33',
      '4444P4444',
      '.111.111.',
    ],
  },
  {
    id: 4,
    title: 'March of Prisms',
    subtitle: 'The formation advances rhythmically — stop them before the danger line',
    biome: ['forest', 'synthwave'],
    gravity: { type: 'none' },
    walls: { mode: 'bounce' },
    advance: { mode: 'step', stepInterval: 4.0, stepSize: 20, swayAmplitude: 18, swaySpeed: 0.9 },
    layout: [
      '.111P111.',
      '22A222A22',
      '333N3N333',
      '444444444',
    ],
  },
  {
    id: 5,
    title: 'Singularity',
    subtitle: 'A central gravity well curves trajectories around wrap-around walls',
    biome: ['solstice', 'blueprint'],
    gravity: {
      type: 'wells',
      wells: [{ x: 0.5, y: 0.52, strength: 1.15, radius: 220 }],
    },
    walls: { mode: 'wrap' },
    advance: { mode: 'none' },
    layout: [
      '111A.A111',
      '22P2.2P22',
      '3333N3333',
      '44.444.44',
      '11.APA.11',
    ],
  },
  {
    id: 6,
    title: 'Tidal Shift',
    subtitle: 'Rotating gravity tide, phased walls, and slow creeping blocks',
    biome: ['terracotta', 'rosewood'],
    gravity: { type: 'tidal', strength: 210, period: 7.0 },
    walls: { mode: 'phased', phaseInterval: 6.5 },
    advance: { mode: 'creep', speed: 6.5, swayAmplitude: 12, swaySpeed: 0.6 },
    layout: [
      'A111P111A',
      '222N2N222',
      '33A333A33',
      '444P4P444',
      '..11211..',
    ],
  },
  {
    id: 7,
    title: 'Twin Orbit',
    subtitle: 'An attractor and repulsor orbit in tandem while invaders march',
    biome: ['synthwave', 'solstice'],
    gravity: {
      type: 'wells',
      wells: [
        { x: 0.34, y: 0.54, strength: 1.05, radius: 190, orbitRadius: 34, orbitSpeed: 0.8, phase: 0 },
        { x: 0.66, y: 0.54, strength: -0.95, radius: 190, orbitRadius: 34, orbitSpeed: 0.8, phase: Math.PI },
      ],
    },
    walls: { mode: 'wrap' },
    advance: { mode: 'step', stepInterval: 4.2, stepSize: 18, swayAmplitude: 20, swaySpeed: 0.85 },
    layout: [
      'H111P111H',
      '222A2A222',
      '33N333N33',
      '4444P4444',
    ],
  },
  {
    id: 8,
    title: 'Chromatic Vortex',
    subtitle: 'Swirling vortex currents and phased portals guard armored rows',
    biome: ['matcha', 'forest'],
    gravity: { type: 'vortex', cx: 0.5, cy: 0.5, strength: 300 },
    walls: { mode: 'phased', phaseInterval: 6.0 },
    advance: { mode: 'creep', speed: 7.5 },
    layout: [
      '11A1P1A11',
      '222N2N222',
      '3A33H33A3',
      '444P.P444',
      '.X.121.X.',
    ],
  },
  {
    id: 9,
    title: 'Invasion Cascade',
    subtitle: 'Prism breaks invert gravity polarity — hold the line against the swarm',
    biome: ['rosewood', 'amberCrt'],
    gravity: { type: 'reactive', gx: 0, gy: 230 },
    walls: { mode: 'wrap' },
    advance: { mode: 'step', stepInterval: 3.4, stepSize: 22, swayAmplitude: 24, swaySpeed: 1.1 },
    layout: [
      'AA1P1P1AA',
      '222N2N222',
      '33H3P3H33',
      '444444444',
      '.11.P.11.',
    ],
  },
  {
    id: 10,
    title: 'Spectrum Core',
    subtitle: 'All rules collide — shatter the armored chromatic core',
    biome: ['synthwave', 'blueprint', 'forest', 'solstice', 'rosewood'],
    gravity: {
      type: 'wells',
      tidalStrength: 140,
      period: 8.0,
      wells: [{ x: 0.5, y: 0.54, strength: 1.15, radius: 210, orbitRadius: 45, orbitSpeed: 0.7 }],
    },
    walls: { mode: 'phased', phaseInterval: 5.5 },
    advance: { mode: 'step', stepInterval: 3.8, stepSize: 18, swayAmplitude: 20, swaySpeed: 0.95 },
    layout: [
      'H11APA11H',
      '22N2H2N22',
      '33A3P3A33',
      '444N4N444',
      '.1A1P1A1.',
    ],
  },
];

/**
 * Retrieve level definition by 1-based level number (wraps into Endless Loop after level 10).
 */
export function getLevelConfig(levelNumber) {
  if (levelNumber <= LEVELS.length) {
    return LEVELS[levelNumber - 1];
  }
  const cycle = Math.floor((levelNumber - 1) / LEVELS.length);
  const base = LEVELS[(levelNumber - 1) % LEVELS.length];
  return {
    ...base,
    id: levelNumber,
    title: `${base.title} +${cycle}`,
    subtitle: `Endless Loop ${cycle + 1} — faster descent & reinforced armor`,
    advance:
      base.advance.mode === 'none'
        ? { mode: 'creep', speed: 6 + cycle * 2 }
        : {
            ...base.advance,
            speed: (base.advance.speed || 8) + cycle * 2.5,
            stepInterval: Math.max(2.0, (base.advance.stepInterval || 3.8) - cycle * 0.35),
          },
  };
}

/**
 * Instantiate brick entities from a level's ASCII layout.
 */
export function buildLevelBricks(levelConfig) {
  const rows = levelConfig.layout;
  const cols = rows[0].length;
  const marginX = 48;
  const gap = 8;
  const topY = 92;
  const brickW = (WORLD_WIDTH - marginX * 2 - gap * (cols - 1)) / cols;
  const brickH = 32;

  const bricks = [];
  for (let r = 0; r < rows.length; r++) {
    const rowStr = rows[r];
    for (let c = 0; c < rowStr.length; c++) {
      const ch = rowStr[c];
      if (ch === '.' || ch === ' ') continue;

      const x = marginX + c * (brickW + gap);
      const y = topY + r * (brickH + gap);

      let type = 'standard';
      let hp = 1;
      let slot = (r + c) % 4;

      if (ch === '1' || ch === '2' || ch === '3' || ch === '4') {
        slot = Number(ch) - 1;
      } else if (ch === 'A') {
        type = 'armored';
        hp = 2;
        slot = r % 4;
      } else if (ch === 'H') {
        type = 'armored';
        hp = 3;
        slot = (r + 2) % 4;
      } else if (ch === 'P') {
        type = 'prism';
        hp = 1;
        slot = 0;
      } else if (ch === 'N') {
        type = 'nova';
        hp = 1;
        slot = 1;
      } else if (ch === 'X') {
        type = 'bumper';
        hp = 999;
        slot = 2;
      }

      bricks.push(createBrick({ col: c, row: r, x, y, w: brickW, h: brickH, type, hp, slot }));
    }
  }
  return bricks;
}
