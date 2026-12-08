import { test, expect } from '@playwright/test';
import {
  demoClick,
  installDemoCursor,
  setAutoPaddle,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from '../fixtures/demoHarness';

const NARRATION = {
  intro:
    'Welcome to Chromatic Breakout, a Breakout remix driven by perceptual OKLab color graphs, adaptive synth audio, and evolving physics rules.',
  start:
    'Click Play Campaign to launch Level 1, First Light — a classic zero-G arena with standard bounce walls and a six-color hexagonal brick chord.',
  rally:
    'Press Space to launch the ball. As the paddle returns each volley, combos build up and gently steer the arena through neighboring ThemeCAD palettes.',
  pause:
    'Press P or click Pause at any time to freeze the playfield, inspect your score, and resume right where you left off.',
  closing:
    'With crisp controls and live chromatic feedback, First Light sets the stage for the ten-level campaign ahead.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '01-first-light',
    title: 'Episode 1 — First Light & Core Gameplay',
    narrationLines: Object.values(NARRATION),
  });
});

test.beforeEach(({}, testInfo) => {
  ep?.demo.startSection(testInfo.title);
});

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (video) {
    rawVideoPath = await video.path();
  }
  passed = testInfo.status === 'passed';
  ep?.demo.endSection(passed ? 'passed' : 'failed', testInfo.duration);
});

test.afterAll(async () => {
  await ep?.stopAll(passed, rawVideoPath);
});

test('Episode 1: Title screen, launching Level 1, live rally, and pause flow', async ({ page }) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 1',
    title: 'First Light & Core Gameplay',
    subtitle: 'Explore the HUD, launch into Level 1, build combos, and test pause controls.',
    commands: ['Play Campaign', 'Launch Ball', 'Combo Rally', 'Pause & Resume'],
  });

  await page.goto(appUrl);
  await expect(page.locator('#overlay-title')).toHaveText('Chromatic Breakout');
  await expect(page.locator('#game-canvas')).toBeVisible();

  await narrator.say(page, NARRATION.intro);
  await demo.capture(page, 'title-screen', 'Title overlay with live rendered canvas and top HUD bar.');

  await narrator.speakDuring(page, NARRATION.start, async () => {
    await demoClick(page, page.locator('#btn-primary'), paced, 450);
    await expect(page.locator('#hud-level')).toContainText('First Light');
  });
  await demo.capture(page, 'level-1-intro', 'Level 1: First Light intro card displaying active physics rules.');

  await narrator.speakDuring(page, NARRATION.rally, async () => {
    await page.keyboard.press('Space');
    await expect(page.locator('#game-overlay')).toBeHidden();
    await setAutoPaddle(page, true);
    // Ensure a brisk, lively rally even in fast mode
    if (!paced) {
      await page.evaluate(() => {
        const g = (window as unknown as { __chromatic: { game: { update: (dt: number) => void } } }).__chromatic.game;
        for (let i = 0; i < 60; i++) g.update(1 / 60);
      });
    } else {
      await page.waitForTimeout(3200);
    }
  });
  await demo.capture(page, 'live-rally', 'Active Level 1 rally with brick impacts, score updates, and combo tracking.');

  await narrator.speakDuring(page, NARRATION.pause, async () => {
    await demoClick(page, page.locator('#btn-pause'), paced, 400);
    await expect(page.locator('#overlay-title')).toHaveText('Paused');
    if (paced) await page.waitForTimeout(900);
  });
  await demo.capture(page, 'paused-overlay', 'Paused overlay showing current level, score, and high score.');

  await demoClick(page, page.locator('#btn-primary'), paced, 350);
  await expect(page.locator('#game-overlay')).toBeHidden();

  await narrator.say(page, NARRATION.closing);
  await setAutoPaddle(page, false);
  await showOutroSplash(page, narrator);
});
