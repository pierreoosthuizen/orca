# [POD-BADGE-1] Inbox-holder badge for chats — development specification

**Source:** Pierre's request in the pod session, 2026-12-09, his answers to the intake questions, replies pod-badge-1 (Conduit) and pod-badge-2 (Forge) · **Author:** pod · **Date:** 2026-12-09
**Status:** accepted by Pierre 2026-12-09; built on `feat/inbox-holder-badge` (uncommitted). Build notes in §11.

## 1. Summary & intent

Show that a chat holds the shared inbox of a registered peer. Pierre asked for a "primary inbox" indicator. Decisions from the intake: read the lease files directly; mark both the workspace card and the holding chat's tab; chats only for now; fork-only with a generic hook; label "Inbox holder" (not "primary", which already means Orca's primary-worktree star, a chat in the peer's own folder in ISS-034, and Conduit's `server.ts:327`).

**Acceptance criteria:**

- [ ] AC-1: A chat tab whose Orca session id equals the `orca_session_id` of a live lease for a registered peer shows an "Inbox holder" mark whose title names the peer.
- [ ] AC-2: The workspace card (git worktree or folder workspace) containing such a chat shows the same mark in its title row.
- [ ] AC-3: The mark appears within 2 s of a lease file being created and disappears within 2 s of it being deleted.
- [ ] AC-4: A lease whose pid is dead, or whose process start time is later than `started_at` + 2 s (pid reuse), shows no mark. A stale file left by a SIGKILLed holder stops showing a mark within 6 s (two poll intervals) with no file event. A lease for a peer whose `session_name` is not in `peers.json` shows no mark.
- [ ] AC-5: Unknown JSON fields, missing optional fields, malformed or half-written files, non-regular files, files over 4 KB, `.tmp` files and `*.owner.json.lock` directories are ignored without error or log spam. A lease with `pid` not a safe integer greater than 1 is rejected.
- [ ] AC-6: Orca never writes, creates, deletes or locks anything under `~/.claude/peers/` (by construction: the service imports only read operations).
- [ ] AC-7: With no `~/.claude/peers/inbox-leases/` directory the app behaves as today; if the directory (or a lease) appears later, marks appear without a restart.
- [ ] AC-8: Two leases carrying the same `orca_session_id` both appear in the title; the chat is marked once.
- [ ] AC-9: On `win32` the service does not start and nothing is shown.

## 2. Classification

- Kind: enhancement
- Layer/owner: Orca main (runtime service + streaming RPC) and renderer (card part, tab mark). Conduit owns the lease file; Forge owns `peers.json`. Neither changes.
- Fixable in this repo? yes, with no change to the lease format. Terminal panes are not coverable here: they never write `orca_session_id` (Conduit, pod-badge-1 §4), and `src/shared/agent-session/identity/orca-session-address.ts:7` says PTYs have no id today.

## 3. Affected files / modules

Verified by reading or by reviewer cross-check this session:

- `src/renderer/src/components/sidebar/workspace-card/template/card-identity-parts.tsx:276` — add `InboxHolder: part([], …)` beside `NotificationsMuted`. The template compiler rejects unknown `el` names against this parts map (reviewer, `card-template-compiler.ts:143-145`), so this is the only registry. A saved custom template without `InboxHolder` simply shows no mark (unverified; check in build).
- `src/renderer/src/components/sidebar/workspace-card/template/default-workspace-card.json:107` — add `{ "el": "InboxHolder" }` after `NotificationsMuted`.
- `src/renderer/src/components/sidebar/workspace-card/identity/WorktreeCardNotificationsMutedBadge.tsx` — model for new `WorktreeCardInboxHolderBadge.tsx`: boolean selector, `role="img"`, `aria-label` and native `title`, `size-4` slot, `size-3` icon.
- `src/renderer/src/components/tab-bar/terminal-tabs/SortableTab.tsx:86` — chat session id is `nativeChat.sessionId`; `SortableTab` already receives `identityIcon` and `identityDetail` props (set in `src/renderer/src/components/tab-bar/model/TabBarItemRow.tsx:242-290`, where `sessionId` is `chatTab.entityId`). Add the mark through `identityDetail` or a sibling node; Pierre picks placement from fixture screenshots (§9).
- `src/renderer/src/components/tab-bar/strip/TabLeadingIcon.tsx:15-24` and `src/renderer/src/components/tab-bar/terminal-tabs/TerminalTabLeadingIcon.tsx:24` — `identity?: React.ReactNode` exists; chat tabs do not pass it today, so use only if placement picks the leading slot.
- Worktree→chat mapping for the card: `src/renderer/src/components/sidebar/workspace-card/slots/worktree-card-slot-targets.ts:110-116` (`unifiedTabsByWorktree[worktreeId]` then chat tab `entityId`). Folder workspaces use the same tab store (reviewer; verify with one CDP check).
- **Delivery (copy `agentCliUpdate`, which is how the local window gets updates):** `src/main/runtime/rpc/methods/host-management/agent-cli-update.ts:33-55` (streaming method template with `defineMethod({ name, permission, share, params, handler })`), `src/renderer/src/store/slices/runtime-host-updates/agent-cli-updates.ts:139-160` (`subscribeRuntimeRpc(LOCAL_TARGET, …)`), registration in `rpc-method-registry.ts:35` and `lazy-rpc-method-groups.ts:59-61` (prefix + `streamingNames`). Choose `share: 'not-shared'`, `permission: 'workspace'` (as reviewer read from the template); mobile allowlist (`runtime-rpc-mobile-host-update-methods.ts`) is left untouched, so phones never see it.
- No client event, so none of `runtime-client-events.ts`, `client-events.ts:91`, `teammate-client-events.ts:97` or `teammate-rules.test.ts:117-135` change (the reviewer found that census test would fail for a new event; this design avoids it).
- i18n: `src/renderer/src/i18n/locales/en.json` (muted badge key is `auto.components.sidebar.WorktreeCard.notificationsMuted`); follow the same key style and whatever parity check `package.json` enforces for other locales (unverified; run `pnpm check:changed`).
- New: `src/main/peer-inbox-leases/` (service, parser, liveness), `src/shared/peer-inbox/` (holder type and the pure selector).

