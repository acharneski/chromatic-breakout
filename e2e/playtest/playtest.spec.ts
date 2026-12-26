import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the Chromatic Breakout difficulty calibration report. A fair Playwright bot plays using real pointer input, human reaction latency, and motor jitter.",
  grade3:
    "At Grade 3, the wider paddle, slower ball, and extra lives give an average player comfortable margin to rally and clear bricks.",
  normal:
    "At Grade 10 Normal, ball speed and paddle width tighten to the standard arcade baseline, demanding steady tracking.",
  insane:
    "At Insane difficulty, high velocity, a narrow paddle, and a single life punish any tracking slip.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface BreakoutVisibleState {
  worldWidth: number;
  canvasRect: { x: number; y: number; width: number; height: number };
  paddle: { x: number; y: number; w: number };
  balls: Array<{ x: number; y: number; vx: number; vy: number; stuck: boolean }>;
  powerups: Array<{ x: number; y: number; type: string }>;
  bricksRemaining: number;
}

/**
 * Fair human-like Breakout player:
 * - Reads ONLY visible paddle/ball/powerup positions via window.__cognotikPlaytest.
 * - Buffers state by SKILL_PROFILES[skill].reactionMs so it reacts with human latency.
 * - Adds deterministic Gaussian-like motor jitter scaled by paddle width.
 * - Moves the paddle strictly via real Playwright page.mouse.move() & Space key.
 */
async function runBreakoutTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { autostart: 1 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean((window as any).__cognotikPlaytest));

  // If title overlay is visible, click primary start button cleanly
  const startVisible = await page.locator("#btn-primary").isVisible().catch(() => false);
  if (startVisible) {
    await page.locator("#btn-primary").click().catch(() => {});
  }
  await page.waitForTimeout(180);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  const history: Array<{ at: number; state: BreakoutVisibleState }> = [];
  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let lastLaunchAt = 0;

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as BreakoutVisibleState,
      };
    });
    if (!snap) break;

    if (snap.phase === "won") {
      outcome = "won";
      break;
    }
    if (snap.phase === "lost") {
      outcome = "lost";
      break;
    }

    const now = Date.now();
    history.push({ at: now, state: snap.visible });
    while (history.length > 24 && now - history[0].at > profile.reactionMs + 400) {
      history.shift();
    }

    // Launch stuck ball via real Space key press
    const hasStuckBall = snap.visible.balls.some((b) => b.stuck);
    if (hasStuckBall && now - lastLaunchAt > 600) {
      await page.keyboard.press("Space");
      lastLaunchAt = now;
    }

    // Pick reaction-delayed observation
    let perceived = history[0].state;
    for (let i = history.length - 1; i >= 0; i -= 1) {
      if (now - history[i].at >= profile.reactionMs) {
        perceived = history[i].state;
        break;
      }
    }

    const activeBalls = perceived.balls.filter((b) => !b.stuck);
    let targetWorldX = perceived.paddle.x + perceived.paddle.w * 0.5;
    if (activeBalls.length > 0) {
      const descending = activeBalls.filter((b) => b.vy > 0);
      const pool = descending.length > 0 ? descending : activeBalls;
      pool.sort((a, b) => b.y - a.y);
      const lead = pool[0];
      // Simple linear lead prediction with human jitter
      const dtLookahead = Math.min(0.18, Math.max(0, (perceived.paddle.y - lead.y) / Math.max(120, Math.abs(lead.vy) || 300)));
      const predictedX = lead.x + lead.vx * dtLookahead * 0.45;
      const noise = (rng() - 0.5) * 2 * perceived.paddle.w * profile.jitter * 1.4;
      targetWorldX = Math.max(20, Math.min(perceived.worldWidth - 20, predictedX + noise));
    }

    const rect = perceived.canvasRect;
    if (rect.width > 0) {
      const screenX = rect.x + (targetWorldX / perceived.worldWidth) * rect.width;
      const screenY = rect.y + rect.height * 0.88;
      await page.mouse.move(screenX, screenY, { steps: 2 });
    }

    if (!capturedMid && options?.captureMid && watchdog.elapsedMs() >= Math.min(3500, maxMs * 0.45)) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.metrics.lives}:${snap.visible.bricksRemaining}:${Math.round(snap.visible.balls[0]?.y ?? 0)}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }

    await page.waitForTimeout(45);
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "chromatic-breakout",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "L1",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Chromatic Breakout — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : (await import("@cognotik/e2e-demo-kit")).startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Chromatic Breakout — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Chromatic Breakout — Difficulty Playtest & Calibration Report",
      projectName: "Chromatic Breakout",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];
    let passed = false;

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Chromatic Breakout",
        subtitle: "Fair Simulated Player · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runBreakoutTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot rally at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runBreakoutTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "chromatic-breakout",
        gameTitle: "Chromatic Breakout",
        archetype: "Real-Time Arcade / Physics",
        scoringMode: "endless-score",
        notes: [
          `Fair pointer-driven bot (average profile: ${SKILL_PROFILES.average.reactionMs}ms reaction latency, ${Math.round(SKILL_PROFILES.average.jitter * 100)}% paddle jitter).`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
      passed = true;
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
