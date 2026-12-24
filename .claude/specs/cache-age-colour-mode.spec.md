# [POD-CACHE-AGE] Coloured prompt-cache age on sidebar agent rows — development specification

**Source:** Pierre, direct request in a Pod session (2026-12-04), with a sidebar screenshot (worktree row `main 39m`, agent row `Forge - Saved… claude-… 42m`) · **Author:** pod · **Date:** 2026-12-04
**Status:** accepted — Pierre, 2026-12-04 (proportional bands, Q1 resolved). Panel-reviewed T2, 2× Sonnet.

## 1. Summary & intent

Pierre's request: a mode that colours the "time since the session last worked" so it shows how much of the prompt cache window is left. The user picks either the current count-up (time since last activity, toward 60 min) or a count-down (time remaining, toward 0). Colours: green with 30–60 min remaining, yellow with 10–29 min, red under 10 min. Past the 60-minute window the label reads `Expired`.

Orca already ships a prompt cache timer: the `promptCacheTimerEnabled` and `promptCacheTtlMs` settings, plus a separate `m:ss` timer chip. This spec extends that feature with a display mode. It does not build a second timer.

**Acceptance criteria.** TTL is 1 hour unless stated. Every time-based criterion allows up to 30 s of lag, because the row clock ticks every 30 s (§4 Refresh).

