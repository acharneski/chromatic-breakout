/**
 * Chromatic Breakout — 11-Level Difficulty Calibration (`grade-3`..`grade-10` [Normal], `hard`, `very-hard`, `insane`).
 *
 * `grade-10` (Normal) preserves the exact original gameplay baseline:
 *   - 3 starting lives (max 5), extra life at 5,000 then +7,500
 *   - 128px base paddle width
 *   - Ball speed: 1.0x (min 370, max 780, launch 500 Signature / 480..660 Classic)
 *   - Gravity field & advancing formation speeds: 1.0x
 *   - Powerup drops: 1.0x (18% standard, 55% prism), fall speed 175px/s, duration 1.0x
 *   - Combo window: 3.5s
 *   - Heavy armored bricks: up to 3 HP, no opening shield, no launch aim preview
 */

import { describeDifficulty, interpolateDifficulty } from './difficultySync.js';
import { MAX_BALL_SPEED, MIN_BALL_SPEED } from './engine/physics.js';

function roundTo(value, decimals = 3) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Compute calibrated gameplay parameters for any canonical difficulty ID or rank.
 * @param {string|number|object} [levelOrId='grade-10']
 */
export function getDifficultyConfig(levelOrId = 'grade-10') {
  const info = describeDifficulty(levelOrId);
  const { id, rank } = info;

  // Continuous arcade pacing & physics curves anchored at Grade 10 (Normal)
  const ballSpeedScale = roundTo(interpolateDifficulty(0.62, 1.0, 1.35, id), 3);
  const minBallSpeed = Math.round(MIN_BALL_SPEED * ballSpeedScale);
  const maxBallSpeed = Math.round(MAX_BALL_SPEED * ballSpeedScale);
  const signatureLaunchSpeed = Math.round(500 * ballSpeedScale);
  const signatureRestSpeed = Math.round(490 * ballSpeedScale);

  const paddleWidth = Math.round(interpolateDifficulty(176, 128, 92, id));
  const startingLives = Math.max(1, Math.round(interpolateDifficulty(5, 3, 1, id)));
  const maxLives = Math.max(5, startingLives + 2);
  const extraLifeScore = Math.round(interpolateDifficulty(3000, 5000, 9000, id) / 250) * 250;
  const extraLifeStep = Math.round(interpolateDifficulty(4500, 7500, 12000, id) / 250) * 250;

  const gravityScale = roundTo(interpolateDifficulty(0.45, 1.0, 1.4, id), 3);
  const advanceSpeedScale = roundTo(interpolateDifficulty(0.5, 1.0, 1.5, id), 3);

  const powerupDropScale = roundTo(interpolateDifficulty(1.65, 1.0, 0.55, id), 3);
  const powerupFallSpeed = Math.round(interpolateDifficulty(125, 175, 235, id));
  const powerupDurationScale = roundTo(interpolateDifficulty(1.45, 1.0, 0.65, id), 3);

  const comboWindow = roundTo(interpolateDifficulty(5.5, 3.5, 2.1, id), 2);
  const paddleSpeedFactor = roundTo(interpolateDifficulty(1.008, 1.015, 1.028, id), 4);
  const classicPaddleSpeedFactor = roundTo(interpolateDifficulty(1.012, 1.022, 1.036, id), 4);

  // Pedagogical / accessibility aids for younger grades
  const maxBrickHp = rank <= 4 ? 2 : 3;
  const startWithShield = rank <= 5;
  const aimGuide = rank <= 6 ? 'full' : rank <= 9 ? 'short' : 'none';

  return Object.freeze({
    id: info.id,
    label: info.label,
    shortLabel: info.shortLabel,
    rank: info.rank,
    ballSpeedScale,
    minBallSpeed,
    maxBallSpeed,
    signatureLaunchSpeed,
    signatureRestSpeed,
    paddleWidth,
    startingLives,
    maxLives,
    extraLifeScore,
    extraLifeStep,
    gravityScale,
    advanceSpeedScale,
    powerupDropScale,
    powerupFallSpeed,
    powerupDurationScale,
    comboWindow,
    paddleSpeedFactor,
    classicPaddleSpeedFactor,
    maxBrickHp,
    startWithShield,
    aimGuide,
  });
}
