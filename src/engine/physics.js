/**
 * Sub-stepped circle-AABB physics, paddle bounce, and anti-stall safeguards.
 */

export const MIN_BALL_SPEED = 370;
export const MAX_BALL_SPEED = 780;

/**
 * Clamp ball speed and gently prevent near-horizontal trapping or closed gravity orbits.
 */
export function enforceBallVelocity(ball, targetMin = MIN_BALL_SPEED, targetMax = MAX_BALL_SPEED) {
  let speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 1e-4) {
    ball.vx = 0;
    ball.vy = -targetMin;
    return;
  }

  const clamped = Math.max(targetMin, Math.min(targetMax, speed));
  if (clamped !== speed) {
    const scale = clamped / speed;
    ball.vx *= scale;
    ball.vy *= scale;
    speed = clamped;
  }

  // Prevent infinite shallow horizontal loops when no gravity is pulling vertically
  const minVy = speed * 0.16;
  if (Math.abs(ball.vy) < minVy && ball.stallTimer > 1.8) {
    const signY = ball.vy >= 0 ? 1 : -1;
    ball.vy = signY * minVy;
    const newVx = Math.sqrt(Math.max(1, speed * speed - ball.vy * ball.vy));
    ball.vx = (ball.vx >= 0 ? 1 : -1) * newVx;
    ball.stallTimer = 0;
  }
}

/**
 * Circle vs. AABB collision test returning penetration normal & overlap.
 */
export function intersectCircleRect(cx, cy, radius, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;

  if (distSq > radius * radius) return null;

  const dist = Math.sqrt(distSq);
  if (dist > 1e-5) {
    return {
      nx: dx / dist,
      ny: dy / dist,
      overlap: radius - dist,
    };
  }

  // Circle center is inside the rect — push out along shallowest axis
  const left = cx - rect.x;
  const right = rect.x + rect.w - cx;
  const top = cy - rect.y;
  const bottom = rect.y + rect.h - cy;
  const minPen = Math.min(left, right, top, bottom);
  if (minPen === top) return { nx: 0, ny: -1, overlap: top + radius };
  if (minPen === bottom) return { nx: 0, ny: 1, overlap: bottom + radius };
  if (minPen === left) return { nx: -1, ny: 0, overlap: left + radius };
  return { nx: 1, ny: 0, overlap: right + radius };
}

/**
 * Reflect velocity (vx, vy) across unit normal (nx, ny) if moving into surface.
 */
export function reflectVelocity(ball, nx, ny) {
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= 2 * dot * nx;
    ball.vy -= 2 * dot * ny;
  }
}

/**
 * Compute paddle reflection angle based on hit offset + slight paddle velocity English.
 * In Classic Mode, uses pure flat-paddle angle reflection without velocity English.
 */
export function resolvePaddleBounce(
  ball,
  paddle,
  {
    classic = false,
    speedFactor = 1.015,
    minSpeed = MIN_BALL_SPEED,
    maxSpeed = MAX_BALL_SPEED,
  } = {}
) {
  if (ball.vy <= 0) return null;
  const hit = intersectCircleRect(ball.x, ball.y, ball.radius, paddle);
  if (!hit) return null;

  // Position ball cleanly above paddle
  ball.y = paddle.y - ball.radius - 0.5;

  const paddleCenter = paddle.x + paddle.w * 0.5;
  const offset = Math.max(-1, Math.min(1, (ball.x - paddleCenter) / (paddle.w * 0.5)));
  const maxAngle = Math.PI * 0.37; // ~66 degrees
  const angle = offset * maxAngle;

  const speed = Math.max(minSpeed, Math.min(maxSpeed, Math.hypot(ball.vx, ball.vy) * speedFactor));
  ball.vx = Math.sin(angle) * speed + (classic ? 0 : paddle.vx * 0.12);
  ball.vy = -Math.cos(angle) * speed;
  ball.stallTimer = 0;

  enforceBallVelocity(ball, minSpeed, maxSpeed);
  return { offset };
}
