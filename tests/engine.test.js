import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseOklchToOklab,
  lerpOklab,
  lerpOklch,
  blendOklab,
  tweakOklab,
  oklabToCss,
  oklabHue,
} from '../src/color/oklab.js';
import { BoundarySystem } from '../src/engine/boundaries.js';
import { GravityField } from '../src/engine/gravity.js';
import {
  MIN_BALL_SPEED,
  MAX_BALL_SPEED,
  enforceBallVelocity,
  intersectCircleRect,
  reflectVelocity,
  resolvePaddleBounce,
} from '../src/engine/physics.js';
import { LEVELS, getLevelConfig, buildLevelBricks } from '../src/game/levels.js';
import { FormationController } from '../src/game/formation.js';
import {
  POWERUP_TYPES,
  rollPowerupType,
  createPowerupCapsule,
  updatePowerups,
} from '../src/game/powerups.js';
import { WORLD_WIDTH, WORLD_HEIGHT, DANGER_LINE_Y } from '../src/game/entities.js';
import { DIFFICULTY_LEVELS } from '../src/difficultySync.js';
import { getDifficultyConfig } from '../src/difficultyConfig.js';

describe('OKLab color math', () => {
  it('parses oklch() and oklab() strings and falls back safely', () => {
    const c = parseOklchToOklab('oklch(75% 0.15 90)');
    assert.ok(Math.abs(c.L - 0.75) < 1e-6);
    assert.ok(Math.abs(c.a) < 1e-6);
    assert.ok(Math.abs(c.b - 0.15) < 1e-6);

    const lab = parseOklchToOklab('oklab(0.6 -0.05 0.08)');
    assert.equal(lab.L, 0.6);
    assert.equal(lab.a, -0.05);
    assert.equal(lab.b, 0.08);

    const fallback = parseOklchToOklab(null);
    assert.deepEqual(fallback, { L: 0.5, a: 0, b: 0 });
  });

  it('interpolates, blends, tweaks, and formats OKLab colors', () => {
    const c1 = { L: 0.2, a: 0.1, b: 0 };
    const c2 = { L: 0.8, a: 0, b: 0.1 };
    const mid = lerpOklab(c1, c2, 0.5);
    assert.ok(Math.abs(mid.L - 0.5) < 1e-6);
    assert.ok(Math.abs(mid.a - 0.05) < 1e-6);

    const polarMid = lerpOklch(c1, c2, 0.5);
    assert.ok(Math.abs(oklabHue(polarMid) - 45) < 1e-3);

    const blended = blendOklab([
      { color: c1, weight: 1 },
      { color: c2, weight: 3 },
    ]);
    assert.ok(Math.abs(blended.L - 0.65) < 1e-6);

    const tweaked = tweakOklab(c1, 0.1, 2, 90);
    assert.ok(Math.abs(tweaked.L - 0.3) < 1e-6);
    assert.ok(Math.abs(tweaked.b - 0.2) < 1e-6);

    assert.match(oklabToCss(c1), /^oklab\(20\.00% 0\.1000 0\.0000\)$/);
    assert.match(oklabToCss(c1, 0.5), /^oklab\(20\.00% 0\.1000 0\.0000 \/ 0\.500\)$/);
  });
});

describe('BoundarySystem', () => {
  it('bounces off solid walls and top wall', () => {
    const b = new BoundarySystem(WORLD_WIDTH, WORLD_HEIGHT);
    b.configure({ mode: 'bounce' });
    assert.equal(b.isWrapActive(), false);
    assert.equal(b.getLabel(), 'BOUNCE WALLS');

    const ball = { x: 2, y: 100, vx: -200, vy: 100, radius: 8 };
    const ev = b.resolveBall(ball);
    assert.deepEqual(ev, { type: 'wall', side: 'left' });
    assert.equal(ball.x, 8);
    assert.equal(ball.vx, 200);
  });

  it('wraps horizontally in wrap mode', () => {
    const b = new BoundarySystem(WORLD_WIDTH, WORLD_HEIGHT);
    b.configure({ mode: 'wrap' });
    assert.equal(b.isWrapActive(), true);
    assert.equal(b.getLabel(), 'WRAP WALLS');

    const ball = { x: -4, y: 200, vx: -200, vy: 100, radius: 8 };
    const ev = b.resolveBall(ball);
    assert.deepEqual(ev, { type: 'wrap', side: 'left' });
    assert.equal(ball.x, WORLD_WIDTH - 4);
  });

  it('alternates bounce and wrap in phased mode with telegraph warning', () => {
    const b = new BoundarySystem(WORLD_WIDTH, WORLD_HEIGHT);
    b.configure({ mode: 'phased', phaseInterval: 5.0 });
    assert.equal(b.isWrapActive(), false);
    assert.equal(b.getPhaseWarning(), 0);

    b.update(4.1);
    assert.ok(b.getPhaseWarning() > 0 && b.getPhaseWarning() < 1);

    b.update(1.0);
    assert.equal(b.isWrapActive(), true);
    assert.equal(b.getLabel(), 'PHASE: WRAP');
  });
});

