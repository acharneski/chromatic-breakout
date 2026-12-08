import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { DemoReport } from '../demoReport';
import { DemoNarrator } from '../narrator';
import { createSplashHelpers } from './splash';
import { demoClick, demoSelect, demoType, installDemoCursor } from './uiMotion';

export { demoClick, demoSelect, demoType, installDemoCursor };

const PROJECT_NAME = 'Chromatic Breakout';
const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
export const DEMO_ROOT = path.join(REPO_ROOT, 'demo');
export const SERIES_DIR = path.join(DEMO_ROOT, 'series');
const TOKENS_CSS_PATH = path.join(REPO_ROOT, 'tokens.css');

const splash = createSplashHelpers({
  brandLabel: PROJECT_NAME,
  repoUrl: 'https://games.cognotik.com/games/chromatic-breakout/',
  installCmd: 'python3 -m http.server 8766',
  tokensCssPath: TOKENS_CSS_PATH,
});

export const { showIntroSplash, showOutroSplash } = splash;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.tartlet': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
};

interface StaticServer {
  url: string;
  stop: () => Promise<void>;
}

async function startStaticServer(rootDir: string): Promise<StaticServer> {
  const resolvedRoot = path.resolve(rootDir);

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    let relPath = decodeURIComponent(reqUrl.pathname);
    if (relPath.endsWith('/')) {
      relPath += 'index.html';
    }
    const candidate = path.resolve(resolvedRoot, '.' + relPath);
    if (!candidate.startsWith(resolvedRoot)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    let filePath = candidate;
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }

    if (!existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const body = readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind static server to ephemeral port');
  }

  return {
    url: `http://127.0.0.1:${addr.port}/`,
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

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
      if (g && g.phase === 'playing') {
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

export interface EpisodeContext {
  slug: string;
  title: string;
  appUrl: string;
  demo: DemoReport;
  narrator: DemoNarrator;
  stopAll: (passed: boolean, rawVideoPath?: string) => Promise<void>;
}

export async function setupEpisode(options: {
  slug: string;
  title: string;
  narrationLines: readonly string[];
}): Promise<EpisodeContext> {
  const episodeDir = path.join(SERIES_DIR, options.slug);
  const demo = new DemoReport({
    demoDir: episodeDir,
    demoRoot: DEMO_ROOT,
    title: options.title,
    projectName: PROJECT_NAME,
    tokensCssPath: TOKENS_CSS_PATH,
  });
  const narrator = new DemoNarrator();

  demo.init();
  // Prerender all TTS clips BEFORE Playwright starts recording video
  await narrator.prerender(options.narrationLines);

  if (process.env.DEMO_THEME?.trim()) {
    demo.setTheme(process.env.DEMO_THEME.trim());
  }

  const server = await startStaticServer(REPO_ROOT);

  return {
    slug: options.slug,
    title: options.title,
    appUrl: server.url,
    demo,
    narrator,
    stopAll: async (passed: boolean, rawVideoPath?: string) => {
      try {
        if (passed && narrator.enabled && rawVideoPath) {
          const composed = narrator.composeVideo(rawVideoPath, demo.demoDir, 'video');
          demo.setVideo({
            videoRelPath: path.basename(composed.videoPath),
            srtRelPath: path.basename(composed.srtPath),
            vttRelPath: path.basename(composed.vttPath),
            ttsProvider: composed.provider,
            durationSec: composed.durationSec,
            cueCount: composed.cueCount,
          });
        }
      } finally {
        narrator.cleanup();
        demo.write();
        await server.stop();
      }
    },
  };
}
