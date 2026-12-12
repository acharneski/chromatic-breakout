import { DANGER_LINE_Y, WORLD_HEIGHT, WORLD_WIDTH } from '../game/entities.js';

/**
 * Layered HTML5 Canvas Renderer.
 * Every color is sourced from ChromaticGraph (ThemeCAD OKLab tokens) — zero hardcoded color literals.
 */

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(WORLD_WIDTH * dpr);
    this.canvas.height = Math.round(WORLD_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(dt, game, colorGraph) {
    this.time += dt;
    const ctx = this.ctx;
    const shake = game.effects.getShakeOffset();

    ctx.save();
    // Base chromatic canvas fill
    ctx.fillStyle = colorGraph.get('canvas');
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    ctx.translate(shake.x, shake.y);

    this._drawBackgroundGrid(ctx, colorGraph, game);
    this._drawGravityField(ctx, game.gravity, colorGraph);
    this._drawBoundaries(ctx, game.boundaries, colorGraph);
    this._drawDangerLine(ctx, game.formation, colorGraph);
    this._drawShield(ctx, game, colorGraph);
    this._drawBricks(ctx, game.bricks, colorGraph);
    this._drawPowerups(ctx, game.powerups, colorGraph);
    this._drawAimGuide(ctx, game, colorGraph);
    this._drawPaddle(ctx, game.paddle, colorGraph);
    this._drawBalls(ctx, game.balls, game.boundaries, colorGraph);
    this._drawEffects(ctx, game.effects, colorGraph);

    ctx.restore();
  }

  _drawBackgroundGrid(ctx, colorGraph, game) {
    // Subtle atmospheric radial glow behind playfield
    const grad = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.35,
      40,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.45,
      WORLD_WIDTH * 0.8
    );
    grad.addColorStop(0, colorGraph.get('surface2', 0.32));
    grad.addColorStop(1, colorGraph.get('canvas', 0));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Subtle geometric grid
    ctx.strokeStyle = colorGraph.get('border', 0.12);
    ctx.lineWidth = 1;
    const step = 64;
    ctx.beginPath();
    for (let x = step; x < WORLD_WIDTH; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
    }
    for (let y = step; y < WORLD_HEIGHT; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
    }
    ctx.stroke();

    // Danger vignette tint when invaders approach
    if (game.formation.dangerLevel > 0.05) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 7);
      const alpha = game.formation.dangerLevel * (0.14 + pulse * 0.1);
      const dGrad = ctx.createLinearGradient(0, DANGER_LINE_Y - 120, 0, WORLD_HEIGHT);
      dGrad.addColorStop(0, colorGraph.get('danger', 0));
      dGrad.addColorStop(1, colorGraph.get('danger', alpha));
      ctx.fillStyle = dGrad;
      ctx.fillRect(0, DANGER_LINE_Y - 120, WORLD_WIDTH, WORLD_HEIGHT - (DANGER_LINE_Y - 120));
    }
  }

  _drawGravityField(ctx, gravity, colorGraph) {
    if (!gravity.isActive()) return;

    const gravColor = colorGraph.get('gravity', 0.32);
    const gravStrong = colorGraph.get('gravity', 0.72);

    // Sample vector field grid arrows
    ctx.strokeStyle = gravColor;
    ctx.fillStyle = gravColor;
    ctx.lineWidth = 1.5;
    const cols = 8;
    const rows = 9;
    const dx = WORLD_WIDTH / (cols + 1);
    const dy = (DANGER_LINE_Y - 80) / (rows + 1);

    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        const px = c * dx;
        const py = 70 + r * dy;
        const { ax, ay } = gravity.sample(px, py);
        const mag = Math.hypot(ax, ay);
        if (mag < 12) continue;

        const len = Math.min(22, 6 + mag * 0.045);
        const nx = ax / mag;
        const ny = ay / mag;
        const ex = px + nx * len;
        const ey = py + ny * len;

        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Tiny arrowhead dot
        ctx.beginPath();
        ctx.arc(ex, ey, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Point-mass gravity wells with animated chromatic lensing rings
    for (const w of gravity.wells) {
      const isAttractor = w.strength * gravity.polarity > 0;
      const ringCount = 3;
      for (let i = 0; i < ringCount; i++) {
        const phase = (this.time * (isAttractor ? -0.7 : 0.7) + i / ringCount) % 1;
        const t = phase < 0 ? phase + 1 : phase;
        const rad = 16 + t * 72;
        const alpha = (1 - t) * 0.45;
        ctx.strokeStyle = colorGraph.get(isAttractor ? 'gravity' : 'accent', alpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w.x, w.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Core singularity orb
      const coreGrad = ctx.createRadialGradient(w.x, w.y, 2, w.x, w.y, 22);
      coreGrad.addColorStop(0, gravStrong);
      coreGrad.addColorStop(1, colorGraph.get('gravity', 0));
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = gravStrong;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawBoundaries(ctx, boundaries, colorGraph) {
    const isWrap = boundaries.isWrapActive();
    const warning = boundaries.getPhaseWarning();
    const flicker = warning > 0 ? 0.4 + 0.6 * Math.abs(Math.sin(this.time * 18)) : 1;

    if (isWrap) {
      // Glowing toroidal portal strips along left & right edges
      const stripW = 10;
      const leftGrad = ctx.createLinearGradient(0, 0, stripW * 2, 0);
      leftGrad.addColorStop(0, colorGraph.get('portal', 0.85 * flicker));
      leftGrad.addColorStop(1, colorGraph.get('portal', 0));
      ctx.fillStyle = leftGrad;
      ctx.fillRect(0, 0, stripW * 2, WORLD_HEIGHT);

      const rightGrad = ctx.createLinearGradient(WORLD_WIDTH, 0, WORLD_WIDTH - stripW * 2, 0);
      rightGrad.addColorStop(0, colorGraph.get('portal', 0.85 * flicker));
      rightGrad.addColorStop(1, colorGraph.get('portal', 0));
      ctx.fillStyle = rightGrad;
      ctx.fillRect(WORLD_WIDTH - stripW * 2, 0, stripW * 2, WORLD_HEIGHT);

      // Animated dashed portal rails
      ctx.save();
      ctx.strokeStyle = colorGraph.get('portal', 0.9 * flicker);
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -this.time * 48;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(2, WORLD_HEIGHT);
      ctx.moveTo(WORLD_WIDTH - 2, 0);
      ctx.lineTo(WORLD_WIDTH - 2, WORLD_HEIGHT);
      ctx.stroke();
      ctx.restore();
    } else {
      // Solid bounce walls
      ctx.strokeStyle = colorGraph.get(
        warning > 0 ? 'portal' : 'border',
        (0.65 + warning * 0.35) * flicker
      );
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(2, WORLD_HEIGHT);
      ctx.moveTo(WORLD_WIDTH - 2, 0);
      ctx.lineTo(WORLD_WIDTH - 2, WORLD_HEIGHT);
      ctx.stroke();
    }

    // Top wall
    ctx.strokeStyle = colorGraph.get('border', 0.65);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(WORLD_WIDTH, 2);
    ctx.stroke();
  }

  _drawDangerLine(ctx, formation, colorGraph) {
    if (!formation.isAdvancing()) return;
    const danger = formation.dangerLevel;
    const alpha = 0.28 + danger * 0.65;

    ctx.save();
    ctx.strokeStyle = colorGraph.get('danger', alpha);
    ctx.lineWidth = 1.5 + danger * 1.5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(12, DANGER_LINE_Y);
    ctx.lineTo(WORLD_WIDTH - 12, DANGER_LINE_Y);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = colorGraph.get('danger', alpha);
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('DANGER LINE', WORLD_WIDTH - 18, DANGER_LINE_Y - 6);
  }

  _drawShield(ctx, game, colorGraph) {
    if (!game.shieldActive) return;
    const y = WORLD_HEIGHT - 22;
    ctx.save();
    ctx.strokeStyle = colorGraph.get('portal', 0.9);
    ctx.lineWidth = 5;
    ctx.shadowColor = colorGraph.get('portal', 0.6);
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(16, y);
    ctx.lineTo(WORLD_WIDTH - 16, y);
    ctx.stroke();
    ctx.restore();
  }

  _drawBricks(ctx, bricks, colorGraph) {
    for (const b of bricks) {
      if (!b.alive) continue;

      let fill;
      if (b.type === 'prism') {
        const shimmer = 0.5 + 0.5 * Math.sin(this.time * 5 + b.col);
        fill = colorGraph.get(shimmer > 0.5 ? 'accent' : 'brand');
      } else if (b.type === 'nova') {
        fill = colorGraph.get('danger');
      } else if (b.type === 'bumper') {
        fill = colorGraph.get('surface2');
      } else {
        fill = colorGraph.getBrickColor(b.slot, b.hp / b.maxHp);
      }

      ctx.save();
      this._roundRect(ctx, b.x, b.y, b.w, b.h, 6);
      ctx.fillStyle = b.hitFlash > 0 ? colorGraph.get('ball') : fill;
      ctx.fill();

      // Crisp inner highlight & border
      ctx.strokeStyle =
        b.type === 'bumper' ? colorGraph.get('border') : colorGraph.get('canvas', 0.35);
      ctx.lineWidth = b.type === 'armored' ? 2.5 : 1.5;
      ctx.stroke();

      // Special brick iconography
      const cx = b.x + b.w * 0.5;
      const cy = b.y + b.h * 0.5;
      if (b.type === 'prism') {
        ctx.strokeStyle = colorGraph.get('canvas', 0.85);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 8);
        ctx.lineTo(cx + 8, cy);
        ctx.lineTo(cx, cy + 8);
        ctx.lineTo(cx - 8, cy);
        ctx.closePath();
        ctx.stroke();
      } else if (b.type === 'nova') {
        ctx.strokeStyle = colorGraph.get('canvas', 0.9);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.type === 'armored') {
        // Show HP pips
        const pipGap = 8;
        const startX = cx - (b.hp - 1) * pipGap * 0.5;
        ctx.fillStyle = colorGraph.get('canvas', 0.78);
        for (let i = 0; i < b.hp; i++) {
          ctx.beginPath();
          ctx.arc(startX + i * pipGap, cy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (b.type === 'bumper') {
        ctx.strokeStyle = colorGraph.get('textMuted', 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + 8, b.y + 8);
        ctx.lineTo(b.x + b.w - 8, b.y + b.h - 8);
        ctx.moveTo(b.x + b.w - 8, b.y + 8);
        ctx.lineTo(b.x + 8, b.y + b.h - 8);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  _drawPowerups(ctx, powerups, colorGraph) {
    for (const p of powerups) {
      if (!p.alive) continue;
      const pulse = 1 + Math.sin(p.pulse) * 0.06;
      const w = p.w * pulse;
      const h = p.h * pulse;
      const x = p.x - w * 0.5;
      const y = p.y - h * 0.5;

      ctx.save();
      this._roundRect(ctx, x, y, w, h, h * 0.5);
      ctx.fillStyle = colorGraph.get(p.token);
      ctx.fill();
      ctx.strokeStyle = colorGraph.get('canvas', 0.85);
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = colorGraph.get('canvas');
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.label, p.x, p.y + 0.5);
      ctx.restore();
    }
  }

  _drawAimGuide(ctx, game, colorGraph) {
    const mode = game.difficultyConfig?.aimGuide || 'none';
    if (mode === 'none') return;
    const stuckBall = game.balls.find((b) => b.stuck);
    if (!stuckBall) return;

    const steps = mode === 'full' ? 28 : 12;
    const stepDt = 0.028;
    const speed = game.difficultyConfig?.signatureLaunchSpeed || 500;
    let px = stuckBall.x;
    let py = stuckBall.y - stuckBall.radius - 2;
    let vx = 0;
    let vy = -speed;

    ctx.save();
    for (let i = 1; i <= steps; i++) {
      const { ax, ay } = game.gravity.sample(px, py);
      vx += ax * stepDt;
      vy += ay * stepDt;
      px += vx * stepDt;
      py += vy * stepDt;

      if (px < stuckBall.radius) {
        if (game.boundaries.isWrapActive()) {
          px += WORLD_WIDTH;
        } else {
          px = stuckBall.radius;
          vx = Math.abs(vx);
        }
      } else if (px > WORLD_WIDTH - stuckBall.radius) {
        if (game.boundaries.isWrapActive()) {
          px -= WORLD_WIDTH;
        } else {
          px = WORLD_WIDTH - stuckBall.radius;
          vx = -Math.abs(vx);
        }
      }
      if (py < 48) break;

      const frac = 1 - i / (steps + 1);
      ctx.fillStyle = colorGraph.get('accent', 0.18 + frac * 0.52);
      ctx.beginPath();
      ctx.arc(px, py, 2.2 + frac * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawPaddle(ctx, paddle, colorGraph) {
    ctx.save();
    const glowColor =
      paddle.wideTimer > 0 ? colorGraph.get('accent', 0.55) : colorGraph.get('brand', 0.45);
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 14;

    this._roundRect(ctx, paddle.x, paddle.y, paddle.w, paddle.h, 9);
    ctx.fillStyle = paddle.hitFlash > 0 ? colorGraph.get('accent') : colorGraph.get('paddle');
    ctx.fill();

    // Accent center stripe
    ctx.fillStyle = colorGraph.get('brand');
    ctx.fillRect(paddle.x + paddle.w * 0.35, paddle.y + 4, paddle.w * 0.3, paddle.h - 8);
    ctx.restore();
  }

  _drawBalls(ctx, balls, boundaries, colorGraph) {
    const isWrap = boundaries.isWrapActive();

    for (const ball of balls) {
      const ballToken = ball.pierceTimer > 0 ? 'accent' : 'ball';

      // Motion trail
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const frac = (i + 1) / ball.trail.length;
        ctx.fillStyle = colorGraph.get(ballToken, frac * 0.35);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ball.radius * (0.35 + frac * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }

      this._drawSingleBall(
        ctx,
        ball.x,
        ball.y,
        ball.radius,
        ballToken,
        ball.pierceTimer > 0,
        colorGraph
      );

      // Seamless ghost copy when crossing toroidal wrap seams
      if (isWrap) {
        if (ball.x < ball.radius * 2) {
          this._drawSingleBall(
            ctx,
            ball.x + WORLD_WIDTH,
            ball.y,
            ball.radius,
            ballToken,
            ball.pierceTimer > 0,
            colorGraph
          );
        } else if (ball.x > WORLD_WIDTH - ball.radius * 2) {
          this._drawSingleBall(
            ctx,
            ball.x - WORLD_WIDTH,
            ball.y,
            ball.radius,
            ballToken,
            ball.pierceTimer > 0,
            colorGraph
          );
        }
      }
    }
  }

  _drawSingleBall(ctx, x, y, radius, token, piercing, colorGraph) {
    ctx.save();
    ctx.shadowColor = colorGraph.get(piercing ? 'accent' : 'brand', 0.7);
    ctx.shadowBlur = piercing ? 18 : 10;
    ctx.fillStyle = colorGraph.get(token);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawEffects(ctx, effects, colorGraph) {
    for (const s of effects.shockwaves) {
      const alpha = (s.life / s.maxLife) * 0.75;
      ctx.strokeStyle = colorGraph.get(s.token, alpha);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of effects.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = colorGraph.get(p.token, alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of effects.popups) {
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = colorGraph.get(pop.token, alpha);
      ctx.fillText(pop.text, pop.x, pop.y);
    }
  }

  _roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
}
