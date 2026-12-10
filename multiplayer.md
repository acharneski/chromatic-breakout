# Chromatic Breakout — Multiplayer Design

> **Pattern:** Parallel Attack ("VS") + Seeded Race  
> **Players:** 2–4 (hard cap 16 via server; optimal 2–4 for rival HUD legibility)  
> **Server Primitives Used:** Monotonic `seq`, `?since=seq` ring-buffer replay, atomic `claimKey` (KO & first-clear bonuses); `turnMode: false`  
> **Hosting / Origin:** Static on `games.cognotik.com/games/chromatic-breakout/` (same-origin `/api/mp/*` & `/ws/mp/*` via CloudFront — zero CSP changes)

---

## 1. Concept & Player Experience

Friends open a shared invite link (`?room=<serverTag>-<roomCode>`), ready up in `<cognotik-game-bar>`, and launch simultaneously on identical brick formations and seeded powerup schedules. Every player runs their own silky 120 Hz fixed-timestep breakout arena locally with zero input lag, while a compact rival strip above the canvas shows each opponent's score, lives, stage, and danger meter in real time.

In **Chromatic VS**, big plays ripple across rivals' boards: hitting a **5× combo surge** or clearing a stage sends a `push_row` shockwave that shoves an opponent's brick wall closer to `DANGER_LINE_Y`, while shattering **Prism** or **Nova** bricks in Signature mode sends a `gravity_pulse` that briefly warps or flips their gravity field—accompanied by local Tartlet SFX and ThemeCAD danger flashes.

**Explicitly NOT synced:**

