import { test, expect } from '@playwright/test';

/**
 * Helper to collect runtime errors, Tartlet worker fallback warnings, and failed
 * HTTP requests (4xx/5xx, e.g. root-relative /assets/* or /favicon.ico).
 */
function attachErrorTrackers(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const failedResponses = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') {
      consoleErrors.push(text);
    } else if (msg.type() === 'warning' && text.includes('Tartlet worker unavailable')) {
      consoleErrors.push(text);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });
  return { pageErrors, consoleErrors, failedResponses };
}

test.describe('Chromatic Breakout E2E Suite', () => {
  test('boots cleanly with zero uncaught errors and renders canvas + HUD', async ({ page }) => {
    const { pageErrors, consoleErrors, failedResponses } = attachErrorTrackers(page);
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
    expect(failedResponses).toEqual([]);
  });

  test('Spectrum theme picker lists all 11 ThemeCAD themes and supports Lock Theme', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorTrackers(page);
    await page.goto('/');

    await page.locator('.theme-dropdown summary').click();
    const options = page.locator('#theme-list .theme-option');
    await expect(options).toHaveCount(11);

    // Select a light theme (Quest Log) and lock it
    await page.locator('#toggle-lock-theme').check();
    await page.locator('.theme-option[data-theme-id="questLog"]').click();

    const statusLabel = await page.evaluate(() => window.__chromatic.colorGraph.getStatusLabel());
    expect(statusLabel).toContain('Quest Log');
    expect(statusLabel).toContain('Locked');

    // Unlock and verify dynamic drift works
    await page.locator('#toggle-lock-theme').uncheck();
    const unlockedLabel = await page.evaluate(() => window.__chromatic.colorGraph.getStatusLabel());
    expect(unlockedLabel).not.toContain('Locked');

    expect(pageErrors).toEqual([]);
  });

  test('Tartlet soundtrack loads cleanly and Synth drawer / Mute toggle work', async ({ page }) => {
    const { pageErrors, consoleErrors, failedResponses } = attachErrorTrackers(page);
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
    expect(failedResponses).toEqual([]);
  });

  test('core gameplay: launch ball, move paddle, pause/resume, and break bricks', async ({
    page,
  }) => {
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

  test('special rules: wrap walls, gravity well curvature, advancing blocks & reactive polarity', async ({
    page,
  }) => {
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

  test('theme transitions maintain WCAG contrast, high chroma, and smooth continuity with no abrupt jumps', async ({
    page,
  }) => {
    const { pageErrors } = attachErrorTrackers(page);
    await page.goto('/');

    const report = await page.evaluate(() => {
      function oklabToLin(c) {
        const l_ = c.L + 0.3963377774 * c.a + 0.2158037573 * c.b;
        const m_ = c.L - 0.1055613458 * c.a - 0.0638541728 * c.b;
        const s_ = c.L - 0.0894841775 * c.a - 1.291485548 * c.b;
        const l = l_ * l_ * l_;
        const m = m_ * m_ * m_;
        const s = s_ * s_ * s_;
        return [
          +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
          -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
          -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
        ];
      }
      function lum(c) {
        const [r, g, b] = oklabToLin(c);
        const cl = (v) => Math.max(0, Math.min(1, v));
        return 0.2126 * cl(r) + 0.7152 * cl(g) + 0.0722 * cl(b);
      }
      function contrast(a, b) {
        const la = lum(a);
        const lb = lum(b);
        return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
      }
      function oklabDist(a, b) {
        return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
      }

      const cg = window.__chromatic.colorGraph;
      const g = window.__chromatic.game;
      const levelsToCheck = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      let minTextCanvas = Infinity;
      let minTextSurface1 = Infinity;
      let minPaddleCanvas = Infinity;
      let minBrickCanvas = Infinity;
      let minCanvasChroma = Infinity;
      let maxCanvasStep = 0;
      let maxTextStep = 0;

      for (const lvl of levelsToCheck) {
        g.loadLevel(lvl, 'playing');
        cg.setLocked(false);
        for (const danger of [0, 0.8]) {
          let prevCanvas = null;
          let prevText = null;
          for (let step = 0; step <= 40; step++) {
            cg.edgeProgress = step / 40;
            cg.update(0.0001, { combo: danger > 0 ? 10 : 0, danger });
            const c = cg.current;
            const crText = contrast(c.text, c.canvas);
            const crSurf = contrast(c.text, c.surface1);
            const crPaddle = contrast(c.paddle, c.canvas);
            const crBrick = Math.min(
              contrast(c.brick1, c.canvas),
              contrast(c.brick2, c.canvas),
              contrast(c.brick3, c.canvas),
              contrast(c.brick4, c.canvas),
              contrast(c.brick5, c.canvas),
              contrast(c.brick6, c.canvas)
            );
            const canvasChroma = Math.hypot(c.canvas.a, c.canvas.b);
            if (crText < minTextCanvas) minTextCanvas = crText;
            if (crSurf < minTextSurface1) minTextSurface1 = crSurf;
            if (crPaddle < minPaddleCanvas) minPaddleCanvas = crPaddle;
            if (crBrick < minBrickCanvas) minBrickCanvas = crBrick;
            if (canvasChroma < minCanvasChroma) minCanvasChroma = canvasChroma;
            if (prevCanvas) {
              maxCanvasStep = Math.max(maxCanvasStep, oklabDist(prevCanvas, c.canvas));
              maxTextStep = Math.max(maxTextStep, oklabDist(prevText, c.text));
            }
            prevCanvas = { ...c.canvas };
            prevText = { ...c.text };
          }
        }
      }

      // Verify Prism shift glides smoothly from current palette (zero single-frame jump)
      g.loadLevel(1, 'playing');
      cg.dangerWeight = 0;
      cg.comboEnergy = 0;
      cg.edgeProgress = 0.35;
      cg.update(0.0001, { combo: 0, danger: 0 });
      const beforePrism = { ...cg.current.canvas };
      cg.triggerPrismShift();
      cg.update(0.0001, { combo: 0, danger: 0 });
      const prismJump = oklabDist(beforePrism, cg.current.canvas);

      // Verify paddle bounce triggers a smooth, boosted theme transition
      cg.update(0.25, { combo: 0, danger: 0 }); // clear cooldown
      const beforePaddleTarget = cg.targetVertex;
      const beforePaddleCanvas = { ...cg.current.canvas };
      const paddleShifted = cg.triggerPaddleShift(0.6);
      cg.update(0.0001, { combo: 0, danger: 0 });
      const paddleJump = oklabDist(beforePaddleCanvas, cg.current.canvas);
      const afterPaddleTarget = cg.targetVertex;

      // Verify forbidden cross-polarity biome is rejected and replaced with a smooth neighbor
      cg.setBiome(['hydroZone', 'powerUp']);
      const forbiddenAllowed = cg.isTransitionAllowed('hydroZone', 'powerUp');
      const resolvedTarget = cg.targetVertex;

      return {
        minTextCanvas,
        minTextSurface1,
        minPaddleCanvas,
        minBrickCanvas,
        minCanvasChroma,
        maxCanvasStep,
        maxTextStep,
        prismJump,
        paddleShifted,
        paddleJump,
        paddleChangedTarget: afterPaddleTarget !== beforePaddleTarget,
        forbiddenAllowed,
        resolvedTarget,
      };
    });

    expect(report.minTextCanvas).toBeGreaterThanOrEqual(7.0);
    expect(report.minTextSurface1).toBeGreaterThanOrEqual(5.5);
    expect(report.minPaddleCanvas).toBeGreaterThanOrEqual(7.0);
    expect(report.minBrickCanvas).toBeGreaterThanOrEqual(4.5);
    expect(report.minCanvasChroma).toBeGreaterThanOrEqual(0.065);
    expect(report.maxCanvasStep).toBeLessThan(0.04);
    expect(report.maxTextStep).toBeLessThan(0.04);
    expect(report.prismJump).toBeLessThan(0.01);
    expect(report.paddleShifted).toBe(true);
    expect(report.paddleChangedTarget).toBe(true);
    expect(report.paddleJump).toBeLessThan(0.01);
    expect(report.forbiddenAllowed).toBe(false);
    expect(report.resolvedTarget).not.toBe('powerUp');
    expect(pageErrors).toEqual([]);
  });

  test('ThemeCAD & Tartlet documentation is wired into the game UI and renders cleanly', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, failedResponses } = attachErrorTrackers(page);
    await page.goto('/');

    // Header Docs button, Spectrum dropdown link, and Synth drawer link
    const docsLink = page.locator('#link-docs');
    await expect(docsLink).toBeVisible();
    await expect(docsLink).toHaveAttribute('href', './docs/tartlet-and-themecad.html');

    await page.locator('.theme-dropdown summary').click();
    await expect(page.locator('.panel-doc-link')).toHaveAttribute(
      'href',
      './docs/tartlet-and-themecad.html#themecad'
    );

    await page.locator('#btn-audio-drawer').click();
    await expect(page.locator('.drawer-doc-link')).toHaveAttribute(
      'href',
      './docs/tartlet-and-themecad.html#tartlet'
    );

    // Navigate to docs page and verify ThemeCAD styling + interactive theme preview
    await docsLink.click();
    await expect(page).toHaveURL(/\/docs\/tartlet-and-themecad\.html$/);
    await expect(page.locator('h1')).toContainText('ThemeCAD & Tartlet');
    await expect(page.locator('#theme-swatch-grid .swatch-card')).toHaveCount(11);

    await page.locator('#theme-swatch-grid .swatch-card[data-theme-id="powerUp"]').click();
    const appliedTheme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme')
    );
    expect(appliedTheme).toBe('powerUp');

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test('foreground ball track multiplies on multiball, rotates voices on powerup, and varies block SFX', async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, failedResponses } = attachErrorTrackers(page);
    await page.goto('/');

    // Start game (unlocks Web Audio and starts Tartlet soundtrack)
    await page.locator('#btn-primary').click();
    await page.keyboard.press('Space');

    // Wait for Tartlet soundtrack to be playing with ball & multiball tracks
    await page.waitForFunction(() => {
      const p = document.getElementById('soundtrack-player');
      return p && p.playing && p.source.includes('ball:') && p.source.includes('multiball:');
    });

    const report = await page.evaluate(() => {
      const { game, audio } = window.__chromatic;
      if (game.phase !== 'playing') game.launchBalls();
      const stepAudio = (steps = 8) => {
        for (let i = 0; i < steps; i++) {
          game.update(0.05);
        }
      };

      // 1. Single ball baseline
      stepAudio(8);
      const singleParams = audio.getLastParams();
      const initialVoice = audio.ballVoiceIndex;
      const flushesBeforeIdle = audio.paramFlushCount;
      // Steady state with 10 tiny steps should be heavily batched/debounced
      for (let i = 0; i < 10; i++) {
        audio.update(0.016, {
          combo: 0,
          danger: 0,
          ballCount: 1,
          activeBallCount: 1,
          ballXNorm: 0.5,
          ballYNorm: 0.5,
        });
      }
      const flushesDuringSteady = audio.paramFlushCount - flushesBeforeIdle;

      // 2. Collect MULTIBALL -> voice rotates & ball track multiplies / echoes
      game._collectPowerup({
        type: 'MULTIBALL',
        x: 400,
        y: 700,
        name: 'Multi-Ball',
        token: 'accent',
      });
      stepAudio(10);
      const multiVoice = audio.ballVoiceIndex;
      const multiParams = audio.getLastParams();

      // 3. Collect PIERCE -> voice rotates again & harmonic overdrive / fshift engages
      game._collectPowerup({
        type: 'PIERCE',
        x: 400,
        y: 700,
        name: 'Prism Pierce',
        token: 'brand',
      });
      stepAudio(10);
      const pierceVoice = audio.ballVoiceIndex;
      const pierceParams = audio.getLastParams();

      // 4. Collect SHIELD -> voice rotates & ringmod halo engages
      game._collectPowerup({
        type: 'SHIELD',
        x: 400,
        y: 700,
        name: 'Phase Shield',
        token: 'portal',
      });
      stepAudio(10);
      const shieldVoice = audio.ballVoiceIndex;
      const shieldParams = audio.getLastParams();

      // 5. Collect SLOW -> voice wraps around & tremolo/delay/shape engage
      game._collectPowerup({
        type: 'SLOW',
        x: 400,
        y: 700,
        name: 'Time Dilation',
        token: 'success',
      });
      stepAudio(10);
      const slowVoice = audio.ballVoiceIndex;
      const slowParams = audio.getLastParams();

      // 6. Exercise varied block SFX burst across all 6 standard slots + armored/prism/nova/bumper
      for (let slot = 0; slot < 6; slot++) {
        audio.sfx.playBrickHit({
          combo: slot + 1,
          xNorm: slot / 5,
          type: 'standard',
          slot,
          row: slot % 4,
          broken: true,
        });
      }
      audio.sfx.playBrickHit({
        combo: 2,
        xNorm: 0.3,
        type: 'armored',
        hp: 2,
        maxHp: 3,
        broken: false,
      });
      audio.sfx.playBrickHit({
        combo: 3,
        xNorm: 0.4,
        type: 'armored',
        hp: 1,
        maxHp: 3,
        broken: false,
      });
      audio.sfx.playBrickHit({
        combo: 4,
        xNorm: 0.5,
        type: 'armored',
        hp: 0,
        maxHp: 3,
        broken: true,
      });
      audio.sfx.playBrickHit({ combo: 5, xNorm: 0.6, type: 'prism', broken: true });
      audio.sfx.playBrickHit({ combo: 6, xNorm: 0.7, type: 'nova', broken: true });
      audio.sfx.playBumperHit({ xNorm: 0.5 });

      return {
        initialVoice,
        multiVoice,
        pierceVoice,
        shieldVoice,
        slowVoice,
        flushesDuringSteady,
        ballCount: game.balls.length,
        singleParams,
        multiParams,
        pierceParams,
        shieldParams,
        slowParams,
      };
    });

    // Base voice rotates through all 4 timbres and wraps back to 0
    expect(report.initialVoice).toBe(0);
    expect(report.multiVoice).toBe(1);
    expect(report.pierceVoice).toBe(2);
    expect(report.shieldVoice).toBe(3);
    expect(report.slowVoice).toBe(0);

    // Debouncing/batching keeps steady-state worker param flushes minimal
    expect(report.flushesDuringSteady).toBeLessThanOrEqual(2);

    // Single ball vs Multiball multiplication & echo
    expect(report.singleParams.ballPly).toBe(1);
    expect(report.singleParams.multiGain).toBe(0);
    expect(report.ballCount).toBeGreaterThan(1);
    expect(report.multiParams.ballPly).toBeGreaterThanOrEqual(2);
    expect(report.multiParams.ballUnison).toBeGreaterThanOrEqual(2);
    expect(report.multiParams.multiGain).toBeGreaterThan(0.05);
    expect(report.multiParams.ballDelay).toBeGreaterThan(report.singleParams.ballDelay);

    // Powerup-specific DSP effects
    expect(report.pierceParams.ballShape).toBeGreaterThan(0.1);
    expect(report.pierceParams.ballFshift).toBeGreaterThan(20);
    expect(report.shieldParams.ballRingFreq).toBeGreaterThanOrEqual(200);
    expect(report.slowParams.ballTremDepth).toBeGreaterThan(0.1);
    expect(report.slowParams.ballLpf).toBeLessThan(report.pierceParams.ballLpf);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });
});
