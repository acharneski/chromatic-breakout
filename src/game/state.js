import { createBall, createPaddle, WORLD_HEIGHT, WORLD_WIDTH } from './entities.js';
import { GravityField } from '../engine/gravity.js';
import { BoundarySystem } from '../engine/boundaries.js';
import {
  enforceBallVelocity,
  intersectCircleRect,
  reflectVelocity,
  resolvePaddleBounce,
} from '../engine/physics.js';
import { FormationController } from './formation.js';
import { createPowerupCapsule, rollPowerupType, updatePowerups } from './powerups.js';
import { buildLevelBricks, getLevelConfig } from './levels.js';
import { EffectsManager } from '../render/effects.js';
import { getDifficultyConfig } from '../difficultyConfig.js';

const HIGH_SCORE_KEY = 'chromatic-breakout-highscore-v1';
const CLASSIC_HIGH_SCORE_KEY = 'chromatic-breakout-classic-highscore-v1';

export class GameState {
  constructor({ colorGraph, audio, onStateChange, classicMode = false, difficulty = 'grade-10' }) {
    this.colorGraph = colorGraph;
    this.audio = audio;
    this.onStateChange = onStateChange || (() => {});
    this.classicMode = Boolean(classicMode);
    this.difficultyConfig = getDifficultyConfig(difficulty);
    this.difficultyId = this.difficultyConfig.id;

    this.gravity = new GravityField(WORLD_WIDTH, WORLD_HEIGHT);
    this.boundaries = new BoundarySystem(WORLD_WIDTH, WORLD_HEIGHT);
    this.formation = new FormationController();
    this.effects = new EffectsManager();

    this.phase = 'title'; // 'title' | 'levelIntro' | 'playing' | 'paused' | 'levelClear' | 'gameOver'
    this.levelNumber = 1;
    this.levelConfig = getLevelConfig(1, { classic: this.classicMode });
    this.score = 0;
    this.highScore = this._loadHighScore();
    this.lives = this.difficultyConfig.startingLives;
    this.combo = 0;
    this.comboTimer = 0;
    this.nextExtraLifeScore = this.difficultyConfig.extraLifeScore;
    this.classicBrickHits = 0;

    this.paddle = createPaddle(this.difficultyConfig.paddleWidth);
    this.balls = [];
    this.bricks = [];
    this.powerups = [];
    this.shieldActive = false;
    this.slowTimer = 0;
    this.phaseBannerTimer = 0;

    // Input state
    this.keys = { left: false, right: false };
    this.pointerX = null;

    this.loadLevel(1, 'title');
  }

  _getHighScoreKey() {
    return this.classicMode ? CLASSIC_HIGH_SCORE_KEY : HIGH_SCORE_KEY;
  }

  _loadHighScore() {
    try {
      return Number(localStorage.getItem(this._getHighScoreKey()) || 0) || 0;
    } catch {
      return 0;
    }
  }

