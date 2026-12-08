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
    'Beyond classic Breakout, Chromatic Breakout layers toroidal wrap portals and dynamic gravity fields onto each stage of the campaign.',
  wrapHorizon:
    'Level 2, Wrap Horizon, turns both side boundaries into glowing toroidal portals. Shots aimed at the edge emerge seamlessly on the opposite side.',
  singularity:
    'Level 5, Singularity, places a central gravity well right in the middle of the arena, bending ball trajectories into dramatic orbital arcs around wrap walls.',
  vortex:
    'Level 8, Chromatic Vortex, combines swirling rotational currents with phased walls that cycle between solid reflectors and open portals, plus indestructible bumpers.',
  closing:
    'Each level updates the rule strip at the top of the arena so you can read the active gravity, boundary, and formation rules at a glance.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '03-physics-and-portals',
    title: 'Episode 3 — Gravity Fields & Wrap Portals',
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

test('Episode 3: Wrap Horizon, Singularity gravity well, and Chromatic Vortex', async ({ page }) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 3',
    title: 'Gravity Fields & Wrap Portals',
    subtitle: 'Toroidal side portals, central gravity wells, and swirling chromatic vortices.',
    commands: ['Wrap Horizon', 'Singularity Well', 'Chromatic Vortex', 'Phased Walls'],
  });

  await page.goto(appUrl);
  await demoClick(page, page.locator('#btn-primary'), paced, 300);
  await page.keyboard.press('Space');
  await expect(page.locator('#game-overlay')).toBeHidden();
  await setAutoPaddle(page, true);

  await narrator.say(page, NARRATION.intro);

  // Level 2: Wrap Horizon
  await narrator.speakDuring(page, NARRATION.wrapHorizon, async () => {
    await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            loadLevel: (n: number, phase: string) => void;
            balls: Array<{ x: number; y: number; vx: number; vy: number; stuck: boolean }>;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      g.loadLevel(2, 'playing');
      const b = g.balls[0];
      b.stuck = false;
      b.x = 180;
      b.y = 540;
      b.vx = -480;
      b.vy = -210;
      for (let i = 0; i < 30; i++) g.update(1 / 120);
    });
    await expect(page.locator('#pill-walls')).toHaveText('WRAP WALLS');
    if (paced) await page.waitForTimeout(2600);
  });
  await demo.capture(page, 'level-2-wrap-horizon', 'Level 2: Wrap Horizon with active toroidal side portals.');

  // Level 5: Singularity
  await narrator.speakDuring(page, NARRATION.singularity, async () => {
    await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            loadLevel: (n: number, phase: string) => void;
            balls: Array<{ x: number; y: number; vx: number; vy: number; stuck: boolean }>;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      g.loadLevel(5, 'playing');
      const b = g.balls[0];
      b.stuck = false;
      b.x = 240;
      b.y = 600;
      b.vx = 110;
      b.vy = -480;
      for (let i = 0; i < 45; i++) g.update(1 / 120);
    });
    await expect(page.locator('#pill-gravity')).toHaveText('SINGULARITY');
    if (paced) await page.waitForTimeout(2800);
  });
  await demo.capture(page, 'level-5-singularity', 'Level 5: Singularity central gravity well curving the ball trajectory.');

  // Level 8: Chromatic Vortex
  await narrator.speakDuring(page, NARRATION.vortex, async () => {
    await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            loadLevel: (n: number, phase: string) => void;
            balls: Array<{ x: number; y: number; vx: number; vy: number; stuck: boolean }>;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      g.loadLevel(8, 'playing');
      const b = g.balls[0];
      b.stuck = false;
      b.x = 320;
      b.y = 620;
      b.vx = 180;
      b.vy = -460;
      for (let i = 0; i < 45; i++) g.update(1 / 120);
    });
    await expect(page.locator('#hud-level')).toContainText('Chromatic Vortex');
    if (paced) await page.waitForTimeout(2800);
  });
  await demo.capture(page, 'level-8-vortex', 'Level 8: Chromatic Vortex with rotational currents, bumpers, and phased walls.');

  await narrator.say(page, NARRATION.closing);
  await setAutoPaddle(page, false);
  await showOutroSplash(page, narrator);
});