## 4. Change approach (design)

**Service (main runtime, so remote hosts work).** Starts unless `process.platform === 'win32'` (AC-9; the peer network is macOS-only, unverified for Linux, harmless there). Every refresh (3 s while a mark shows; since 2026-12-22 backing off to 30 s while none does; file events, including a new leases folder or a changed peers.json, refresh at once) it: lists `~/.claude/peers/inbox-leases/` (`os.homedir()`), keeps regular files named `*.owner.json` (`lstat`, no symlinks, ≤4 KB), parses tolerantly (`peer` string, `pid` safe integer > 1, `started_at` string, `orca_session_id` optional, all else ignored), keeps leases whose `peer` equals a `session_name` in `peers.json`→`peers` (**a list of objects**, verified by the reviewer and by me: 40 entries, key `session_name`; Forge described it as a dict, which is wrong), and keeps live owners. Liveness: `process.kill(pid, 0)`, then process start must be ≤ `started_at` + 2 s, using one batched `execFile('ps', ['-o','pid=,etimes=','-p', ids])` per poll (elapsed seconds, so no locale or time-zone parsing; start = now − etimes). Never a shell. The poll also (re)creates an `fs.watch` on the directory when it exists, debounced ~200 ms, to meet the 2 s target; the watcher is re-armed if the directory is deleted or recreated. If the holder list changed, push it to subscribers.

**Contract.** Streaming RPC `peerInbox.subscribe`: first emission is a snapshot, then a full list on each change: `{ holders: { peer: string; orcaSessionId: string }[] }`. `cwd`, `pid` and file contents are never returned. The renderer subscribes per execution host, as `agentCliUpdate` does for the local target; remote hosts use the same subscribe against their target (whether `subscribeRuntimeRpc` carries a remote target the same way is checked in build, §9).

**Renderer.** One small module store keyed by `executionHostId` then session id. A pure selector in `src/shared/peer-inbox/` takes the holders and a list of chat session ids and returns the peers: tab mark = holders for `nativeChat.sessionId`; card mark = holders for any chat in the card's worktree (resolved from the card's host). Icon: lucide `Inbox`, `text-muted-foreground/70`; title "Holds the <peer> inbox", several peers comma-joined. Native `title` like the model badge (no tooltip component).

**Options considered.** (a) Client event plus a read RPC (first draft): rejected, because the local window uses the streaming RPC (reviewer), and an event adds five more files and a census test. (b) Poll only, no watcher: simpler but cannot meet 2 s; the watcher is kept, re-armed by the poll. (c) Session reports its own state / Conduit read interface / pid-ancestry for terminals: rejected at intake.
**Recommended:** the design above.

**Nested claude trap.** Conduit warns a nested claude inherits the parent's `ORCA_AGENT_SESSION_ID`. No pid-ancestry check in v1: the id still names the chat the child lives in; AC-8 lists every peer.

## 5. Contracts / props / interfaces touched

- New streaming RPC `peerInbox.subscribe` → `{ holders: { peer: string; orcaSessionId: string }[] }`.
- New card part name `InboxHolder`.
- No change to the lease file, `peers.json`, persisted UI state, CLI, mobile, or client events.

## 6. Test plan

Per `AGENTS.md`, prove by running; commit tests only for invariants.

