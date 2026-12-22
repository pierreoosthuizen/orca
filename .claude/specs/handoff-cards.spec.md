# [POD-HANDOFF-CARDS] Handoff cards inline in Orca chat, with a "Waiting on you" band — development specification

**Source:** Pierre, direct request in a Pod session (2026-12-07): "build something like the Claude Desktop `handoff` mod for Orca". Scope chosen by Pierre: _inline cards plus the waiting band_. Decisions after panel review (same day): _Claude writes the id_; _✕ sends "closed" at once_. Forge brief HND-1207 (mod disabled 2026-12-02 because cards did not render in Orca). · **Author:** pod · **Date:** 2026-12-07
**Status:** accepted — Pierre, 2026-12-07. Panel-reviewed T3 (Opus feasibility/parity, Sonnet completeness, Sonnet testability), revised.

## 1. Summary & intent

The Handoffs mod (Ghost Hat Studio, MIT, v1.2.1, `~/.claude/plugins/cache/ghosthat-studio/handoffs/1.2.1/hooks/register.tsx`) teaches Claude to end a reply that waits on the person with a fenced ` ```handoff ` block. It then draws each block as a card (steps to tick, decision buttons, Open, Copy, Send) in Claude Code's own UI. Orca chats run `claude` through the Agent SDK and draw their own React transcript, so the mod's UI never shows there.

The work is split:

- **Forge's fork** `handoffs-local` (`~/.claude/local-plugins/handoffs-local`, built 2026-12-07, not enabled) keeps the Claude side: the format in the system prompt, the open-card list with each message (`prompt.submit`), and re-injection after compaction (`session.compact`). It already skips its three `ui.render` hooks when `CLAUDE_CODE_ENTRYPOINT=orca`. It still needs the additions in §5 (Contracts A-orca, B, C).
- **This spec (the Orca fork)** draws ` ```handoff ` blocks in Orca chat as inline cards, adds a "Waiting on you" band above the composer, and sends the person's ticks, picks and closes back as ordinary chat messages in the mod's own report format.

**Card identity is the id Claude writes.** In Orca chats the fork tells Claude to give every block an `id:` slug (for example `id: pick-hero`) and to reuse it to update the card. Both sides key cards by that id, so they agree regardless of rewinds, forks, restarts, paged history or the mod's counter. Orca's own `h<n>` numbering by replay is only a best-effort fallback for a block Claude wrote without an id.

**Live evidence (2026-12-07 11:31, upstream mod 1.2.1 enabled about 3 min):** a fresh structured Orca chat (session `9ced1fef…`), told nothing about the grammar, ended its reply with a valid `handoff` block (`title`, `need`, `why`, `decide: HandoffCard | ChecklistCard`). On the next message Claude quoted the hook-injected list `h1: Name the checklist card component … Decision: not made yet`. So the Claude side works in Orca today. Today the raw fence renders as a plain code block.

**Acceptance criteria:**

- [ ] AC-1: Parser parity. The ported parser gives the same parsed fields as the mod's `parseBlock` (`register.tsx:145`, reached via `parseAnswer` at `:184`) for every key and alias it accepts: `id`, `title`, `need`/`needed`, `why`, `step`, `- [ ]`/`- [x]` bullets, `decide`/`decision`/`options` (`|`-split), `review` (backticks stripped; a URL becomes a link), `link`/`url` (`label | url`, http(s) only), `run`/`command`/`cmd` (backticks, `$ ` and `! ` stripped), `close`/`done`. URLs inside need, why and step text also become links.
- [ ] AC-2: Card model parity. The ported `apply` (`register.tsx:198`) gives the same cards as the mod for: a new card with an explicit `id:` slug; a rewrite by the same id (dropped lines removed, kept step text stays ticked, a pick that is no longer an option dropped); a `close: <id>`-only block; and the no-id fallback (title match to an open card, else `h<seq>`).
- [ ] AC-3: Report parity. The text Orca sends is byte-identical to the mod's `report(card, how)` (`register.tsx:249`) for `how` = `progress`, `done` and `closed`.
- [ ] AC-4: Report folding. Orca's `foldReports` has the same semantics as the fork's exported `foldReports(cards, text)`. It applies each report in a user message. A report's head matches `^Handoff (\S+) \(.*\): <status>$`.
  - `- [x]` and `- [ ]` lines set or clear ticks, matched by `sameText`.
  - `Decision: X` sets the pick only when X is one of the card's options; `Decision: not made yet` clears it.
  - The statuses `marked done.` and `the person closed this card.` mean done; `progress so far.` means open.
  - An unknown card, step or option changes nothing.
  - It folds only plain person messages: user rows with `from`, `asker` or `command` set are ignored.
