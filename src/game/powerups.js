import { WORLD_HEIGHT } from './entities.js';

/**
 * Powerup definitions, weighted spawning, and falling capsule simulation.
 */

export const POWERUP_TYPES = [
  { id: 'MULTIBALL', label: '×3', name: 'Multi-Ball', weight: 28, token: 'accent' },
  { id: 'WIDE', label: '⇔', name: 'Wide Paddle', weight: 22, token: 'paddle' },
  { id: 'PIERCE', label: '◆', name: 'Prism Pierce', weight: 16, token: 'brand' },
  { id: 'SHIELD', label: '═', name: 'Phase Shield', weight: 14, token: 'portal' },
  { id: 'ZERO_G', label: '◎', name: 'Zero-G Dampener', weight: 10, token: 'gravity' },
  { id: 'SLOW', label: '◷', name: 'Time Dilation', weight: 10, token: 'success' },
];

const TOTAL_WEIGHT = POWERUP_TYPES.reduce((s, p) => s + p.weight, 0);

export function rollPowerupType(hasGravity = false) {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const p of POWERUP_TYPES) {
    r -= p.weight;
    if (r <= 0) {
      if (p.id === 'ZERO_G' && !hasGravity) {
        return POWERUP_TYPES[0]; // Fallback to Multi-Ball on zero-G levels
      }
      return p;
    }
  }
  return POWERUP_TYPES[0];
}

export function createPowerupCapsule(x, y, typeDef, { fallSpeed = 175 } = {}) {
  return {
    x,
    y,
    w: 44,
    h: 22,
    vy: fallSpeed,
    type: typeDef.id,
    label: typeDef.label,
    name: typeDef.name,
    token: typeDef.token,
    alive: true,
    pulse: Math.random() * Math.PI * 2,
  };
}

export function updatePowerups(powerups, dt, paddle, onCollect) {
  for (const p of powerups) {
    if (!p.alive) continue;
    p.y += p.vy * dt;
    p.pulse += dt * 5;

    // AABB overlap with paddle
    if (
      p.x + p.w * 0.5 > paddle.x &&
      p.x - p.w * 0.5 < paddle.x + paddle.w &&
      p.y + p.h * 0.5 > paddle.y &&
      p.y - p.h * 0.5 < paddle.y + paddle.h
    ) {
      p.alive = false;
      onCollect(p);
      continue;
    }

    if (p.y - p.h > WORLD_HEIGHT + 20) {
      p.alive = false;
    }
  }
}