- AC-5 → `src/main/peer-inbox-leases/parse-lease.test.ts`: one table test, including the real `peers.json` list shape (fixture with `session_name`), extra fields, missing `orca_session_id`, truncated JSON, `pid: 0`, `pid: -1`, `pid: 1.5`, oversized file. Oracle: expected parsed list, no throw.
- AC-4 → `lease-liveness.test.ts` (skipped on win32): own pid with `started_at` now → alive; own pid with `started_at` 1 h before this process started → dead; an exited child's pid → dead; `pid: 0` → dead.
- AC-1, AC-2, AC-8 → committed table test of the pure selector in `src/shared/peer-inbox/`: two peers on one id returns both; no id returns empty; a worktree with several chats matches on any. Plus manual `pnpm fixtures:shot` screenshots of a card and a tab with a seeded holder (rendering proof only, not committed as tests; no copy tests).
- AC-3, AC-4 (stale), AC-7, AC-8 (live) → run the dev app with `ORCA_BACKGROUND_LAUNCH=1` and `HOME=<tmp>`, never the real peers dir. Seed recipe: write a `peers.json` with a `peers` list, spawn `sleep 600` and write its pid with `started_at` = now, and `orca_session_id` of a real chat in that app; create and delete the lease, kill the `sleep`, create the directory after launch. Oracles: mark within 2 s of create/delete; mark gone within 6 s of kill; marks appear after the directory is created late. CDP screenshots, hidden renderer.
- AC-6 → satisfied by construction (service imports only `readdir`, `readFile`, `lstat`, `watch`); the temp-`HOME` directory listing diff is a smoke check only.
- AC-9 → on win32 CI the service factory returns inactive; no test needed beyond the platform guard.
- Folder workspace → one CDP check with a lease for a chat in a folder workspace; oracle: card mark shown.
  Gate: `pnpm check:changed` once when done. Committed tests name their `AC-n` in the title.

## 7. i18n impact

Two new English keys ("Inbox holder", "Holds the {peer} inbox") in `en.json`; other locales per the repo's parity check (unverified).

## 8. Implementation model (complexity → tier)

- Estimated complexity: medium
- Proposed model/executor: Opus inline. The RPC plumbing is cross-cutting and the liveness check is a correctness boundary. Orca is not client code, so the Claude-only client rule is not engaged.

## 9. Open questions / spec-blocking unknowns

- Does a chat's tab `entityId` still equal the lease's `orca_session_id` after `/clear` or a fork? `orca-session-address.ts:5-6` says orchestration stores lineage-root ids after `/clear`. Owner: pod; resolve at build with one live check (start a chat, run a peer, `/clear`, compare). If it breaks, the mark is lost after `/clear` and a mapping is needed.
- Does `subscribeRuntimeRpc` work against a remote host target the way the local one does, so paired hosts show their own holders? Owner: pod, build check. If not, the badge is local-only for v1 and the spec says so.
- Linux behaviour of `ps -o etimes=` and the peer network off macOS: assumed to work, unverified. Owner: pod; Pierre runs macOS only today.
- Tab mark placement (`identityDetail`, leading `identity`, or a sibling node): implementer produces fixture screenshots, Pierre picks. Owner: Pierre.
- Terminal panes become coverable only if Conduit adds the parked optional `terminal_handle` field (REQ-forge-terminal-wake). Owner: Conduit and Pierre; not needed for v1.
- Unverified claims taken from peers: lease writes are `link()`-atomic and holder change is unlink then new file (Conduit, `inbox-lease.ts`); `isOwnerAlive` semantics (Conduit, `inbox-lease.ts:96`). Not read by pod.

## 10. Out of scope / non-goals

- Terminal panes, mobile, bot rows, the cmd-j palette, Windows.
- Non-holder or "primary (send-only)" chats (the lease file does not record them).
- Any write to `~/.claude/peers/`, any new interface from Conduit or Forge, any settings toggle.
- Renaming or changing the primary-worktree star.

## 11. Build notes (2026-12-09)

- `ps -o etimes=` does not exist on macOS (checked: `keyword not found`); the service uses `etime=` and parses `[[dd-]hh:]mm:ss` (`parseElapsed`). The panel's `etimes` suggestion was wrong for macOS.
- `child_process` is barred by the import-boundary check; liveness calls `runProcess` from `@orca/process-host`.
- The new RPC had to be classified in `src/main/runtime/rpc/callers/teammate-method-classes.json` (under `refused`, as `agentCliUpdate.subscribe` is) and the generated params catalog regenerated; the spec's §3 missed both.
- Measured with a throwaway probe under a temporary `HOME` (not committed): lease created 231 ms, deleted 233 ms, SIGKILLed holder cleared in 2.5 s, directory created after launch shown in 2.5 s.
- Local host only: the renderer subscribes to the local target. Paired hosts are not followed (§9 question 2 stays open).
- `InboxHolderMark.fixture.tsx` was added for the mark's visual check; the card and tab placements were not screenshotted in the real app.
