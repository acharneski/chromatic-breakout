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
    'Color in Chromatic Breakout is live gameplay feedback. Nine ThemeCAD-solved palettes form a connected color graph interpolated in perceptual OKLab space.',
  openMenu:
    'Open the Spectrum menu in the top bar to view all nine palettes, from Synthwave and Blueprint to light themes like Terracotta and Matcha.',
  switchLight:
    'Toggle Lock Theme to hold a single palette, then switch to Terracotta or Matcha. Notice how contrast and brick legibility remain balanced across every surface.',
  highContrast:
    'For maximum accessibility, High Contrast locks crisp luminance separation across paddles, balls, bricks, and HUD controls.',
  dynamicDrift:
    'Unlock the theme and break a Prism brick in live play to trigger a smooth chromatic glide and color-wave ripple across the entire arena.',
  closing:
    'Every transition stays readable mid-flight because the entire palette graph is constraint-solved by ThemeCAD.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '02-chromatic-spectrum',
    title: 'Episode 2 — ThemeCAD Perceptual Color Graph',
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

test('Episode 2: Spectrum menu, Lock Theme, light/high-contrast presets, and Prism drift', async ({ page }) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 2',
    title: 'ThemeCAD Perceptual Color Graph',
    subtitle: 'Switch live across nine OKLab-solved palettes, lock themes, and trigger Prism glides.',
    commands: ['Spectrum Menu', 'Lock Theme', 'Light & High Contrast', 'Prism Drift'],
  });

  await page.goto(appUrl);
  await demoClick(page, page.locator('#btn-primary'), paced, 300);
  await page.keyboard.press('Space');
  await expect(page.locator('#game-overlay')).toBeHidden();
  await setAutoPaddle(page, true);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.openMenu, async () => {
    await demoClick(page, page.locator('.theme-dropdown summary'), paced, 400);
    await expect(page.locator('#theme-list .theme-option')).toHaveCount(11);
  });
  await demo.capture(page, 'spectrum-menu', 'Spectrum dropdown showing all 9 ThemeCAD palettes with swatches.');

  await narrator.speakDuring(page, NARRATION.switchLight, async () => {
    await demoClick(page, page.locator('#toggle-lock-theme'), paced, 350);
    await demoClick(page, page.locator('.theme-option[data-theme-id="questLog"]'), paced, 700);
    if (paced) await page.waitForTimeout(900);
    await demoClick(page, page.locator('.theme-option[data-theme-id="powerUp"]'), paced, 700);
    await expect(page.locator('#pill-spectrum')).toContainText('Power Up');
  });
  await demo.capture(page, 'matcha-locked', 'Locked Matcha light theme preserving crisp contrast across the arena.');

  await narrator.speakDuring(page, NARRATION.highContrast, async () => {
    await demoClick(page, page.locator('.theme-option[data-theme-id="hardcoreMode"]'), paced, 600);
    await expect(page.locator('#pill-spectrum')).toContainText('Hardcore Mode');
  });
  await demo.capture(page, 'high-contrast', 'High Contrast accessibility preset locked in the Spectrum menu.');

  await narrator.speakDuring(page, NARRATION.dynamicDrift, async () => {
    await demoClick(page, page.locator('#toggle-lock-theme'), paced, 350);
    await demoClick(page, page.locator('.theme-option[data-theme-id="synthwave"]'), paced, 350);
    await demoClick(page, page.locator('.theme-dropdown summary'), paced, 300);
    // Steer ball cleanly into a Prism brick to trigger an immediate chromatic wave
    await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            bricks: Array<{ alive: boolean; type: string; x: number; y: number; w: number; h: number }>;
            balls: Array<{ x: number; y: number; vx: number; vy: number; radius: number; stuck: boolean }>;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      const prism = g.bricks.find((b) => b.alive && b.type === 'prism');
      const ball = g.balls[0];
      if (prism && ball) {
        ball.stuck = false;
        ball.x = prism.x + prism.w * 0.5;
        ball.y = prism.y + prism.h + ball.radius + 8;
        ball.vx = 40;
        ball.vy = -520;
      }
      for (let i = 0; i < 40; i++) g.update(1 / 120);
    });
    if (paced) await page.waitForTimeout(1600);
  });
  await demo.capture(page, 'prism-chromatic-wave', 'Live Prism brick impact triggering a smooth OKLab spectrum transition.');

  await narrator.say(page, NARRATION.closing);
  await setAutoPaddle(page, false);
  await showOutroSplash(page, narrator);
});