  _saveHighScore() {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(this._getHighScoreKey(), String(this.highScore));
      } catch {
        // Ignore storage errors
      }
    }
  }

  setClassicMode(enabled, { reloadLevel = true } = {}) {
    const next = Boolean(enabled);
    if (this.classicMode === next) return;
    this.classicMode = next;
    this.highScore = this._loadHighScore();
    if (reloadLevel) {
      const targetPhase =
        this.phase === 'playing' || this.phase === 'paused' ? 'title' : this.phase;
      this.loadLevel(this.levelNumber, targetPhase);
    } else {
      this.onStateChange(this);
    }
  }

  setDifficulty(levelOrId, { notify = true } = {}) {
    const nextCfg = getDifficultyConfig(levelOrId);
    if (this.difficultyId === nextCfg.id) return nextCfg;
    this.difficultyConfig = nextCfg;
    this.difficultyId = nextCfg.id;

    this.gravity.setStrengthScale(nextCfg.gravityScale);
    this.formation.setSpeedScale(nextCfg.advanceSpeedScale);

    if (this.phase === 'title' || this.phase === 'gameOver') {
      this.lives = nextCfg.startingLives;
      this.nextExtraLifeScore = nextCfg.extraLifeScore;
      this.loadLevel(this.levelNumber, this.phase);
      return nextCfg;
    }

    // Mid-run change: apply pacing & physics live without abruptly ending the rally
    const center = this.paddle.x + this.paddle.w * 0.5;
    this.paddle.baseWidth = nextCfg.paddleWidth;
    if (this.paddle.wideTimer <= 0) {
      this.paddle.w = nextCfg.paddleWidth;
      this.paddle.x = Math.max(
        6,
        Math.min(WORLD_WIDTH - this.paddle.w - 6, center - this.paddle.w * 0.5)
      );
    }
    for (const ball of this.balls) {
      if (!ball.stuck) {
        enforceBallVelocity(ball, nextCfg.minBallSpeed, nextCfg.maxBallSpeed);
      }
    }
    if (this.phase === 'playing') {
      this.effects.spawnPopup(
        WORLD_WIDTH * 0.5,
        WORLD_HEIGHT * 0.58,
        `DIFFICULTY: ${nextCfg.shortLabel.toUpperCase()}`,
        'brand'
      );
    }
    if (notify) {
      this.onStateChange(this);
    }
    return nextCfg;
  }

  _getClassicLaunchSpeed() {
    const base = Math.min(660, 480 + (this.levelNumber - 1) * 28);
    return Math.round(base * this.difficultyConfig.ballSpeedScale);
  }

  startNewGame(startLevel = 1) {
    this.score = 0;
    this.lives = this.difficultyConfig.startingLives;
    this.combo = 0;
    this.nextExtraLifeScore = this.difficultyConfig.extraLifeScore;
    this.audio.resetBallVoice?.();
    this.loadLevel(startLevel, 'levelIntro');
  }

  loadLevel(levelNumber, nextPhase = 'levelIntro') {
    this.levelNumber = levelNumber;
    this.levelConfig = getLevelConfig(levelNumber, { classic: this.classicMode });
    this.bricks = buildLevelBricks(this.levelConfig, {
      maxBrickHp: this.difficultyConfig.maxBrickHp,
    });
    this.powerups = [];
    this.effects.clear();
    this.classicBrickHits = 0;

    this.paddle = createPaddle(this.difficultyConfig.paddleWidth);
    this.shieldActive = !this.classicMode && this.difficultyConfig.startWithShield;
    this.slowTimer = 0;
    this.combo = 0;
    this.comboTimer = 0;

    this.gravity.configure(this.levelConfig.gravity, {
      strengthScale: this.difficultyConfig.gravityScale,
    });
    this.boundaries.configure(this.levelConfig.walls);
    this.formation.configure(this.levelConfig.advance, {
      speedScale: this.difficultyConfig.advanceSpeedScale,
    });
    this.colorGraph.setBiome(this.levelConfig.biome);

    this._resetBallOnPaddle();
    this.phase = nextPhase;
    this.phaseBannerTimer = nextPhase === 'levelIntro' ? 1.8 : 0;
    this.onStateChange(this);
  }

  _resetBallOnPaddle() {
    const bx = this.paddle.x + this.paddle.w * 0.5;
    const by = this.paddle.y - 10;
    const speed = this.classicMode
      ? this._getClassicLaunchSpeed()
      : this.difficultyConfig.signatureRestSpeed;
    this.balls = [createBall(bx, by, 0, -speed, true)];
  }

  launchBalls() {
    if (this.phase === 'levelIntro') {
      this.phase = 'playing';
      this.onStateChange(this);
    }
    if (this.phase !== 'playing') return;

    for (const ball of this.balls) {
      if (!ball.stuck) continue;
      ball.stuck = false;
      const spread = (Math.random() - 0.5) * 0.45;
      const speed = this.classicMode
        ? this._getClassicLaunchSpeed()
        : this.difficultyConfig.signatureLaunchSpeed;
      ball.vx = Math.sin(spread) * speed;
      ball.vy = -Math.cos(spread) * speed;
      this.audio.sfx.playPaddleBounce({
        offset: spread,
        xNorm: ball.x / WORLD_WIDTH,
        wide: this.paddle.wideTimer > 0,
      });
    }
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.audio.sfx.stopGravityHum();
      this.onStateChange(this);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.onStateChange(this);
    }
  }

  update(dt) {
    // Always animate chromatic graph & particle decay even on title/clear screens
    const danger = this.phase === 'playing' ? this.formation.dangerLevel : 0;
    this.colorGraph.update(dt, {
      combo: this.combo,
      danger,
      reducedMotion: this.effects.reducedMotion,
    });
    this.effects.update(dt);

    if (this.phase === 'levelIntro') {
      this.phaseBannerTimer -= dt;
      this._updatePaddle(dt);
      this._syncStuckBalls();
      if (this.phaseBannerTimer <= 0) {
        this.phase = 'playing';
        this.onStateChange(this);
      }
      return;
    }

    if (this.phase === 'levelClear') {
      this.phaseBannerTimer -= dt;
      if (this.phaseBannerTimer <= 0) {
        this.loadLevel(this.levelNumber + 1, 'levelIntro');
      }
      return;
    }

    if (this.phase !== 'playing') {
      this.audio.sfx.stopGravityHum();
      return;
    }

    // Active timers
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.paddle.wideTimer > 0) {
      this.paddle.wideTimer = Math.max(0, this.paddle.wideTimer - dt);
    }
    const targetW =
      this.paddle.wideTimer > 0 ? this.paddle.baseWidth * 1.42 : this.paddle.baseWidth;
    if (Math.abs(this.paddle.w - targetW) > 0.5) {
      const center = this.paddle.x + this.paddle.w * 0.5;
      this.paddle.w += (targetW - this.paddle.w) * Math.min(1, dt * 10);
      this.paddle.x = Math.max(
        6,
        Math.min(WORLD_WIDTH - this.paddle.w - 6, center - this.paddle.w * 0.5)
      );
    }
    if (this.paddle.hitFlash > 0) this.paddle.hitFlash = Math.max(0, this.paddle.hitFlash - dt * 5);

    const timeScale = this.slowTimer > 0 ? 0.65 : 1.0;

    // Update subsystems
    this._updatePaddle(dt);
    this.gravity.update(dt * timeScale);
    this.boundaries.update(dt);

    for (const b of this.bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 6);
    }

    // Advancing blocks (only once at least one ball is launched)
    const anyActiveBall = this.balls.some((b) => !b.stuck);
    if (anyActiveBall) {
      const formEvent = this.formation.update(dt, this.bricks, timeScale);
      if (formEvent.stepped) {
        this.audio.sfx.playInvaderStep({ danger: this.formation.dangerLevel });
        this.effects.addShake(2.5, 0.08);
      }
      if (formEvent.breached) {
        this._handleInvaderBreach();
        return;
      }
    }

    // Update balls with sub-stepping
    this._updateBalls(dt * timeScale);

    // Update powerups
    updatePowerups(this.powerups, dt, this.paddle, (p) => this._collectPowerup(p));
    this.powerups = this.powerups.filter((p) => p.alive);

    // Check remaining destructible bricks
    const remaining = this.bricks.some((b) => b.alive && b.type !== 'bumper');
    if (!remaining) {
      this._handleLevelClear();
      return;
    }

    // Steer Tartlet soundtrack & sustained gravity hum
    const gravityInfo = this.gravity.nearestWellInfluence(this.balls);
    const activeBalls = this.balls.filter((b) => !b.stuck);
    const trackedBalls = activeBalls.length > 0 ? activeBalls : this.balls;
    let ballXNorm = 0.5;
    let ballYNorm = 0.5;
    let ballSpeedNorm = 0;
    if (trackedBalls.length > 0) {
      let sumX = 0;
      let sumY = 0;
      let sumSpd = 0;
      for (const b of trackedBalls) {
        sumX += b.x;
        sumY += b.y;
        sumSpd += Math.hypot(b.vx, b.vy);
      }
      ballXNorm = sumX / (trackedBalls.length * WORLD_WIDTH);
      ballYNorm = sumY / (trackedBalls.length * WORLD_HEIGHT);
      const avgSpd = sumSpd / trackedBalls.length;
      const cfgMin = this.difficultyConfig.minBallSpeed;
      const cfgMax = this.difficultyConfig.maxBallSpeed;
      ballSpeedNorm = Math.max(0, Math.min(1, (avgSpd - cfgMin) / Math.max(1, cfgMax - cfgMin)));
    }
    this.audio.update(dt, {
      combo: this.combo,
      danger: this.formation.dangerLevel,
      slowMo: this.slowTimer > 0,
      wrapActive: this.boundaries.isWrapActive(),
      gravityInfo,
      ballCount: this.balls.length,
      activeBallCount: activeBalls.length,
      ballXNorm,
      ballYNorm,
      ballSpeedNorm,
      wideActive: this.paddle.wideTimer > 0,
      pierceActive: this.balls.some((b) => b.pierceTimer > 0),
      shieldActive: this.shieldActive,
      zeroGActive: this.gravity.dampenerTimer > 0,
    });
  }

  _updatePaddle(dt) {
    const prevX = this.paddle.x;
    if (this.pointerX !== null) {
      const targetX = this.pointerX - this.paddle.w * 0.5;
      this.paddle.x += (targetX - this.paddle.x) * Math.min(1, dt * 26);
    } else {
      const dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      this.paddle.x += dir * this.paddle.speed * dt;
    }

    this.paddle.x = Math.max(6, Math.min(WORLD_WIDTH - this.paddle.w - 6, this.paddle.x));
    this.paddle.vx = (this.paddle.x - prevX) / Math.max(dt, 1e-4);
  }

  _syncStuckBalls() {
    for (const ball of this.balls) {
      if (ball.stuck) {
        ball.x = this.paddle.x + this.paddle.w * 0.5 + ball.stuckOffset;
        ball.y = this.paddle.y - ball.radius - 1;
      }
    }
  }

  _updateBalls(dt) {
    const baseMin = this.difficultyConfig.minBallSpeed;
    const baseMax = this.difficultyConfig.maxBallSpeed;
    const minSpd = this.slowTimer > 0 ? baseMin * 0.72 : baseMin;
    const maxSpd = this.slowTimer > 0 ? baseMax * 0.75 : baseMax;

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      if (ball.pierceTimer > 0) ball.pierceTimer = Math.max(0, ball.pierceTimer - dt);

      if (ball.stuck) {
        ball.x = this.paddle.x + this.paddle.w * 0.5 + ball.stuckOffset;
        ball.y = this.paddle.y - ball.radius - 1;
        continue;
      }

      // Record motion trail
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 10) ball.trail.shift();

      // Apply gravity field acceleration
      const { ax, ay } = this.gravity.sample(ball.x, ball.y);
      ball.vx += ax * dt;
      ball.vy += ay * dt;
      ball.stallTimer += dt;
      enforceBallVelocity(ball, minSpd, maxSpd);

      // Sub-step motion to prevent tunneling
      const moveDist = Math.hypot(ball.vx * dt, ball.vy * dt);
      const subSteps = Math.max(1, Math.ceil(moveDist / (ball.radius * 0.45)));
      const subDt = dt / subSteps;

      for (let s = 0; s < subSteps; s++) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Walls / horizontal wrap
        const wallEvt = this.boundaries.resolveBall(ball);
        if (wallEvt) {
          if (wallEvt.type === 'wrap') {
            ball.trail.length = 0; // Avoid drawing trail across whole arena on wrap
            this.colorGraph.triggerPortalWarp();
            this.audio.sfx.playWrapWhoosh({ side: wallEvt.side });
            this.effects.spawnBurst(ball.x, ball.y, 'portal', 8, 150);
            this.effects.spawnShockwave(ball.x, ball.y, 'portal', 64, 0.28);
          } else {
            this.audio.sfx.playWallBounce({ side: wallEvt.side });
          }
        }

        // Paddle bounce
        const padHit = resolvePaddleBounce(ball, this.paddle, {
          classic: this.classicMode,
          speedFactor: this.classicMode
            ? this.difficultyConfig.classicPaddleSpeedFactor
            : this.difficultyConfig.paddleSpeedFactor,
          minSpeed: minSpd,
          maxSpeed: maxSpd,
        });
        if (padHit) {
          this.paddle.hitFlash = 1;
          this.combo = 0;
          this.colorGraph.triggerPaddleShift(padHit.offset);
          this.audio.sfx.playPaddleBounce({
            offset: padHit.offset,
            xNorm: ball.x / WORLD_WIDTH,
            wide: this.paddle.wideTimer > 0,
          });
          this.effects.spawnBurst(ball.x, this.paddle.y, 'paddle', 7, 130);
          this.effects.spawnShockwave(ball.x, this.paddle.y, 'brand', 74, 0.28);
        }

        // Phase shield bounce
        if (this.shieldActive && ball.vy > 0 && ball.y + ball.radius >= WORLD_HEIGHT - 22) {
          ball.y = WORLD_HEIGHT - 22 - ball.radius;
          ball.vy = -Math.abs(ball.vy);
          this.shieldActive = false;
          this.audio.sfx.playWrapWhoosh({ side: 'left' });
          this.effects.spawnShockwave(ball.x, WORLD_HEIGHT - 22, 'portal', 140, 0.35);
          this.effects.spawnPopup(ball.x, WORLD_HEIGHT - 44, 'SHIELD SAVED!', 'portal');
        }

        // Brick collisions
        this._checkBrickCollisions(ball);
      }

      // Bottom pit check
      if (ball.y - ball.radius > WORLD_HEIGHT + 16) {
        this.balls.splice(i, 1);
      }
    }

    // Lost all active balls
    if (this.balls.length === 0) {
      this._loseLife('BALL LOST');
    }
  }

  _checkBrickCollisions(ball) {
    for (const brick of this.bricks) {
      if (!brick.alive) continue;
      const hit = intersectCircleRect(ball.x, ball.y, ball.radius, brick);
      if (!hit) continue;

      const isPiercing = ball.pierceTimer > 0 && brick.type !== 'bumper' && brick.hp <= 1;
      if (!isPiercing) {
        ball.x += hit.nx * hit.overlap;
        ball.y += hit.ny * hit.overlap;
        reflectVelocity(ball, hit.nx, hit.ny);
      }
      ball.stallTimer = 0;

      if (brick.type === 'bumper') {
        brick.hitFlash = 1;
        this.audio.sfx.playBumperHit({ xNorm: (brick.x + brick.w * 0.5) / WORLD_WIDTH });
        this.effects.spawnBurst(ball.x, ball.y, 'border', 6, 140);
        return;
      }

      this._damageBrick(brick, ball);
      return; // Handle one brick per sub-step
    }
  }

  _damageBrick(brick, ball) {
    brick.hp -= 1;
    brick.hitFlash = 1;

    const cx = brick.x + brick.w * 0.5;
    const cy = brick.y + brick.h * 0.5;
    const broken = brick.hp <= 0;

    if (broken) {
      brick.alive = false;
      this.combo += 1;
      this.comboTimer = this.difficultyConfig.comboWindow;

      const mult = Math.min(8, 1 + Math.floor((this.combo - 1) / 2));
      const pts = brick.points * mult;
      this._addScore(pts);

      const token =
        brick.type === 'prism'
          ? 'accent'
          : brick.type === 'nova'
            ? 'danger'
            : `brick${(brick.slot % 6) + 1}`;
      this.effects.spawnBurst(cx, cy, token, brick.type === 'nova' ? 24 : 12, 230);

      if (mult > 1) {
        this.effects.spawnPopup(cx, cy, `+${pts} ×${mult}`, 'accent');
      }

      if (this.combo > 0 && this.combo % 5 === 0) {
        this.colorGraph.triggerComboSurge();
        this.effects.spawnShockwave(cx, cy, 'accent', 120, 0.36);
        this.effects.spawnPopup(cx, cy - 22, `${this.combo}× SURGE!`, 'brand');
      }

      if (brick.type === 'prism') {
        this.colorGraph.triggerPrismShift();
        this.effects.spawnShockwave(cx, cy, 'brand', 150, 0.45);
        this.effects.addShake(5, 0.14);
        if (this.levelConfig.gravity?.type === 'reactive') {
          this.gravity.flipPolarity();
          this.effects.spawnPopup(cx, cy - 22, 'GRAVITY FLIP!', 'gravity');
        }
      } else if (brick.type === 'nova') {
        this.colorGraph.triggerNovaShift();
        this.effects.spawnShockwave(cx, cy, 'danger', 165, 0.42);
        this.effects.addShake(8, 0.2);
        this._detonateNova(brick);
      }

      if (this.classicMode) {
        this.classicBrickHits += 1;
        // Classic arcade Breakout speed steps (after 4 hits, 12 hits, or breaking upper rows)
        if (this.classicBrickHits === 4 || this.classicBrickHits === 12 || brick.row <= 1) {
          const curSpeed = Math.hypot(ball.vx, ball.vy);
          const boost = brick.row <= 1 ? 1.012 : 1.05;
          const targetSpeed = Math.min(this.difficultyConfig.maxBallSpeed, curSpeed * boost);
          if (curSpeed > 1) {
            const scale = targetSpeed / curSpeed;
            ball.vx *= scale;
            ball.vy *= scale;
          }
        }
      } else {
        // Chance to drop a powerup capsule (Signature mode)
        const baseDrop = brick.type === 'prism' ? 0.55 : 0.18;
        const dropChance = Math.min(0.85, baseDrop * this.difficultyConfig.powerupDropScale);
        if (Math.random() < dropChance) {
          const typeDef = rollPowerupType(this.gravity.config.type !== 'none');
          this.powerups.push(
            createPowerupCapsule(cx, cy, typeDef, {
              fallSpeed: this.difficultyConfig.powerupFallSpeed,
            })
          );
        }
      }
    }

    this.audio.sfx.playBrickHit({
      combo: Math.max(1, this.combo),
      xNorm: cx / WORLD_WIDTH,
      type: brick.type,
      slot: brick.slot,
      row: brick.row,
      hp: brick.hp,
      maxHp: brick.maxHp,
      broken,
      danger: this.formation.dangerLevel,
      slowMo: this.slowTimer > 0,
      piercing: ball.pierceTimer > 0,
    });
  }

  _detonateNova(sourceBrick) {
    const sx = sourceBrick.x + sourceBrick.w * 0.5;
    const sy = sourceBrick.y + sourceBrick.h * 0.5;
    for (const other of this.bricks) {
      if (!other.alive || other === sourceBrick || other.type === 'bumper') continue;
      const ox = other.x + other.w * 0.5;
      const oy = other.y + other.h * 0.5;
      if (Math.hypot(ox - sx, oy - sy) <= 135) {
        other.hp = 0;
        other.alive = false;
        this._addScore(other.points);
        this.effects.spawnBurst(ox, oy, `brick${(other.slot % 6) + 1}`, 8, 190);
      }
    }
  }

  _collectPowerup(p) {
    this.colorGraph.triggerPowerupPulse();
    if (typeof this.audio.onPowerupCollected === 'function') {
      this.audio.onPowerupCollected(p.type);
    } else {
      this.audio.sfx.playPowerup(p.type);
    }
    this.effects.spawnBurst(p.x, p.y, p.token, 14, 190);
    this.effects.spawnPopup(p.x, p.y - 16, p.name.toUpperCase(), p.token);

    const durScale = this.difficultyConfig.powerupDurationScale;
    switch (p.type) {
      case 'MULTIBALL': {
        const existing = this.balls.slice();
        for (const b of existing) {
          if (this.balls.length >= 8) break;
          const baseAng = Math.atan2(b.vy, b.vx);
          const spd = Math.max(this.difficultyConfig.minBallSpeed, Math.hypot(b.vx, b.vy));
          for (const delta of [-0.35, 0.35]) {
            if (this.balls.length >= 8) break;
            const ang = baseAng + delta;
            this.balls.push(createBall(b.x, b.y, Math.cos(ang) * spd, Math.sin(ang) * spd, false));
          }
        }
        break;
      }
      case 'WIDE':
        this.paddle.wideTimer = 15 * durScale;
        break;
      case 'PIERCE':
        for (const b of this.balls) b.pierceTimer = 8 * durScale;
        break;
      case 'SHIELD':
        this.shieldActive = true;
        break;
      case 'ZERO_G':
        this.gravity.activateDampener(10 * durScale);
        break;
      case 'SLOW':
        this.slowTimer = 10 * durScale;
        break;
    }
  }

  _addScore(pts) {
    this.score += pts;
    if (this.score >= this.nextExtraLifeScore) {
      this.lives = Math.min(this.difficultyConfig.maxLives, this.lives + 1);
      this.nextExtraLifeScore += this.difficultyConfig.extraLifeStep;
      this.effects.spawnPopup(WORLD_WIDTH * 0.5, 160, '+1 EXTRA LIFE!', 'success');
    }
    this._saveHighScore();
  }

  _handleInvaderBreach() {
    this.formation.pushBack(this.bricks, 120);
    this.effects.spawnShockwave(WORLD_WIDTH * 0.5, 760, 'danger', 340, 0.5);
    this._loseLife('INVADER BREACH!');
  }

  _loseLife(reason) {
    this.lives -= 1;
    this.combo = 0;
    this.effects.addShake(10, 0.25);
    this.audio.sfx.playLifeLost({ finalLife: this.lives <= 0 });

    if (this.lives <= 0) {
      this.phase = 'gameOver';
      this.audio.sfx.stopGravityHum();
      this._saveHighScore();
      this.onStateChange(this);
      return;
    }

    this.effects.spawnPopup(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.65, reason, 'danger');
    this._resetBallOnPaddle();
    this.onStateChange(this);
  }

  _handleLevelClear() {
    const bonus = 500 + this.lives * 150;
    this._addScore(bonus);
    this.phase = 'levelClear';
    this.phaseBannerTimer = 2.4;
    this.audio.sfx.playLevelClear();
    this.audio.sfx.stopGravityHum();
    this.effects.spawnShockwave(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.4, 'success', 320, 0.65);
    this.effects.spawnBurst(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.4, 'accent', 32, 300);
    this.onStateChange(this);
  }
}
