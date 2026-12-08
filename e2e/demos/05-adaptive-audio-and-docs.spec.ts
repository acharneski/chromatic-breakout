import { test, expect } from '@playwright/test';
import {
  demoClick,
  demoSelect,
  installDemoCursor,
  setAutoPaddle,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  type EpisodeContext,
} from '../fixtures/demoHarness';

const NARRATION = {
  intro:
    'Chromatic Breakout pairs its live color graph with a zero-asset adaptive soundtrack and procedural sound effects powered by Tartlet.',
  openSynth:
    'Click Synth in the top bar to open the live Tartlet drawer. Parameters like cutoff, energy, space, and tension morph continuously as your combo and danger level evolve.',
  muteToggle:
    'Use the Sound toggle or press M at any time to mute or unmute both the adaptive soundtrack and the procedural Web Audio effects.',
  openDocs:
    'Click Docs to open the interactive architecture guide, which documents every ThemeCAD color constraint and Tartlet parameter formula.',
  docsTheme:
    'Even the documentation page shares the exact same ThemeCAD tokens, letting you preview all nine palettes right inside the guide.',
  closing:
    'Everything runs client-side with zero build step and zero audio assets. Ready to play Chromatic Breakout?',
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: '05-adaptive-audio-and-docs',
    title: 'Episode 5 — Adaptive Tartlet Synth & Architecture Docs',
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

test('Episode 5: Live Tartlet Synth drawer, Sound mute toggle, and interactive Docs guide', async ({ page }) => {
  if (!ep) throw new Error('Episode context not initialized');
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: 'Episode 5',
    title: 'Adaptive Tartlet Synth & Docs',
    subtitle: 'Inspect the live Tartlet soundtrack drawer, audio controls, and ThemeCAD tech guide.',
    commands: ['Synth Drawer', 'Adaptive Params', 'Mute Toggle', 'Architecture Docs'],
  });

  await page.goto(appUrl);
  await demoClick(page, page.locator('#btn-primary'), paced, 300);
  await page.keyboard.press('Space');
  await expect(page.locator('#game-overlay')).toBeHidden();
  await setAutoPaddle(page, true);

  await narrator.say(page, NARRATION.intro);

  // Open live Tartlet Synth drawer
  await narrator.speakDuring(page, NARRATION.openSynth, async () => {
    await demoClick(page, page.locator('#btn-audio-drawer'), paced, 450);
    await expect(page.locator('#audio-drawer')).toBeVisible();
    await page.waitForFunction(() => {
      const p = document.getElementById('soundtrack-player') as (HTMLElement & { source?: string }) | null;
      return Boolean(p && p.source && p.source.includes('setcpm'));
    });
    if (paced) await page.waitForTimeout(1800);
  });
  await demo.capture(page, 'tartlet-synth-drawer', 'Live Tartlet Adaptive Soundtrack drawer beneath the active arena.');

  // Toggle Sound mute on and back on
  await narrator.speakDuring(page, NARRATION.muteToggle, async () => {
    await demoClick(page, page.locator('#btn-mute'), paced, 400);
    await expect(page.locator('#btn-mute')).toHaveText('Sound: Off');
    if (paced) await page.waitForTimeout(600);
    await demoClick(page, page.locator('#btn-mute'), paced, 400);
    await expect(page.locator('#btn-mute')).toHaveText('Sound: On');
  });

  // Navigate to interactive Architecture Docs
  await setAutoPaddle(page, false);
  await narrator.speakDuring(page, NARRATION.openDocs, async () => {
    await demoClick(page, page.locator('#link-docs'), paced, 450);
    await expect(page.locator('h1')).toContainText('ThemeCAD & Tartlet');
  });
  await demo.capture(page, 'architecture-docs', 'Interactive ThemeCAD & Tartlet architecture documentation page.');

  // Preview theme switching inside the Docs page
  await narrator.speakDuring(page, NARRATION.docsTheme, async () => {
    await demoSelect(page, page.locator('#doc-theme-select'), 'blueprint', paced, 600);
    if (paced) await page.waitForTimeout(800);
    await demoSelect(page, page.locator('#doc-theme-select'), 'solstice', paced, 600);
    if (paced) await page.waitForTimeout(600);
  });
  await demo.capture(page, 'docs-solstice-theme', 'Architecture guide previewed in the Solstice ThemeCAD palette.');

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
