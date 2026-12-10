import { createBrick, WORLD_WIDTH } from './entities.js';

/**
 * 10-Level Curated Campaign + Endless Chromatic Loop generator.
 *
 * Grid legend:
 *   '.' = empty
 *   '1'..'6' = standard brick (color slot 0..5)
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
    biome: ['synthwave', 'hydroZone', 'solstice'],
    gravity: { type: 'none' },
    walls: { mode: 'bounce' },
    advance: { mode: 'none' },
    layout: [
      '1122P5566',
      '223344556',
      '334N5N433',
      '445566544',
      '.123P456.',
    ],
  },
  {
    id: 2,
    title: 'Wrap Horizon',
    subtitle: 'Side walls are toroidal portals — bank shots wrap across the arena',
    biome: ['powerUp', 'questLog'],
    gravity: { type: 'none' },
    walls: { mode: 'wrap' },
    advance: { mode: 'none' },
    layout: [
      '225.P.662',
      '11A343A11',
      '3355N6633',
      '44P565P44',
      '612.5.436',
    ],
  },
  {
    id: 3,
    title: 'Heavy Arc',
    subtitle: 'Planetary gravity bends every shot into a parabolic arc',
    biome: ['amberCrt', 'rosewood', 'synthwave'],
    gravity: { type: 'uniform', gx: 0, gy: 240 },
    walls: { mode: 'bounce' },
    advance: { mode: 'none' },
    layout: [
      'AA15P61AA',
      '2234N4322',
      '35A656A53',
      '4466P5544',
      '.125.631.',
    ],
  },
  {
    id: 4,
    title: 'March of Prisms',
    subtitle: 'The formation advances rhythmically — stop them before the danger line',
    biome: ['jungleBiome', 'synthwave', 'hydroZone'],
    gravity: { type: 'none' },
    walls: { mode: 'bounce' },
    advance: { mode: 'step', stepInterval: 4.0, stepSize: 20, swayAmplitude: 18, swaySpeed: 0.9 },
    layout: [
      '.125P652.',
      '23A454A32',
      '356N4N653',
      '456121654',
    ],
  },
  {
    id: 5,
    title: 'Singularity',
    subtitle: 'A central gravity well curves trajectories around wrap-around walls',
    biome: ['solstice', 'hydroZone'],
    gravity: {
      type: 'wells',
      wells: [{ x: 0.5, y: 0.52, strength: 1.15, radius: 220 }],
    },
    walls: { mode: 'wrap' },
    advance: { mode: 'none' },
    layout: [
      '156A.A651',
      '23P4.4P32',
      '3456N6543',
      '45.616.54',
      '61.APA.16',
    ],
  },
  {
    id: 6,
    title: 'Tidal Shift',
    subtitle: 'Rotating gravity tide, phased walls, and slow creeping blocks',
    biome: ['questLog', 'powerUp'],
    gravity: { type: 'tidal', strength: 210, period: 7.0 },
    walls: { mode: 'phased', phaseInterval: 6.5 },
    advance: { mode: 'creep', speed: 6.5, swayAmplitude: 12, swaySpeed: 0.6 },
    layout: [
      'A125P631A',
      '234N5N432',
      '35A616A53',
      '465P2P564',
      '..13542..',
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
      'H156P651H',
      '234A5A432',
      '35N464N53',
      '4612P3564',
    ],
  },
  {
    id: 8,
    title: 'Chromatic Vortex',
    subtitle: 'Swirling vortex currents and phased portals guard armored rows',
    biome: ['jungleBiome', 'solstice'],
    gravity: { type: 'vortex', cx: 0.5, cy: 0.5, strength: 300 },
    walls: { mode: 'phased', phaseInterval: 6.0 },
    advance: { mode: 'creep', speed: 7.5 },
    layout: [
      '15A2P3A61',
      '236N4N532',
      '3A56H65A3',
      '456P.P654',
      '.X.156.X.',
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
      'AA1P5P6AA',
      '234N6N432',
      '35H4P4H53',
      '465123564',
      '.15.P.62.',
    ],
  },
  {
    id: 10,
    title: 'Spectrum Core',
    subtitle: 'All rules collide — shatter the armored chromatic core',
    biome: ['synthwave', 'hydroZone', 'jungleBiome', 'solstice', 'rosewood'],
    gravity: {
      type: 'wells',
      tidalStrength: 140,
      period: 8.0,
      wells: [{ x: 0.5, y: 0.54, strength: 1.15, radius: 210, orbitRadius: 45, orbitSpeed: 0.7 }],
    },
    walls: { mode: 'phased', phaseInterval: 5.5 },
    advance: { mode: 'step', stepInterval: 3.8, stepSize: 18, swayAmplitude: 20, swaySpeed: 0.95 },
    layout: [
      'H15APA62H',
      '23N4H5N32',
      '36A5P6A43',
      '456N1N654',
      '.1A2P5A6.',
    ],
  },
];

const CLASSIC_LAYOUTS = [
  [
    '1111111111',
    '2222222222',
    '3333333333',
    '4444444444',
    '5555555555',
    '6666666666',
  ],
  [
    '1111111111',
    '2222..2222',
    '3333333333',
    '4444..4444',
    '5555555555',
    '6666666666',
  ],
  [
    'AAAAAAAAAA',
    '1111111111',
    '2222222222',
    '3333333333',
    '4444444444',
    '5555555555',
    '6666666666',
  ],
  [
    '1111111111',
    '22A2222A22',
    '3333333333',
    '444A44A444',
    '5555555555',
    '6666666666',
    '1111111111',
  ],
];

/**
 * Retrieve Classic Mode level definition: static horizontal brick rows,
 * zero-G straight-line physics, solid bounce walls, and no advancing waves.
 */
export function getClassicLevelConfig(levelNumber) {
  const layout = CLASSIC_LAYOUTS[(levelNumber - 1) % CLASSIC_LAYOUTS.length];
  const baseBiome = LEVELS[(levelNumber - 1) % LEVELS.length].biome;
  return {
    id: levelNumber,
    title: `Classic Stage ${levelNumber}`,
    subtitle: 'Static horizontal brick rows, flat paddle, and straight-line speed progression',
    biome: baseBiome,
    gravity: { type: 'none' },
    walls: { mode: 'bounce' },
    advance: { mode: 'none' },
    classic: true,
    layout,
  };
}

/**
 * Retrieve level definition by 1-based level number (wraps into Endless Loop after level 10).
 */
export function getLevelConfig(levelNumber, { classic = false } = {}) {
  if (classic) {
    return getClassicLevelConfig(levelNumber);
  }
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
      let slot = (r + c) % 6;

      if (ch >= '1' && ch <= '6') {
        slot = Number(ch) - 1;
      } else if (ch === 'A') {
        type = 'armored';
        hp = 2;
        slot = r % 6;
      } else if (ch === 'H') {
        type = 'armored';
        hp = 3;
        slot = (r + 3) % 6;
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

      const brick = createBrick({ col: c, row: r, x, y, w: brickW, h: brickH, type, hp, slot });
      if (levelConfig.classic) {
        // Classic Breakout awards more points for higher brick rows
        const rowBonus = Math.max(1, rows.length - r) * 10;
        brick.points = type === 'armored' ? rowBonus * 2 : rowBonus;
      }
      bricks.push(brick);
    }
  }
  return bricks;
}