- Ball positions/velocities, paddle `x`/`vx`, particle bursts (`EffectsManager`), or 120 Hz physics steps.
- Live OKLab color-graph interpolation (`ChromaticGraph` stays local to each player's rally and theme lock).
- Audio synthesis or Tartlet player state.

---

## 2. Codebase Readiness Audit

| Area                          | Current State in `games/chromatic-breakout/`                                                                                                                                                                                                                                                                                           | Gap / Action Needed                                                                                                                                                                                                                                                |
| :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Loop & State**         | `src/main.js` wires `GameLoop` (`1/120s` fixed timestep in `src/engine/loop.js`), `GameState` (`src/game/state.js`), `GameRenderer` (`src/render/renderer.js`), `ChromaticGraph` (`src/color/chromaticGraph.js`), and `AudioManager`. Exposes `window.__chromatic`.                                                                    | Add event hooks/callbacks on `GameState` for combo surges, Prism/Nova triggers, stage clears, and KO; add incoming attack handlers.                                                                                                                                |
| **Game Modes & URL Settings** | `src/urlSettings.js` persists `?classic=1` (also accepts `?mode=classic`), `?level=1..99`, and `?lockTheme=1`. Supports **Signature** (10-stage campaign + Endless Chromatic Loop in `src/game/levels.js`) and **Classic** (`getClassicLevelConfig`, static rows, no powerups/gravity).                                                | **Important gotcha:** `src/main.js` (line 89–90) sets `shouldAutostart = ... \|\| rawSearchParams.has('room')`, which immediately launches a local solo run! Must suppress solo autostart when `?room=` is present and wait for `applyRoomConfig` + `match:start`. |
| **RNG & Seeding**             | **Unseeded `Math.random()`** in 4 gameplay-relevant spots: ball launch spread (`src/game/state.js:158`), powerup drop roll (`src/game/state.js:520`), weighted powerup selection (`src/game/powerups.js:19`), and cosmetic capsule pulse/particles/color-graph (`powerups.js:44`, `render/effects.js`, `color/chromaticGraph.js:274`). | Introduce a tiny deterministic PRNG (`src/rng.js`, Mulberry32) seeded by room `seed` + `levelNumber` for launch spread and powerup drops/types. Cosmetic RNG can remain unseeded.                                                                                  |
| **Attack Primitives**         | `FormationController` (`src/game/formation.js`) already tracks `offsetY`, `dangerLevel`, and `pushBack()`; `GravityField` (`src/engine/gravity.js`) already supports `flipPolarity()`, `wells`, and `dampenerTimer`.                                                                                                                   | Add `applyAttackPush(bricks, stepPx)` on `FormationController` (and optional top-row injection on static grids) and `applyTempPulse({ kind, durationSec, strength })` on `GravityField`.                                                                           |
| **Local 2P / AI Hooks**       | None — strictly single-player today.                                                                                                                                                                                                                                                                                                   | All multiplayer state lives cleanly in a new `src/multiplayer.js` adapter.                                                                                                                                                                                         |
| **CSP & Origin**              | `index.html` line 8 enforces `connect-src 'self'` (strict). `<cognotik-game-bar>` is already integrated (`/js/game-bar.js`) with `--cognotik-safe-left` top-left padding in `style.css:54`.                                                                                                                                            | **Zero CSP edits required** because `/api/mp/*` and `/ws/mp/*` are same-origin on `games.cognotik.com`.                                                                                                                                                            |

---

## 3. Multiplayer Modes & Rules

### Mode 1: `vs` — Chromatic VS (Default, 2–4 Players)

- **Start:** Host clicks **Start Match** in `<cognotik-game-bar>` → broadcasts `match:start` with a 3-second synchronized countdown (`countdownMs: 3000`). All players start at the room's `level` and `classic` setting with 3 lives (`lives = 3`).
- **Attacks (Signature Mode):**
  - **5× Combo Surge** (`combo > 0 && combo % 5 === 0` in `GameState._damageBrick`): emits `attack:push_row` (`stepPx: 22`, or `32` at 10×+) to the leading alive opponent (or all alive opponents at `stepPx: 14` in 3–4P).
  - **Stage Clear** (`GameState._handleLevelClear`): emits `attack:push_row` (`stepPx: 36`) to all alive opponents.
  - **Prism Break / Nova Chain** (rate-limited to 1 per 4s per sender): emits `attack:gravity_pulse` (`kind: 'flip'` if target has active gravity, else `kind: 'well'` temporary 4s central attractor). Counterable by catching a `ZERO_G` powerup (`gravity.dampenerTimer > 0` blocks pulses).
- **Attacks (Classic Mode):** `attack:gravity_pulse` is disabled; 5× combo surges and stage clears send `attack:push_row` only.
- **Win Condition:** Last player with `lives > 0` wins. If the last two players are eliminated within the same tick, higher `score` breaks the tie. Host emits `match:finish`.

### Mode 2: `race` — Seeded Campaign Race (2–4 Players)

- **Start:** Same synchronized countdown, shared `seed`, `level`, `classic`, and `targetStages` (default `3` stages, or `10` for full campaign).
- **Rules:** Zero attacks. First player to clear `targetStages` consecutive levels wins; if all players lose all lives before finishing, highest `(stagesCleared, score)` wins.
- **First-Clear Bonus:** First player to clear each stage claims `claimKey: "first_clear:L<n>"` for a `+500` bonus and a live callout in the rival strip.

---

## 4. Room Settings, Determinism & URL Format

### `getSettings()` Schema

```js
{
  classic: false,      // boolean — Signature (false) vs Classic (true)
  level: 1,            // integer 1..99 — starting arena from levels.js
  targetStages: 3,     // integer 1..10 — used in 'race' mode
}
```

Note: `lockTheme` and audio mute are **personal preferences** (kept in local URL/`cognotik:theme`/`cognotik:audio`) and are intentionally excluded from room `settings` so players keep their own visual accessibility settings.

### Seeded Determinism

- Room creation supplies a 64-bit integer `seed` (truncated to uint32 for Mulberry32).
- On `loadLevel(levelNumber)`, `GameState` instantiates `this.rng = createRng((roomSeed ^ (levelNumber * 0x9e3779b1)) >>> 0)`.
- `launchBalls()` uses `(this.rng() - 0.5) * 0.45` for launch spread, and `_damageBrick()` + `rollPowerupType(hasGravity, this.rng)` consume `this.rng()` in brick-break order—guaranteeing every player sees the same powerup generosity and distribution per stage.
- Level layouts (`LEVELS` / `CLASSIC_LAYOUTS`) are already 100% deterministic.

### Example Share URL

```text
https://games.cognotik.com/games/chromatic-breakout/?level=4&room=k4x9m2-7p2q8r
https://games.cognotik.com/games/chromatic-breakout/?classic=1&level=1&room=k4x9m2-7p2q8r
```

---

## 5. Event Bus Protocol

All frames use the standard flat envelope (`{ seq, ts, senderId, type, targetId, claimKey, payload }`) well under the 4 KB frame cap and 10 events/sec sustained limit.

| `type`                 | Direction           | `claimKey` / `turnMode`                    | Payload JSON                                                                   | Rate / Frequency                                     |
| :--------------------- | :------------------ | :----------------------------------------- | :----------------------------------------------------------------------------- | :--------------------------------------------------- |
| `match:start`          | Host → All          | `claimKey: "start:<round>"`                | `{ round, mode, startLevel, classic, targetStages, countdownMs: 3000 }`        | Once per match                                       |
| `state:summary`        | Player → All        | `null`                                     | `{ score, lives, level, bricksLeft, bricksTotal, combo, danger, alive }`       | **1 Hz** (throttled) + on life/level change (~120 B) |
| `attack:push_row`      | Player → Target/All | `null`                                     | `{ stepPx, sourceCombo, kind: "surge" \| "clear" }`                            | ≤ 0.5/sec (5× combo / stage clear)                   |
| `attack:gravity_pulse` | Player → Target/All | `null`                                     | `{ kind: "flip" \| "well", durationSec: 4, strength: 1.0 }`                    | ≤ 0.25/sec (4s sender cooldown)                      |
| `stage:clear`          | Player → All        | `claimKey: "first_clear:L<n>"` (race only) | `{ level, stagesCleared, score, elapsedMs }`                                   | Once per stage clear                                 |
| `player:eliminated`    | Player → All        | `claimKey: "ko:<uid>:<round>"`             | `{ finalScore, level, stagesCleared, elapsedMs, reason }`                      | Once per player per round                            |
| `match:finish`         | Host → All          | `claimKey: "finish:<round>"`               | `{ round, winnerId, standings: [{ uid, name, score, stagesCleared, alive }] }` | Once per match                                       |

### Reconnect & Replay (`?since=seq`)

- The client tracks `lastSeq` and reconnects via `/ws/mp/rooms/:roomId?since=<lastSeq>`.
- Replayed `state:summary` events update the rival HUD to the latest snapshot per `senderId`.
- Replayed `attack:*` events older than `3000ms` (`Date.now() - ev.ts > 3000`) are **ignored** on reconnect so a brief Wi-Fi blip never dumps a backlog of stacked attacks onto the reconnecting player.
- Replayed `player:eliminated` and `match:finish` events are applied idempotently to restore exact match standings.

---

## 6. Client Integration Plan

### Files to Add / Modify

1. **Add `src/rng.js`** (~20 lines): Mulberry32 PRNG (`createRng(seed)`), falling back to `Math.random` when `seed == null`.
2. **Add `src/multiplayer.js`** (~140 lines): Registers with `window.CognotikMultiplayer`, manages 1 Hz `state:summary` emitter, attack cooldowns, target selection, incoming attack queue, and rival HUD DOM updates.
3. **Modify `src/game/powerups.js`**: Accept optional `rng = Math.random` parameter in `rollPowerupType(hasGravity, rng)`.
4. **Modify `src/game/formation.js`**: Add `applyAttackPush(bricks, stepPx)` that increments `offsetY`, triggers `lastStepFlash = 1.0`, recomputes `dangerLevel`, and returns `{ breached }`.
5. **Modify `src/engine/gravity.js`**: Add `applyTempPulse({ kind, durationSec, strength })` with a `pulseTimer` that flips polarity or injects a temporary central well (no-op if `dampenerTimer > 0`).
6. **Modify `src/game/state.js`**: Accept `seed` and optional `onGameEvent` callback in `GameState` (`comboSurge`, `prismBreak`, `novaBreak`, `stageClear`, `lifeLost`, `gameOver`); add `applyIncomingAttack(ev)` and `setSeed(seed)`.
7. **Modify `src/main.js`**: Remove `|| rawSearchParams.has('room')` from `shouldAutostart`; wire `initMultiplayer({ game, urlSettings, syncOverlay, setClassicMode })`; disable manual pause (`togglePause`) during active multiplayer matches (tab blur still releases keys without freezing opponents).
8. **Modify `index.html` & `style.css`**: Add a compact `#mp-rival-strip` inside `.arena-shell` directly beneath `.rule-strip` (hidden in solo play).

### Registration Sketch (`src/multiplayer.js`)

```js
export function initMultiplayer({ game, setClassicMode, onMatchOverlay }) {
  if (!window.CognotikMultiplayer) return null;

  const mp = window.CognotikMultiplayer;
  let round = 0;

  mp.registerGame({
    gameId: 'chromatic-breakout',
    modes: [
      { id: 'vs', label: 'Chromatic VS', minPlayers: 2, maxPlayers: 4 },
      { id: 'race', label: 'Campaign Race', minPlayers: 2, maxPlayers: 4 },
    ],
    getSettings: () => ({
      classic: game.classicMode,
      level: game.levelNumber,
      targetStages: 3,
    }),
    applyRoomConfig: ({ settings, seed, mode }) => {
      setClassicMode(Boolean(settings.classic), { syncUrl: false });
      game.setSeed(seed);
      game.loadLevel(settings.level || 1, 'title');
      onMatchOverlay({ waitingForHost: true, mode });
    },
    onEvent: (ev) => {
      if (ev.type === 'match:start') {
        round = ev.payload.round;
        game.startNewGame(ev.payload.startLevel);
      } else if (ev.type === 'state:summary') {
        updateRivalCard(ev.senderId, ev.payload);
      } else if (ev.type === 'attack:push_row' || ev.type === 'attack:gravity_pulse') {
        if (ev.senderId !== mp.selfId && Date.now() - ev.ts <= 3000) {
          game.applyIncomingAttack(ev);
        }
      } else if (ev.type === 'player:eliminated') {
        markRivalEliminated(ev.senderId, ev.payload);
      } else if (ev.type === 'match:finish') {
        onMatchOverlay({ finished: true, standings: ev.payload.standings });
      }
    },
    onPresence: (players) => renderRivalStrip(players),
  });
}
```

### HUD & Theme Compliance

- `#mp-rival-strip` sits inside `.arena-shell` below `.rule-strip` (never in `.topbar` top-left, preserving `var(--cognotik-safe-left, 0px)` for `<cognotik-game-bar>`).
- Each rival pill uses existing ThemeCAD tokens (`--color-surface-1`, `--color-border`, `--color-text`, `--color-danger` for high `dangerLevel`, `--color-gravity` for incoming gravity pulse flash, `--color-accent` for active combo).
- Incoming attacks trigger a brief `game.effects.spawnPopup(WORLD_WIDTH * 0.5, 220, 'INCOMING WAVE!', 'danger')` so players feel the hit without taking their eyes off the paddle.

---

## 7. Edge Cases & Verification

- **Single-Player Offline Isolation:** When `?room=` is absent and the user hasn't opened Multiplayer, `js/multiplayer.js` is never loaded, `game.seed` stays `null` (or optional local seed), `#mp-rival-strip` stays `hidden`, and solo pause / `localStorage` high scores work 100% offline.
- **Disconnects & Stale Attacks:** If a player drops mid-match, their rival card dims with a "Disconnected" badge; if they don't reconnect within 20s, the host treats them as eliminated so the match never stalls. Reconnecting within 20s replays `seq` while dropping stale `attack:*` frames (>3s old).
- **Host Leaving:** `<cognotik-game-bar>` / SDK deterministically promotes the lowest-seat connected player to host (for `match:start` / `match:finish` emission) without restarting the active round.
- **Race Conditions:** Simultaneous KOs or simultaneous stage clears in Race mode are resolved deterministically by server `seq` order and atomic `claimKey` (`409 already_claimed` simply skips the first-clear bonus).
- **Anti-Spam / Payload Guardrails:** Client enforces a 1 Hz interval on `state:summary` and a 4s cooldown on `attack:gravity_pulse`, staying well under 3 events/sec peak (limit: 10/sec sustained).

### Concrete 2-Player Playwright E2E Test Plan (`tests/multiplayer.spec.js`)

1. **Setup:** Launch two isolated `BrowserContext`s (`hostPage`, `guestPage`) against a local dev server + mock/local Rust MP server (with test auth cookie injected).
2. **Room Join & Autostart Guard:** Host creates a `vs` room (`level=4`, `classic=false`) and navigates `guestPage` to the generated `?level=4&room=<id>` URL. Assert **neither** page auto-starts solo play (`game.phase === 'title'`), both show `#mp-rival-strip` with 2 players, and both share the same `seed`.
3. **Synchronized Start & Determinism:** Host triggers `match:start`. Assert both pages enter `playing` on Level 4 and produce identical first 5 powerup rolls via `window.__chromatic.game.rng`.
4. **Attack Delivery:** On `hostPage`, simulate a 5× combo surge via `window.__chromatic.game` helper; assert `guestPage` receives `attack:push_row`, `guestPage`'s `formation.offsetY` increases by `22`, and `guestPage` renders the incoming-wave popup.
5. **Elimination & Finish:** Drain `guestPage` lives to `0`; assert `player:eliminated` and `match:finish` fire, `hostPage` is declared winner, and zero console/page/CSP errors occur.
