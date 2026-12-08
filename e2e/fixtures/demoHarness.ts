import path from "node:path";
import type { Page } from "@playwright/test";
import {
  createDemoHarness,
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from "@cognotik/e2e-demo-kit";

export {
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(E2E_ROOT, "..");

export const harness = createDemoHarness({
  projectName: "Chromatic Breakout",
  brandLabel: "Chromatic Breakout",
  repoRoot: REPO_ROOT,
  repoUrl: "https://games.cognotik.com/games/chromatic-breakout/",
  installCmd: "python3 -m http.server 8766",
  tokensCssPath: path.join(REPO_ROOT, "tokens.css"),
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

/**
 * Enables a smooth in-page auto-paddle tracker so balls stay in live play
 * during narrated gameplay demonstrations without draining lives.
 */
export async function setAutoPaddle(page: Page, enabled: boolean): Promise<void> {
  await page.evaluate((shouldEnable) => {
    const win = window as unknown as {
      __chromatic?: {
        game: {
          phase: string;
          balls: Array<{ x: number; y: number; vy: number; stuck: boolean }>;
          powerups: Array<{ x: number; y: number; alive: boolean }>;
          paddle: { x: number; w: number };
          pointerX: number | null;
        };
      };
      __demoAutoPaddleRaf?: number;
      __demoAutoPaddleActive?: boolean;
    };

    win.__demoAutoPaddleActive = shouldEnable;
    if (!shouldEnable) {
      if (win.__demoAutoPaddleRaf) {
        cancelAnimationFrame(win.__demoAutoPaddleRaf);
        win.__demoAutoPaddleRaf = undefined;
      }
      return;
    }

    if (win.__demoAutoPaddleRaf) return;

    const tick = () => {
      if (!win.__demoAutoPaddleActive) {
        win.__demoAutoPaddleRaf = undefined;
        return;
      }
      const g = win.__chromatic?.game;
      if (g && g.phase === "playing") {
        // Prioritize catching a low falling powerup if no ball is urgently descending
        let targetX: number | null = null;
        const activeBalls = g.balls.filter((b) => !b.stuck);
        if (activeBalls.length > 0) {
          // Track the lowest descending ball, or lowest overall ball
          const descending = activeBalls.filter((b) => b.vy > 0);
          const pool = descending.length > 0 ? descending : activeBalls;
          pool.sort((a, b) => b.y - a.y);
          const lead = pool[0];
          // Add slight gentle offset so bounces vary angle and hit different bricks
          const wobble = Math.sin(performance.now() * 0.0023) * (g.paddle.w * 0.24);
          targetX = lead.x + wobble;
        }
        const lowPowerup = g.powerups.find((p) => p.alive && p.y > 540);
        if (lowPowerup && (!activeBalls.length || activeBalls.every((b) => b.y < 680))) {
          targetX = lowPowerup.x;
        }
        if (targetX !== null) {
          const currentCenter = g.paddle.x + g.paddle.w * 0.5;
          g.pointerX = currentCenter + (targetX - currentCenter) * 0.22;
        }
      }
      win.__demoAutoPaddleRaf = requestAnimationFrame(tick);
    };
    win.__demoAutoPaddleRaf = requestAnimationFrame(tick);
  }, enabled);
}
