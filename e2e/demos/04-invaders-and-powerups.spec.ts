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
    'Later arenas fuse Breakout with Space Invaders: brick formations sway and march toward the danger line while special bricks and powerups raise the stakes.',
  march:
    'In Level 4, March of Prisms, the entire wall steps downward on a rhythmic timer. Break Nova bricks to trigger three-by-three chain explosions that clear space fast.',
  powerups:
    'Destroyed bricks drop capsules like Multi-Ball, Wide Paddle, Prism Pierce, and Phase Shield. Stack them to unleash chaotic high-combo clears.',
  reactive:
    'In Level 9, Invasion Cascade, breaking a Prism brick flips gravity polarity in real time while the armored swarm continues its descent.',
  closing:
    'Clear all ten curated stages to unlock the Endless Chromatic Loop, where descent speed and tactical pressure escalate indefinitely.',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '04-invaders-and-powerups',
    title: 'Episode 4 — Advancing Formations & Powerups',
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

test('Episode 4: Invader march, Nova explosions, Multi-Ball powerups, and reactive gravity', async ({ page }) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 4',
    title: 'Advancing Formations & Powerups',
    subtitle: 'Marching invader walls, Nova chain blasts, Multi-Ball, and reactive gravity flips.',
    commands: ['Invader March', 'Nova Blasts', 'Multi-Ball & Shield', 'Reactive Gravity'],
  });

  await page.goto(appUrl);
  await demoClick(page, page.locator('#btn-primary'), paced, 300);
  await page.keyboard.press('Space');
  await expect(page.locator('#game-overlay')).toBeHidden();
  await setAutoPaddle(page, true);

  await narrator.say(page, NARRATION.intro);

  // Level 4: March of Prisms + Nova blast
  await narrator.speakDuring(page, NARRATION.march, async () => {
    await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            loadLevel: (n: number, phase: string) => void;
            bricks: Array<{ alive: boolean; type: string; x: number; y: number; w: number; h: number }>;
            balls: Array<{ x: number; y: number; vx: number; vy: number; radius: number; stuck: boolean }>;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      g.loadLevel(4, 'playing');
      const nova = g.bricks.find((b) => b.alive && b.type === 'nova');
      const ball = g.balls[0];
      ball.stuck = false;
      if (nova) {
        ball.x = nova.x + nova.w * 0.5;
        ball.y = nova.y + nova.h + ball.radius + 6;
        ball.vx = 60;
        ball.vy = -520;
      }
      for (let i = 0; i < 40; i++) g.update(1 / 120);
    });
    await expect(page.locator('#pill-advance')).toHaveText('INVADER MARCH');
    if (paced) await page.waitForTimeout(2400);
  });
  await demo.capture(page, 'level-4-invader-march', 'Level 4: March of Prisms with stepping invader formation and Nova chain blast.');

  // Trigger Multi-Ball, Wide Paddle, and Phase Shield
  await narrator.speakDuring(page, NARRATION.powerups, async () => {
    const ballCount = await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            balls: Array<unknown>;
            _collectPowerup: (p: { type: string; x: number; y: number; token: string; name: string }) => void;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      g._collectPowerup({ type: 'WIDE', x: 400, y: 820, token: 'paddle', name: 'Wide Paddle' });
      g._collectPowerup({ type: 'SHIELD', x: 400, y: 820, token: 'portal', name: 'Phase Shield' });
      g._collectPowerup({ type: 'MULTIBALL', x: 400, y: 820, token: 'accent', name: 'Multi-Ball' });
      for (let i = 0; i < 30; i++) g.update(1 / 120);
      return g.balls.length;
    });
    expect(ballCount).toBeGreaterThanOrEqual(3);
    if (paced) await page.waitForTimeout(2800);
  });
  await demo.capture(page, 'powerup-frenzy', 'Multi-Ball, Wide Paddle, and Phase Shield active simultaneously.');

  // Level 9: Invasion Cascade (reactive gravity polarity flip)
  await narrator.speakDuring(page, NARRATION.reactive, async () => {
    await page.evaluate(() => {
      const g = (window as unknown as {
        __chromatic: {
          game: {
            loadLevel: (n: number, phase: string) => void;
            bricks: Array<{ alive: boolean; type: string; x: number; y: number; w: number; h: number }>;
            balls: Array<{ x: number; y: number; vx: number; vy: number; radius: number; stuck: boolean }>;
            update: (dt: number) => void;
          };
        };
      }).__chromatic.game;
      g.loadLevel(9, 'playing');
      const prism = g.bricks.find((b) => b.alive && b.type === 'prism');
      const ball = g.balls[0];
      ball.stuck = false;
      if (prism) {
        ball.x = prism.x + prism.w * 0.5;
        ball.y = prism.y + prism.h + ball.radius + 6;
        ball.vx = -50;
        ball.vy = -520;
      }
      for (let i = 0; i < 40; i++) g.update(1 / 120);
    });
    await expect(page.locator('#hud-level')).toContainText('Invasion Cascade');
    if (paced) await page.waitForTimeout(2400);
  });
  await demo.capture(page, 'level-9-invasion-cascade', 'Level 9: Invasion Cascade with reactive gravity polarity and armored swarm.');

  await narrator.say(page, NARRATION.closing);
  await setAutoPaddle(page, false);
  await showOutroSplash(page, narrator);
});