- [ ] AC-5: With the setting on (AC-14), a closed ` ```handoff ` fence in a main assistant reply in a structured chat renders as a card in place of the code block. The card shows: the id, title, what is needed, why, steps with checkboxes, option buttons, Review rows, Link rows, Run rows with Copy, Send, and ✕. A `close:`-only block renders as one muted line, "Handoff <id> closed". For each card, only its newest block is interactive. An older block for the same card renders as a muted pointer line, "Handoff <id> · updated below".
- [ ] AC-6: While the fence is still streaming, the block renders as today's code block, with no buttons. The card appears when the fence closes.
- [ ] AC-7: The same fence anywhere else renders as a plain code block, with no card. That covers user messages, system rows, subagent sheets, agent-to-agent mail (`NativeChatAgentMessageCard`), bot items, approval cards and reasoning. It also covers any reply when the setting is off.
- [ ] AC-8: Card actions follow the mod's rules, as a pure state machine `cardAction(card, click)` in the shared module: (Changed by `pod-handoff-ignore.spec.md`: Ignore replaces the ✕ and the `close` click, and the band has it too.)
  - Ticking a step or picking an option changes only local state and sends nothing, except on a choice-only card (options, no steps), where a pick sends at once.
  - `sendable` (`register.tsx:619`) decides whether Send shows. The label reads "Send and close" when `isFinished` (`:614`) holds.
  - Send emits `report(card, isFinished ? 'done' : 'progress')`. ✕ emits `report(card, 'closed')` at once and marks the card done. (Changed by `pod-handoff-ignore.spec.md`: Ignore replaces the ✕ and the `close` click, and the band has it too.)
- [ ] AC-9: Sends never interrupt Claude. A card send always queues behind a running turn, whatever the follow-up setting is. Once a send returns `queued` or `true`, that card's buttons are disabled until the report shows in the transcript, so a second Send is impossible.
- [ ] AC-10: A card's sent state survives an app restart because it is derived from the transcript (AC-4). Unsent ticks are in memory only and are lost on restart, by design.
- [ ] AC-11: Open never runs a program. A Review path goes through the ported `openHow` rules (`register.tsx:449-457`, with its `DOCUMENT`, `TEXT` and `BUNDLE` lists):
  - A directory, an app bundle, an installer or an unknown type gets a "Show" action, which reveals it in the file manager, and is never opened with the OS.
  - Documents and text go through the chat's file opener (editor, Markdown preview, or the Orca browser for `.html`). Rendering Claude-named `.html` in the Orca browser is an accepted risk, the same as any chat file link.
  - Relative paths resolve against the chat's working directory. Open or Show appears only when the existing file-link existence check finds the path, locally or on the remote host.
  - Link rows open only `http(s)` URLs, through the chat's web-link routing.
- [ ] AC-12: Copy on a Run row copies `forShell(command, os)` (`register.tsx:498`). The command is wrapped in `( … )` when it holds `cd`, `export` and the like, except where `os` is Windows, where it is copied as written. `os` is the platform of the host the chat runs on.
- [ ] AC-13: The band. (Changed by `pod-handoff-ignore.spec.md`: Ignore replaces the ✕ and the `close` click, and the band has it too.)
  - A "Waiting on you" band shows directly above the composer of a structured chat whenever one or more cards in the loaded transcript are open. It reads "Waiting on you: N handoff(s) · <oldest open title, truncated to one line>" and has a Show button that scrolls to that card's interactive block.
  - The band hides while a structured question card stands in for the composer, and when no card is open.
  - It keeps the composer neighbours' order, edges and gaps at 320, 390 and 720 px in both themes.
  - The band is a polite live region. All card controls have accessible names and work from the keyboard.
- [ ] AC-14: A global setting, "Handoff cards in chat", defaults to off. When it is off, nothing in this spec renders, and chats behave exactly as today.
- [ ] AC-15: No regressions for chats without handoff blocks: no extra transcript loads, no band, and no change to code-block rendering.

## 2. Classification

- Kind: enhancement
- Layer/owner: renderer (native chat transcript, composer dock) plus a pure shared module and one global setting. No main-process, IPC or schema change.
- Fixable in this repo? Yes for the Orca UI. End-to-end correctness also needs the Forge fork additions (§5, §9 D1).

## 3. Affected files / modules

New files. The names avoid the existing `NativeChatHandOff`, `handoffId` and bot `handoff` names.

- `src/shared/handoff-cards/handoff-card-model.ts`: a faithful port of the mod's pure functions, keeping the MIT notice and a "ported from handoffs 1.2.1" line. It ports `FENCE`, `parseAnswer`/`parseBlock`, `titleFrom`, `sameText`, `apply`, `report`, `isFinished`, `sendable`, `forShell(command, os)`, `openHow` with `DOCUMENT`/`TEXT`/`BUNDLE`, and `isUrl`/`linkFrom`. It adds `replayCards(messages)`, `foldReports` and `cardAction`.
- `src/shared/handoff-cards/handoff-card-model.test.ts`: the one committed test. `AGENTS.md` allows it as parser/codec round-trip and state-machine invariants.
- `src/renderer/src/components/native-chat/handoff-cards/` will hold these files:
  - `use-handoff-cards.ts`: derives cards from `session.messages`, overlays in-memory unsent state (a Map keyed by session id), and tracks pending sends.
  - `handoff-cards-context.ts`: provides `{ cards, blockRole(rowKey, sourceLine), act, opener, existence, os }`.
  - `NativeChatHandoffCodeBlock.tsx`: renders a card when `language === 'handoff'`, the context is present, and the fence is closed. Otherwise it renders `NativeChatCodeBlock` unchanged.
  - `NativeChatHandoffCard.tsx` and `NativeChatHandoffCard.fixture.tsx`, with exports `open`, `choiceOnly`, `finished`, `rows`, `longTitle`, `pendingSend`, `closedLine` and `pointerLine`.
  - `NativeChatWaitingBand.tsx`.

Edits. These are thin hook points, to keep upstream merges cheap.

- `src/renderer/src/components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx:122`: use `NativeChatHandoffCodeBlock` when `message.role === 'assistant' && !isSystem && !inSheet`. Keep `NativeChatPlainCodeBlock`/`NativeChatCodeBlock` otherwise. Do not touch `NativeChatAgentMessageCard.tsx`, which renders agent-to-agent mail, or `markdown/code/NativeChatCodeBlock.tsx`, which is `@protected-copy`.
- `src/renderer/src/components/native-chat/NativeChatStructuredSession.tsx`:
  - call `useHandoffCards` with `session.messages`, the transport and the file opener;
  - provide the context only when the setting is on;
  - render `NativeChatWaitingBand` in the stack above the composer, after `NativeChatQueuedMessageList` and before `NativeChatStructuredDockFooter`.
- Dock fit: `src/renderer/src/components/native-chat/pane/dock/native-chat-dock-fit.ts`. Give the band a dock marker and call `invalidateNativeChatDockFit` on mount and unmount, following `queue/NativeChatQueuedMessageList.tsx`. The band folds at the same fit level as the queue.
- `src/renderer/src/components/native-chat/composer/AGENTS.md` (neighbour list) and `composer/ComposerSurroundings.fixture.tsx` (add the band). Both are required by that AGENTS.md.
- Setting: `src/shared/settings/global-settings-types.ts` and `src/shared/settings/default-global-settings.ts` (`nativeChatHandoffCards: false`), plus a toggle in the native chat settings section next to similar chat toggles.
- i18n: `src/renderer/src/i18n/locales/en.json` (new keys), then `pnpm sync:localization-catalog` and `pnpm sync:localization-runtime-catalog` for the other ten catalogs and `en-runtime-required.json`. Check with `pnpm verify:localization-extraction` and `pnpm verify:localization-coverage`.

## 4. Change approach (design)

**State has one source: the transcript.** `replayCards(messages)` is a pure function over the structured session's top-level `session.messages`, in order:

1. **Skip** subagent rows, system rows, rows from a non-Claude harness (segment the replay at a harness switch), and user rows that are not plain person messages.
2. **Fold blocks.** For each assistant message, take the closed fences with `FENCE`, recording each fence's start line in the message text. Parse each fence and fold it with `apply`:
   - Blocks with an explicit `id:` key their card directly. This is the normal path in Orca, per Contract A-orca.
   - Blocks without an id use the mod's fallback (title match, else `h<seq>`). The resulting ids are best-effort: they can differ from the fork's after a rewind, fork, restart or unloaded history.
   - Keep a `seen` set of bodies, as the mod does, capped at the last 200 (`register.tsx:578`). `now` is a constant, since only display age uses it.
3. **Fold reports.** For each plain person message starting `Handoff <id> (`, apply `foldReports`.
4. **Record block roles.** For every fence, record `(messageId, startLine) → { cardId, role: 'interactive' | 'pointer' | 'closed' }`. Only the newest block for each card is `interactive`.

`use-handoff-cards` overlays in-memory unsent state (ticks, pick) and pending sends. A later rewrite by Claude follows `apply`'s carry-over rules.

**Rendering.** `NativeChatHandoffCodeBlock` receives the same props as `NativeChatCodeBlock`. It reads `rowKey` from `NativeChatMarkdownCodeBlockContext` (`markdown/native-chat-markdown-code-block-context.ts:3-6`) and the `sourceLine` prop, the fence's absolute line in the markdown source (`comment-markdown/comment-markdown-code-renderers.tsx:124`). It asks the context for the block's role. It renders a card only when the role is known and `!growing || fenceClosed`, the same gate `NativeChatCodeBlock.tsx:47` uses for HTML previews. The implementer confirms how `rowKey` maps to `message.id` and that `sourceLine` lines up with the replay's start line. If either does not line up, match by fence ordinal within the message. Without the context, or with an unknown role, it renders `NativeChatCodeBlock`. Layout uses `docs/STYLEGUIDE.md` tokens and shadcn primitives (`Checkbox`; options as a toggle group). Reuse `NativeChatCardFrame` if it fits.

**Send.** `act(cardId, click)` runs `cardAction`. When that returns text, it calls the structured transport's `send(text, [], request)` (`composer/submit/native-chat-structured-composer-transport.ts:24-29`) with a request that forces queueing (AC-9), then `completeNativeChatStructuredUserAction`. It marks the card pending until a matching report shows in `session.messages`, and clears the pending mark if the send fails. The report text is English protocol and is never translated.

**Band.** It counts open cards from the replay. Show scrolls to the interactive block's row. If the block isn't rendered (for example a fence inside a nested code block that the regex counts but markdown doesn't render), Show scrolls to the message row instead.

**Options considered (decided by Pierre, 2026-12-07):**

- _Claude writes the id (chosen):_ both sides read the same id, with no shared counter. It needs a one-paragraph format addition in the fork's Orca mode.
- _Orca counts by replay:_ drifts after rewind, fork, restart or long chats, and a Send then ticks the wrong card without any error. Kept only as the fallback.
- _The fork tells Orca the ids:_ exact, but needs a new plugin-to-Orca channel.

## 5. Contracts / props / interfaces touched

- **Contract A, block grammar (owned by the mod; Orca consumes it):** the mod's format text (`register.tsx:82-103`) with the aliases in AC-1. Orca adds no fields.
- **Contract A-orca (fork, when `CLAUDE_CODE_ENTRYPOINT=orca`):** append to the format: "Give every handoff block an `id:` line: a short kebab-case slug naming its topic (for example `id: pick-hero`), never `h` followed by a number. Write the same id again to update that card, and use `close: <id>` to close it." The mod's `apply` already accepts an unused explicit id (`register.tsx:224`), so no parser change is needed.
- **Contract B, report message (Orca produces it; the fork must consume it):** Orca sends `report(card, 'progress' | 'done' | 'closed')` verbatim. In Orca mode, the fork's `prompt.submit` must recognise a user message matching `^Handoff (\S+) \(` and apply its ticks, pick and status to its store before it builds the open-card list.
  - Why: upstream's own `send()` updates the store directly (`register.tsx:599-604`). The `prompt.submit` handler (`:760-790`, read in full this session) never reads the message text. Without this, the fork keeps listing a sent card as open with "Decision: not made yet".
  - The fork's origin name is now `handoffs-local`. Orca's sends are user-origin, so they are not skipped as own sends.
- **Contract C, session boundary (fork; fallback ids only; built):** on Claude Code 2.1.337 a `/clear` raises `session.end` with reason `clear` and no `session.start`, and plugin state survives the clear (Forge, from the mod API types). So the fork resets `items`, `seq` (back to 1) and `seen` in a `session.end` hook when the reason is `clear` in Orca mode. Upstream's `session.start` `clear` branch (`register.tsx:645-668`) is dead code on that build. Orca's replay resets at the transcript's `/clear` boundary too (§9 Q3). With slug ids this only affects the fallback.
- **Interfaces:**
  - New renderer context `HandoffCardsContext`.
  - `NativeChatHandoffCodeBlock` takes the same props as `NativeChatCodeBlock`, so it is a drop-in `renderCodeBlock`.
  - New global setting `nativeChatHandoffCards: boolean` (default `false`).
  - No IPC, main-process or schema changes.

## 6. Test plan

Write `handoff-card-model.test.ts` first, from the AC rows below. Each test names its `AC-n` token in its title. Expected values are literals: where the mod's own suite (`~/.claude/plugins/cache/ghosthat-studio/handoffs/1.2.1/tests/handoffs.test.tsx`) has them, port them with a comment citing the mod test line. Otherwise derive them by reading the mod's source.

| AC                                   | Test / check                                                                                                                                                                                                                                                                                                                            | Oracle                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1                                 | "AC-1 parser parity": each key and alias, bullet steps, backtick, `$` and `!` stripping, in-text URLs, a non-http link rejected                                                                                                                                                                                                         | Literal parsed objects                                                                                                                                                                                                                                                                                                                                                                    |
| AC-2                                 | "AC-2 apply parity": slug-id create, rewrite and close; carry-over of ticks and pick; no-id title-match and `h<seq>` fallback; duplicate body skipped; 201-body `seen` cap                                                                                                                                                              | Literals ported from mod tests (title-match 488-506, rewrite by id 402-416, read twice 418-425) plus new slug-id cases                                                                                                                                                                                                                                                                    |
| AC-3                                 | "AC-3 report text"                                                                                                                                                                                                                                                                                                                      | Exact strings for progress, done and closed, from `report`'s source                                                                                                                                                                                                                                                                                                                       |
| AC-4                                 | "AC-4 foldReports": at least 5 hard-coded `Handoff pick-hero (…)` messages (ticked step, pick, marked done, closed, progress); a step containing `(`; a pick with trailing space; a message with `from` set is ignored                                                                                                                  | Literal folded cards; never round-tripped through `report` alone                                                                                                                                                                                                                                                                                                                          |
| AC-8                                 | "AC-8 cardAction": tick, pick on a choice-only card, Send when finished vs not, ✕                                                                                                                                                                                                                                                       | Literal `{ send?: text, card }` results                                                                                                                                                                                                                                                                                                                                                   |
| AC-12                                | "AC-12 forShell": `cd x && ls` with posix and with windows `os`                                                                                                                                                                                                                                                                         | `( cd x && ls )` and `cd x && ls`                                                                                                                                                                                                                                                                                                                                                         |
| AC-11                                | "AC-11 openHow": `.app`, a directory, `.pkg`, `.md`, `.sh`, `.html`, no extension                                                                                                                                                                                                                                                       | `show`, `open`/`show` per the BUNDLE rule, `show`, `open`, `text`, `open`, `show`                                                                                                                                                                                                                                                                                                         |
| AC-5, AC-13                          | `pnpm fixtures:shot native-chat/handoff-cards/NativeChatHandoffCard --theme both` for each export (§3)                                                                                                                                                                                                                                  | Each export shows the elements AC-5 names. `pendingSend` has its buttons disabled                                                                                                                                                                                                                                                                                                         |
| AC-13                                | Three width fixtures (320, 390 and 720 px) in `ComposerSurroundings`, rendered before and after with `pnpm fixtures:shot native-chat/composer/ComposerSurroundings --theme both`, plus a DOM measure through the fixture interaction hook                                                                                               | Band left and right edges equal the composer's, its bottom is at or above the composer's top, and no rows overlap                                                                                                                                                                                                                                                                         |
| AC-5, AC-6, AC-7, AC-9, AC-10, AC-11 | Dev build with `ORCA_BACKGROUND_LAUNCH=1`, the setting on, a seeded structured chat, CDP screenshots. Seed: an assistant reply with a card, a rewrite of that card, a `close:` block, the same fence in a user message and in a subagent row, review paths `README.md`, `/nonexistent/x.md`, `/Applications/Calculator.app`, and a link | Card shown only in the assistant reply. The rewrite renders a pointer line. Streaming shows no buttons until the fence closes. README opens in the editor or preview; the missing path has no action; the `.app` shows "Show" only. Send mid-turn queues, with buttons disabled until it lands, read back with `orca agent read <id> --json`. After restart the card shows the sent state |
| AC-14, AC-15                         | Same build, setting off; then setting on with a chat that has no fences                                                                                                                                                                                                                                                                 | Raw code block, no band, no extra history loads                                                                                                                                                                                                                                                                                                                                           |

Gate: run `pnpm check:changed` once at the end. While iterating: `pnpm test src/shared/handoff-cards/handoff-card-model.test.ts --maxWorkers=2`, `pnpm tc:web`, and the localization verify commands in §3.

## 7. i18n impact

New keys under `components.native-chat.handoff.*`:

- card labels: "What is needed", "Why", "Steps", "Decide", "Review", "Links", "Run", "Send", "Send and close", "Close card", "Open", "Show", "Copy"
- the closed line and the pointer line
- the band text with a plural form, and "Show"
- the setting's label and description

Added to `en.json`; the other catalogs come from the sync scripts (§3). The sent report text stays English and is never translated, because it is protocol (Contract B).

## 8. Implementation model (complexity → tier)

- Estimated complexity: high. It has a faithful port with parity tests, a block-role map threaded through markdown, optimistic pending-send state, a dock-fit change and a new setting. The work spans shared, renderer and settings code.
- Proposed model/executor: **Opus, Claude inline in a Pod session**. The parity port and the transport and dock wiring need care, and the UI checks need the CDP and fixture loop.

## 9. Open questions / spec-blocking unknowns

- **D1, dependency (owner: Forge; needed before end-to-end checks and before Pierre enables the fork):** the fork must implement Contract A-orca (the slug-id instruction). Built so far (Forge, 2026-12-07, 56/56 unit tests, not installed): the `ui.render` skip, Contract B (`foldReports`, `\S+` ids, several reports per message) and Contract C (reset in `session.end` on `clear`). Orca cards can be built and fixture-tested without the fork; the setting stays off until it lands.
- **Q2, compaction (owner: implementer, dev build):** check that pre-compaction assistant messages stay in `session.messages`. With slug ids, a missing early block only hides that card from the band. It does not mis-key sends.
- **Q3, `/clear` boundary (owner: implementer):** find how `/clear` shows in the structured transcript and reset the replay there, to match the fork's `session.end` reset. `native-chat-types.ts:89` is a per-note flag, not a boundary marker. With slug ids this affects only the fallback.
- **Q4, unloaded history (accepted limitation):** the replay sees only loaded history (the first page is capped at 300 messages and 1 MB). An open card older than that is not counted in the band until older history loads. No extra page loads are added (AC-15).

## 10. Out of scope / non-goals

- Terminal-hosted (PTY) native chats, which use a different send path (`useNativeChatInteractiveSend`). v1 covers structured chats only; Pierre has not chosen otherwise.
- Mobile: the mobile app has its own markdown renderer and will show the raw fence.
- From the mod: the side pane, toasts and their success or failure wording, Copy as Markdown, theme accents, the auto-update tip, update notices, `pasteInto` paste hints, and the AskUserQuestion "waiting" state in the band. Orca's own question card covers the last one.
- Teaching Claude the format, the `shellNote` Windows/WSL addendum, or open-card injection from Orca. Those belong to the fork; Orca adds no system-prompt text.
- Persisting unsent ticks across restarts.
- Detecting whether the fork is installed. The setting (AC-14) is the switch.
- Codex, Gemini and other agents in Orca, which have no fork to teach them the format.