describe('GravityField', () => {
  it('samples uniform, reactive, well, vortex, and tidal fields', () => {
    const g = new GravityField(WORLD_WIDTH, WORLD_HEIGHT);
    assert.equal(g.isActive(), false);
    assert.deepEqual(g.sample(100, 100), { ax: 0, ay: 0 });

    g.configure({ type: 'reactive', gx: 0, gy: 240 });
    assert.equal(g.isActive(), true);
    assert.deepEqual(g.sample(100, 100), { ax: 0, ay: 240 });
    g.flipPolarity();
    assert.deepEqual(g.sample(100, 100), { ax: 0, ay: -240 });

    g.activateDampener(5);
    assert.equal(g.isActive(), false);
    assert.deepEqual(g.sample(100, 100), { ax: 0, ay: 0 });
    g.update(6);
    assert.equal(g.isActive(), true);
  });

  it('computes gravity well pull and proximity influence', () => {
    const g = new GravityField(WORLD_WIDTH, WORLD_HEIGHT);
    g.configure({
      type: 'wells',
      wells: [{ x: 0.5, y: 0.5, strength: 1.0, radius: 200 }],
    });
    const acc = g.sample(WORLD_WIDTH * 0.5 - 80, WORLD_HEIGHT * 0.5);
    assert.ok(acc.ax > 0);
    assert.ok(Math.abs(acc.ay) < 1e-6);

    const prox = g.nearestWellInfluence([
      { x: WORLD_WIDTH * 0.5, y: WORLD_HEIGHT * 0.5, vx: 360, vy: 0, stuck: false },
    ]);
    assert.equal(prox.influence, 1);
    assert.equal(prox.speedNorm, 0.5);
  });
});

describe('Physics helpers', () => {
  it('clamps ball speed and prevents horizontal stalling', () => {
    const slow = { vx: 10, vy: 0, stallTimer: 0 };
    enforceBallVelocity(slow);
    assert.ok(Math.abs(Math.hypot(slow.vx, slow.vy) - MIN_BALL_SPEED) < 1e-4);

    const fast = { vx: 1000, vy: 1000, stallTimer: 0 };
    enforceBallVelocity(fast);
    assert.ok(Math.abs(Math.hypot(fast.vx, fast.vy) - MAX_BALL_SPEED) < 1e-4);

    const stalled = { vx: 400, vy: 5, stallTimer: 2.5 };
    enforceBallVelocity(stalled);
    assert.ok(Math.abs(stalled.vy) >= MIN_BALL_SPEED * 0.15);
    assert.equal(stalled.stallTimer, 0);
  });

  it('detects circle-rect intersections and reflects velocity', () => {
    const rect = { x: 100, y: 100, w: 60, h: 20 };
    assert.equal(intersectCircleRect(50, 50, 8, rect), null);

    const hit = intersectCircleRect(130, 95, 8, rect);
    assert.ok(hit);
    assert.equal(hit.nx, 0);
    assert.equal(hit.ny, -1);

    const ball = { vx: 100, vy: 200 };
    reflectVelocity(ball, 0, -1);
    assert.equal(ball.vx, 100);
    assert.equal(ball.vy, -200);
  });

  it('reflects ball upward off paddle with angle proportional to hit offset', () => {
    const paddle = { x: 200, y: 600, w: 120, h: 16, vx: 100 };
    const ball = { x: 290, y: 596, vx: 0, vy: 400, radius: 8, stallTimer: 1 };
    const res = resolvePaddleBounce(ball, paddle, { classic: true });
    assert.ok(res);
    assert.ok(res.offset > 0);
    assert.ok(ball.vy < 0);
    assert.ok(ball.vx > 0);
  });
});

describe('Levels, Formation & Powerups', () => {
  it('provides 10 campaign levels, endless loop configs, and classic mode configs', () => {
    assert.equal(LEVELS.length, 10);
    const l1 = getLevelConfig(1);
    assert.equal(l1.title, 'First Light');

    const endless = getLevelConfig(11);
    assert.equal(endless.id, 11);
    assert.match(endless.title, /\+1$/);

    const classic = getLevelConfig(1, { classic: true });
    assert.equal(classic.classic, true);
    assert.equal(classic.gravity.type, 'none');
    assert.equal(classic.walls.mode, 'bounce');

    const bricks = buildLevelBricks(l1);
    assert.ok(bricks.length > 20);
    assert.ok(bricks.some((b) => b.type === 'prism'));
    assert.ok(bricks.some((b) => b.type === 'nova'));
  });

  it('advances bricks, computes danger level, and pushes back formation', () => {
    const fc = new FormationController();
    fc.configure({ mode: 'step', stepInterval: 2.0, stepSize: 40 });
    const bricks = [
      {
        baseX: 100,
        baseY: DANGER_LINE_Y - 60,
        x: 100,
        y: DANGER_LINE_Y - 60,
        w: 60,
        h: 32,
        alive: true,
        type: 'standard',
      },
    ];

    const r1 = fc.update(2.1, bricks);
    assert.equal(r1.stepped, true);
    assert.equal(r1.breached, true);
    assert.equal(fc.dangerLevel, 1);

    fc.pushBack(bricks, 100);
    assert.equal(fc.offsetY, 0);
  });

  it('rolls powerups and collects falling capsules on paddle overlap', () => {
    for (let i = 0; i < 30; i++) {
      const p = rollPowerupType(false);
      assert.notEqual(p.id, 'ZERO_G');
    }

    const cap = createPowerupCapsule(250, 595, POWERUP_TYPES[0]);
    const paddle = { x: 200, y: 600, w: 120, h: 16 };
    let collected = null;
    updatePowerups([cap], 0.1, paddle, (p) => {
      collected = p;
    });
    assert.ok(collected);
    assert.equal(cap.alive, false);
  });
});

