import { test, expect } from '@playwright/test';

/**
 * Helper to collect runtime errors (ignoring the known upstream Tartlet worker
 * fallback warning when running without Vite's /assets/eval-worker-*.js).
 */
function attachErrorTrackers(page) {
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore 404 for upstream Tartlet optional worker bundle
      if (text.includes('eval-worker-')) return;
      consoleErrors.push(text);
    }
  });
  return { pageErrors, consoleErrors };
}

test.describe('Chromatic Breakout E2E Suite', () => {
  test('boots cleanly with zero uncaught errors and renders canvas + HUD', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorTrackers(page);
    await page.goto('/');

    await expect(page.locator('#overlay-title')).toHaveText('Chromatic Breakout');
    await expect(page.locator('#btn-primary')).toBeVisible();
    await expect(page.locator('#game-canvas')).toBeVisible();

    // Verify ThemeCAD CSS variables are applied
    const canvasColor = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--color-canvas').trim()
    );
    expect(canvasColor.length).toBeGreaterThan(0);

    // Verify canvas is non-blank (actually painted by GameRenderer)
    const hasPixels = await page.evaluate(() => {
      const c = document.getElementById('game-canvas');
      const ctx = c.getContext('2d');
      const data = ctx.getImageData(0, 0, 100, 100).data;
      return data.some((v, idx) => idx % 4 !== 3 && v > 0);
    });
    expect(hasPixels).toBe(true);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Spectrum theme picker lists all 9 ThemeCAD themes and supports Lock Theme', async ({ page }) => {
    const { pageErrors } = attachErrorTrackers(page);
    await page.goto('/');

    await page.locator('.theme-dropdown summary').click();
    const options = page.locator('#theme-list .theme-option');
    await expect(options).toHaveCount(9);

    // Select a light theme (Terracotta) and lock it
    await page.locator('#toggle-lock-theme').check();
    await page.locator('.theme-option[data-theme-id="terracotta"]').click();

    const statusLabel = await page.evaluate(() => window.__chromatic.colorGraph.getStatusLabel());
    expect(statusLabel).toContain('Terracotta');
    expect(statusLabel).toContain('Locked');

    // Unlock and verify dynamic drift works
    await page.locator('#toggle-lock-theme').uncheck();
    const unlockedLabel = await page.evaluate(() => window.__chromatic.colorGraph.getStatusLabel());
    expect(unlockedLabel).not.toContain('Locked');

    expect(pageErrors).toEqual([]);
  });

  test('Tartlet soundtrack loads cleanly and Synth drawer / Mute toggle work', async ({ page }) => {
    const { pageErrors, consoleErrors } = attachErrorTrackers(page);
    await page.goto('/');

    // Click Play Campaign (user gesture unlocks Web Audio)
    await page.locator('#btn-primary').click();

    // Open Synth drawer
    await page.locator('#btn-audio-drawer').click();
    await expect(page.locator('#audio-drawer')).toBeVisible();
    await expect(page.locator('#soundtrack-player')).toBeVisible();

    // Wait for Tartlet soundtrack source to load and check
    await page.waitForFunction(() => {
      const p = document.getElementById('soundtrack-player');
      return p && p.source && p.source.includes('setcpm');
    });

    const diagErrors = await page.evaluate(() => {
      const p = document.getElementById('soundtrack-player');
      return (p.diagnostics || []).filter((d) => d.severity === 'error');
    });
    expect(diagErrors).toEqual([]);

    // Toggle Mute
    await page.locator('#btn-mute').click();
    await expect(page.locator('#btn-mute')).toHaveText('Sound: Off');
    await page.locator('#btn-mute').click();
    await expect(page.locator('#btn-mute')).toHaveText('Sound: On');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('core gameplay: launch ball, move paddle, pause/resume, and break bricks', async ({ page }) => {
    const { pageErrors } = attachErrorTrackers(page);
    await page.goto('/');

    await page.locator('#btn-primary').click();

    // Launch immediately with Space (skips remaining levelIntro timer)
    await page.keyboard.press('Space');
    await expect(page.locator('#game-overlay')).toBeHidden();

    const initialState = await page.evaluate(() => ({
      phase: window.__chromatic.game.phase,
      stuck: window.__chromatic.game.balls[0].stuck,
      paddleX: window.__chromatic.game.paddle.x,
    }));
    expect(initialState.phase).toBe('playing');
    expect(initialState.stuck).toBe(false);

    // Keyboard paddle movement
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(180);
    await page.keyboard.up('ArrowRight');
    const movedPaddleX = await page.evaluate(() => window.__chromatic.game.paddle.x);
    expect(movedPaddleX).toBeGreaterThan(initialState.paddleX + 20);

    // Pause and resume
    await page.keyboard.press('p');
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    await page.keyboard.press('p');
    await expect(page.locator('#game-overlay')).toBeHidden();

    // Direct ball into a brick and verify score increments
    const scoreAfterHit = await page.evaluate(() => {
      const g = window.__chromatic.game;
      const brick = g.bricks.find((b) => b.alive && b.type === 'standard');
      const ball = g.balls[0];
      ball.x = brick.x + brick.w * 0.5;
      ball.y = brick.y + brick.h + ball.radius - 1;
      ball.vx = 0;
      ball.vy = -500;
      g.update(1 / 120);
      return g.score;
    });
    expect(scoreAfterHit).toBeGreaterThan(0);

    expect(pageErrors).toEqual([]);
  });

  test('special rules: wrap walls, gravity well curvature, advancing blocks & reactive polarity', async ({ page }) => {
    const { pageErrors } = attachErrorTrackers(page);
    await page.goto('/');

    // 1. Level 2: Wrap Horizon
    const wrapResult = await page.evaluate(() => {
      const g = window.__chromatic.game;
      g.loadLevel(2, 'playing');
      const ball = g.balls[0];
      ball.stuck = false;
      ball.x = 2;
      ball.y = 400;
      ball.vx = -500;
      ball.vy = -100;
      g.update(0.02);
      return {
        x: ball.x,
        wrapActive: g.boundaries.isWrapActive(),
        label: g.boundaries.getLabel(),
      };
    });
    expect(wrapResult.wrapActive).toBe(true);
    expect(wrapResult.label).toBe('WRAP WALLS');
    expect(wrapResult.x).toBeGreaterThan(750);

    // 2. Level 5: Singularity gravity well curves trajectory
    const gravResult = await page.evaluate(() => {
      const g = window.__chromatic.game;
      g.loadLevel(5, 'playing');
      const ball = g.balls[0];
      ball.stuck = false;
      ball.x = 280;
      ball.y = 500;
      ball.vx = 0;
      ball.vy = -480;
      g.update(0.1);
      return { vx: ball.vx, label: g.gravity.getLabel() };
    });
    expect(gravResult.label).toBe('SINGULARITY');
    expect(gravResult.vx).toBeGreaterThan(15); // Pulled rightward toward center well

    // 3. Level 4: Advancing blocks step downward and recover on danger-line breach
    const advanceResult = await page.evaluate(() => {
      const g = window.__chromatic.game;
      g.loadLevel(4, 'playing');
      g.balls[0].stuck = false;
      g.balls[0].x = 400;
      g.balls[0].y = 650;
      g.balls[0].vx = 120;
      g.balls[0].vy = -120;
      const startOffset = g.formation.offsetY;
      // Step 4.2s forward (past stepInterval=4.0s)
      for (let i = 0; i < 42; i++) g.update(0.1);
      return {
        startOffset,
        endOffset: g.formation.offsetY,
        label: g.formation.getLabel(),
      };
    });
    expect(advanceResult.label).toBe('INVADER MARCH');
    expect(advanceResult.endOffset).toBeGreaterThan(advanceResult.startOffset);

    // 4. Level 9: Prism break flips reactive gravity polarity
    const reactiveResult = await page.evaluate(() => {
      const g = window.__chromatic.game;
      g.loadLevel(9, 'playing');
      const beforePol = g.gravity.polarity;
      const prism = g.bricks.find((b) => b.alive && b.type === 'prism');
      const ball = g.balls[0];
      ball.stuck = false;
      ball.x = prism.x + prism.w * 0.5;
      ball.y = prism.y + prism.h + ball.radius - 1;
      ball.vx = 0;
      ball.vy = -500;
      g.update(1 / 120);
      return { beforePol, afterPol: g.gravity.polarity };
    });
    expect(reactiveResult.afterPol).toBe(-reactiveResult.beforePol);

    expect(pageErrors).toEqual([]);
  });

  test('powerups and level clear progression work end-to-end', async ({ page }) => {
    const { pageErrors } = attachErrorTrackers(page);
    await page.goto('/');

    const result = await page.evaluate(() => {
      const g = window.__chromatic.game;
      g.loadLevel(1, 'playing');
      g.balls[0].stuck = false;

      // Simulate collecting Multi-Ball
      g._collectPowerup({ type: 'MULTIBALL', x: 400, y: 800, token: 'accent', name: 'Multi-Ball' });
      const ballCountAfterMulti = g.balls.length;

      // Clear all destructible bricks to trigger levelClear
      for (const b of g.bricks) {
        if (b.type !== 'bumper') b.alive = false;
      }
      g.update(1 / 120);

      return {
        ballCountAfterMulti,
        phaseAfterClear: g.phase,
        scoreAfterClear: g.score,
      };
    });

    expect(result.ballCountAfterMulti).toBe(3);
    expect(result.phaseAfterClear).toBe('levelClear');
    expect(result.scoreAfterClear).toBeGreaterThanOrEqual(500);
    await expect(page.locator('#overlay-title')).toHaveText('Level 1 Clear!');

    expect(pageErrors).toEqual([]);
  });
});