- [ ] AC-1: Settings → Agents → Prompt cache timer gains a "Sidebar display" select, shown only while the cache timer is on. Options: _Countdown chip_ (default, today's behaviour), _Coloured age, counting up_ and _Coloured age, counting down_. The choice persists across restarts.
- [ ] AC-2: In either coloured mode, a qualifying row (§4 Gating) gets its tone from the whole minutes remaining, `R = TTL minutes − whole minutes elapsed since done-at`. Green when R ≥ 30, yellow when 10 ≤ R < 30, red when 0 < R < 10.
- [ ] AC-3: In _counting up_ mode the label is today's age text (`formatShortTimeAgo`, e.g. `42m`). In _counting down_ mode it is `${R}m` (e.g. `18m`). In both modes, counting up and counting down add to exactly the TTL at every moment.
- [ ] AC-4: Once R ≤ 0, both coloured modes show the localised text `Expired` in red, never an age or a negative number.
- [ ] AC-5: In the coloured modes, the separate `CacheTimer` chip is not rendered on the agent row, so one row never shows two timers.
- [ ] AC-6: These rows render exactly as today:
  - rows whose state is not `done` (working, blocked, waiting, idle or unverifiable)
  - non-Claude rows and subagent rows
  - rows with no done-at time
  - every row in _Countdown chip_ mode, and every row while the cache timer is off
- [ ] AC-7: With TTL = 5 minutes the bands scale proportionally (green R ≥ ½ TTL, yellow R ≥ ⅙ TTL, red R > 0). At minute granularity that gives green for 5, 4 and 3, yellow for 2 and 1, then `Expired`. See §9-Q1.
- [ ] AC-8: Live oracle from Pierre's screenshot. A Claude row in state `done` that finished 42 min ago (anywhere from 42:00 to 42:59 elapsed), with TTL 1 h, shows `18m` in yellow in counting-down mode and `42m` in yellow in counting-up mode. Any other number or colour means the implementation is wrong.
- [ ] AC-9: When the row is highlighted or focused, the tone colour still shows (tone overrides the `text-foreground/70` highlight class) and stays legible in light and dark themes.

## 2. Classification

- Kind: enhancement (extends an existing opt-in feature).
- Layer/owner: renderer sidebar plus global settings, in this repo. No main-process or IPC change.
- Fixable in this repo? Yes.

## 3. Affected files / modules

- `src/shared/settings/global-settings-types.ts:301-304`: add `promptCacheTimerDisplay: 'chip' | 'age-up' | 'age-down'` beside `promptCacheTimerEnabled` and `promptCacheTtlMs`.
- `src/shared/settings/default-global-settings.ts:221-222`: default `promptCacheTimerDisplay: 'chip'`, so upstream behaviour does not change. No migration is needed. `normalize-loaded-global-settings.ts:93-99` (`src/main/persistence/loading-store/profile-loading/`) spreads `defaults.settings` first, so stored settings without the key get the default.
- `src/renderer/src/components/settings/agents/behavior/AgentCacheTimerSection.tsx:74-112`: add the select as a second indented `SearchableSetting`, next to "Timer duration" and inside the same `promptCacheTimerEnabled &&` block. Copy the duration `Select` at lines 95-110.
- `src/renderer/src/components/settings/agents/behavior/agent-cache-timer-search.ts`: add search keywords (display, colour, count down, expired).
- **New** `src/shared/time-format/prompt-cache-age.ts`: pure function `promptCacheAgeDisplay({ anchorAt, now, ttlMs, direction })` returning `{ minutes: number; tone: 'fresh' | 'warm' | 'cold' | 'expired' }`. Here `minutes` is elapsed minutes for `age-up` or R for `age-down`. The caller turns it into text: count-up uses `formatShortTimeAgo`, count-down uses `${R}m`, and expired uses the i18n `Expired`.
- `src/renderer/src/components/sidebar/workspace-card/activity/worktree-card-compact-agent-row.tsx`:
  - `:84-96` (`getCompactAgentTimestamp`, `getCompactAgentTime`): leave as is.
  - `:175-176`: read `promptCacheTimerEnabled`, `promptCacheTtlMs` and `promptCacheTimerDisplay` with one `useAppStore(useShallow(...))` selector. Compute the display only when the row qualifies (§4 Gating).
  - `:188-197` (`timestamp` span): for a qualifying row, replace `{shortTime}` with the computed text and use the tone class instead of both the muted class and the `highlighted` class (AC-9). Add a `title` tooltip that reuses the `CacheTimer` keys `expiresIn` and `expiredTooltip`.
  - `:289`: render `<CacheTimer>` only when the display mode is `'chip'` (AC-5).
- Fixture: extend one of the existing fixtures that already render `CompactAgentRow` (`activity/WorktreeCardSubagents.fixture.tsx`, `activity/WorkerLineage.fixture.tsx`, `ForkedChatNaming.fixture.tsx`). It needs a fixed `now` and seeded settings (`promptCacheTimerEnabled`, `promptCacheTtlMs`, `promptCacheTimerDisplay`).
- `src/renderer/src/i18n/locales/en.json`, plus whatever `config/scripts/localization/catalog-validation/verify-localization-catalogs.mjs` requires for the other nine locales and for `en-runtime-required.json`.
- `CacheTimer.tsx`: no change. Its keys are reused for the tooltip.

## 4. Change approach (design)

**Anchor (the main decision).** The tone and the number must come from the same timestamp.

- **Option A: use `cacheTimerByKey[paneKey]`, the existing chip's anchor.** Rejected:
  - Every non-null writer lives in `src/renderer/src/components/terminal-pane/`: `pty-connection/agent-identity/pane-title-observation.ts:47`, `pty-connection/agent-identity/pane-agent-title-lifecycle.ts:32`, `pty-connection/agent-identity/command-inferred-pane-agent.ts:215`, `parking/output-watchers/parked-terminal-side-effect-callbacks.ts:147` and `agent-completion/hook-lane/agent-hook-unmounted-pane-cache-timer.ts:25`. Native-chat Claude rows never get a timer; a grep for `cacheTimer|promptCache` under `components/native-chat` and `runtime/native-chat` returned nothing.
  - Every writer stamps `Date.now()`, and `seedCacheTimersForIdleTabs` (`src/renderer/src/store/terminals/terminal-ephemeral-state.ts:208-234`) seeds idle tabs with `now`. An agent idle for 42 minutes would show a full TTL after the toggle is switched or the app restarts.
- **Option B (recommended): use the row's done-at time, `lastEnteredDoneAt(agent)` (`src/renderer/src/components/dashboard/rows/agent-finished-timestamp.ts:9-36`).** This is when the last turn ended, which is the last cache write. It is also the time the row already displays (`getCompactAgentTimestamp`, `:84-91`), so in count-up mode the number does not change and only gains a colour. It covers terminal and native-chat rows alike and survives restarts.

**Gating.** A row qualifies only when all of these hold:

1. `promptCacheTimerEnabled` is on, `promptCacheTimerDisplay !== 'chip'`, and `promptCacheTtlMs > 0`.
2. `agent.rowSource !== 'subagent'` and `agent.agentType === 'claude'`. The implementer must confirm that a native-chat Claude row carries `agentType: 'claude'`. `AgentType` is an open string (`agent-status-types.ts`), and this has not been traced.
3. **`agent.state === 'done'`** (`AgentRowState`, `src/shared/agent-status/presentation/agent-row-decay-state.ts:9`), and `lastEnteredDoneAt(agent) !== null`. Do not use "not working". `blocked`, `waiting`, `idle` and `unverifiable` rows make `lastEnteredDoneAt` fall back to a stale `stateHistory` done (`:30-34`) or a failure time (`:27-29`), which would get a confident green.

A row that fails any condition renders exactly as today (AC-6).

**Bands and rounding** (inside `promptCacheAgeDisplay`; everything derives from one floored value, so text and tone always agree):

- `elapsedMin = Math.floor((now − anchorAt) / 60_000)` (the same floor `formatShortTimeAgo` uses), `ttlMin = ttlMs / 60_000`, `R = ttlMin − elapsedMin`.
- R ≤ 0 → `expired`. R < ttlMin/6 → `cold`. R < ttlMin/2 → `warm`. Otherwise `fresh`.
- At 1 h: elapsed 0–30 → R 60–30 → fresh. Elapsed 31–50 → R 29–10 → warm. Elapsed 51–59 → R 9–1 → cold. Elapsed ≥ 60 → expired.

**Tone → token** (existing utilities only; `docs/STYLEGUIDE.md` reserves colour for state):

- `fresh` → `text-status-success`
- `warm` → `text-status-warning-text`
- `cold` and `expired` → `text-destructive`

Do not copy the `text-red-400` / `text-yellow-400` from `CacheTimer.tsx:89`.

**Refresh.** The row's `now` prop comes from `useNow(30_000)` (`WorktreeCardAgents.tsx:122`), so a band change or `Expired` can lag a boundary by up to 30 s. That is acceptable, so don't add a faster ticker. If the implementer finds another caller of `CompactAgentRow` that passes a slower `now`, they must flag it.

**Rejected alternative.** Changing `formatShortTimeAgo` itself. It has about 20 callers that have nothing to do with prompt caching.

## 5. Contracts / props / interfaces touched

- `GlobalSettings.promptCacheTimerDisplay: 'chip' | 'age-up' | 'age-down'` (new, persisted, default `'chip'`, merged from the defaults on load).
- New export `promptCacheAgeDisplay(...)` in `src/shared/time-format/prompt-cache-age.ts`.
- `CompactAgentRow` props: no change.
- No IPC, CLI or mobile contract changes.

## 6. Test plan

AGENTS.md overrides the skill's default here: no UI-behaviour tests. Rendering is proven by running it.

| AC                           | Verification                                                                                                                                                                                                                                                                                                                                                                                                        | Pass/fail oracle                                                                                                                                                                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AC-2, AC-3, AC-4, AC-7       | One unit test, `src/shared/time-format/prompt-cache-age.test.ts`, with a comment naming `AC-2 AC-3 AC-4 AC-7`. It drives the real function and asserts `minutes` and `tone` only, never localised text. About six cases at TTL 3 600 000: elapsed 30:59 → R 30 fresh; 31:00 → R 29 warm; 50:59 → R 10 warm; 51:00 → R 9 cold; 59:59 → R 1 cold; 60:00 → expired. Plus one at TTL 300 000: elapsed 2:00 → R 3 fresh. | All cases match. Reverting the band or floor logic fails the test. Run: `pnpm test src/shared/time-format/prompt-cache-age.test.ts --maxWorkers=2`                                                                                                                             |
| AC-1                         | Launch the app with `ORCA_BACKGROUND_LAUNCH=1`, open Settings → Agents, take a CDP screenshot, pick _Coloured age, counting down_, restart, and check again.                                                                                                                                                                                                                                                        | Select visible only while the cache timer is on; the value survives the restart.                                                                                                                                                                                               |
| AC-3, AC-4, AC-6, AC-8, AC-9 | `pnpm fixtures:shot <id>` on the extended `CompactAgentRow` fixture (§3) with a fixed `now` and TTL 1 h. Cases: `done` 5 / 25 / 42:30 / 55 / 70 min ago in both modes; one highlighted `done` row; a `waiting` row with a `done` in `stateHistory`; a working Claude row; a Codex row; a subagent row; chip mode. Shoot light and dark themes.                                                                      | Counting down: `55m` green, `35m` green, `18m` yellow, `5m` red, `Expired` red. Counting up: `5m` green, `25m` green, `42m` yellow, `55m` red, `Expired` red. The highlighted row keeps its tone. The waiting, working, Codex, subagent and chip rows are identical to `main`. |
| AC-2, AC-5, AC-8             | Live app with TTL 1 h and a real Claude row (terminal and native chat) about 42 min after it finished. CDP screenshot of the sidebar.                                                                                                                                                                                                                                                                               | `18m` (or `42m` counting up) in yellow, with no timer chip.                                                                                                                                                                                                                    |
| all                          | `pnpm check:changed`, run once at the end                                                                                                                                                                                                                                                                                                                                                                           | Passes.                                                                                                                                                                                                                                                                        |

## 7. i18n impact

New keys in `en.json`. The nested structure follows the existing `auto.components.settings.AgentCacheTimerSection.*` and `sidebar.*` namespaces:

- Settings: "Sidebar display", its description, and the three option labels.
- Row: `Expired`.
- Tooltip: reuse `auto.components.sidebar.CacheTimer.expiresIn` and `auto.components.sidebar.CacheTimer.expiredTooltip`.

Run `node config/scripts/localization/catalog-validation/verify-localization-catalogs.mjs` and follow what it requires for the other nine locales and for `en-runtime-required.json`. Count-down `${R}m` reuses the existing untranslated `m` suffix convention of `formatShortTimeAgo`.

## 8. Implementation model (complexity → tier)

- Estimated complexity: low–medium (about 6 files, one pure function, one settings field, no IPC).
- Proposed model/executor: **Sonnet**. The change is well specified and multi-file with existing patterns to copy (`AgentCacheTimerSection`, the compact row). The `state === 'done'` gate and the single-floor rounding are now explicit.

## 9. Open questions / spec-blocking unknowns

- **Q1: TTL scaling. RESOLVED (Pierre, 2026-12-04): proportional bands, as in AC-7.** At a 5 min TTL red never appears (R = 1 is yellow); accepted.
- **Q2: worktree title time (owner: Pierre; default: out of scope).** The `main 39m` title time (`WorktreeCardTitleTime`, `slots/WorktreeCardSlot.tsx:144-159`) counts workspace activity (`selectWorkspaceLastActivityAt`, `surface/worktree-card-title-status.tsx:108-111`), not a Claude cache. That is why it reads 39m while the agent reads 42m. Colouring it needs a "most urgent `done` Claude row" rollup, and `Expired` does not fit its 2.5em slot. It is the most visible time on the card, so Pierre may want it as a follow-up spec.
- **Q3: native-chat `agentType` (owner: implementer, cheap).** Confirm that native-chat Claude rows carry `agentType === 'claude'` (Gating 2). If they don't, use the shared Claude-detection helper for rows.

## 10. Out of scope / non-goals

- The worktree title-row time and the aggregate card `CacheTimer` (`template/card-identity-parts.tsx:200-201`) stay unchanged (Q2).
- No change to `formatShortTimeAgo` or its non-sidebar callers.
- No change to how `cacheTimerByKey` is seeded or written, and no native-chat cache timers for the chip.
- Mobile: `mobile/` has no references to `promptCache`, `cacheTimer` or `formatShortTimeAgo`. Remote hosts are covered, since this is renderer-only and settings are global.
- Non-Claude agents (other providers' cache TTLs) and subagent rows.