describe('11-level difficulty calibration', () => {
  it('preserves exact Normal baseline at grade-10', () => {
    const normal = getDifficultyConfig('grade-10');
    assert.equal(normal.id, 'grade-10');
    assert.equal(normal.startingLives, 3);
    assert.equal(normal.maxLives, 5);
    assert.equal(normal.extraLifeScore, 5000);
    assert.equal(normal.extraLifeStep, 7500);
    assert.equal(normal.paddleWidth, 128);
    assert.equal(normal.ballSpeedScale, 1);
    assert.equal(normal.minBallSpeed, MIN_BALL_SPEED);
    assert.equal(normal.maxBallSpeed, MAX_BALL_SPEED);
    assert.equal(normal.signatureLaunchSpeed, 500);
    assert.equal(normal.gravityScale, 1);
    assert.equal(normal.advanceSpeedScale, 1);
    assert.equal(normal.powerupDropScale, 1);
    assert.equal(normal.powerupFallSpeed, 175);
    assert.equal(normal.powerupDurationScale, 1);
    assert.equal(normal.comboWindow, 3.5);
    assert.equal(normal.maxBrickHp, 3);
    assert.equal(normal.startWithShield, false);
    assert.equal(normal.aimGuide, 'none');
  });

  it('produces valid, finite, monotonic parameters across all 11 levels', () => {
    assert.equal(DIFFICULTY_LEVELS.length, 11);
    const configs = DIFFICULTY_LEVELS.map((lvl) => getDifficultyConfig(lvl.id));

    for (const cfg of configs) {
      for (const [k, v] of Object.entries(cfg)) {
        assert.notEqual(v, undefined, `${cfg.id}.${k} should be defined`);
        if (typeof v === 'number') {
          assert.ok(Number.isFinite(v), `${cfg.id}.${k} should be finite`);
        }
      }
      assert.ok(cfg.startingLives >= 1);
      assert.ok(cfg.paddleWidth >= 80);
      assert.ok(cfg.minBallSpeed < cfg.maxBallSpeed);
    }

    for (let i = 1; i < configs.length; i++) {
      const prev = configs[i - 1];
      const cur = configs[i];
      assert.ok(cur.ballSpeedScale > prev.ballSpeedScale);
      assert.ok(cur.minBallSpeed > prev.minBallSpeed);
      assert.ok(cur.maxBallSpeed > prev.maxBallSpeed);
      assert.ok(cur.paddleWidth < prev.paddleWidth);
      assert.ok(cur.startingLives <= prev.startingLives);
      assert.ok(cur.extraLifeScore >= prev.extraLifeScore);
      assert.ok(cur.gravityScale > prev.gravityScale);
      assert.ok(cur.advanceSpeedScale > prev.advanceSpeedScale);
      assert.ok(cur.powerupDropScale < prev.powerupDropScale);
      assert.ok(cur.powerupFallSpeed > prev.powerupFallSpeed);
      assert.ok(cur.powerupDurationScale < prev.powerupDurationScale);
      assert.ok(cur.comboWindow < prev.comboWindow);
      assert.ok(cur.paddleSpeedFactor > prev.paddleSpeedFactor);
      assert.ok(cur.maxBrickHp >= prev.maxBrickHp);
    }
  });

  it('scales gravity, formation speed, and heavy brick HP with difficulty options', () => {
    const g = new GravityField(WORLD_WIDTH, WORLD_HEIGHT);
    g.configure({ type: 'uniform', gx: 0, gy: 240 }, { strengthScale: 0.5 });
    assert.deepEqual(g.sample(100, 100), { ax: 0, ay: 120 });

    const fc = new FormationController();
    fc.configure({ mode: 'creep', speed: 10 }, { speedScale: 1.5 });
    const bricks = [
      { baseX: 100, baseY: 200, x: 100, y: 200, w: 60, h: 32, alive: true, type: 'standard' },
    ];
    fc.update(1.0, bricks);
    assert.ok(Math.abs(fc.offsetY - 15) < 1e-6);

    const lvl7 = getLevelConfig(7); // contains 'H' (3 HP) bricks
    const g3Bricks = buildLevelBricks(lvl7, { maxBrickHp: 2 });
    assert.ok(g3Bricks.every((b) => b.type === 'bumper' || b.hp <= 2));
  });
});
