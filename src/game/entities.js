/**
 * Core game entity factories: Paddle, Ball, Brick, Powerup.
 */

export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 960;
export const DANGER_LINE_Y = 790;
export const PADDLE_Y = 875;

export function createPaddle() {
  const baseWidth = 128;
  return {
    x: (WORLD_WIDTH - baseWidth) * 0.5,
    y: PADDLE_Y,
    w: baseWidth,
    baseWidth,
    h: 18,
    vx: 0,
    speed: 680,
    wideTimer: 0,
    hitFlash: 0,
  };
}

export function createBall(x, y, vx = 0, vy = -480, stuck = false) {
  return {
    x,
    y,
    vx,
    vy,
    radius: 9,
    stuck,
    stuckOffset: 0,
    pierceTimer: 0,
    stallTimer: 0,
    trail: [],
  };
}

export function createBrick({
  col,
  row,
  x,
  y,
  w,
  h,
  type = 'standard',
  hp = 1,
  slot = 0,
}) {
  return {
    col,
    row,
    baseX: x,
    baseY: y,
    x,
    y,
    w,
    h,
    type, // 'standard' | 'armored' | 'prism' | 'nova' | 'bumper'
    hp,
    maxHp: hp,
    slot, // 0..3 index into ThemeCAD brick1..brick4
    alive: true,
    hitFlash: 0,
    points:
      type === 'prism'
        ? 150
        : type === 'nova'
          ? 120
          : type === 'armored'
            ? 100 * hp
            : 50,
  };
}
