# [POD-HANDOFF-IGNORE] Ignore button on handoff cards and the waiting band — implementation plan

**Spec:** `.claude/specs/pod-handoff-ignore.spec.md` (accepted 2026-12-22) · **Author:** pod · **Date:** 2026-12-22
**Base:** main @ b3b8dfdbd3a · **Feature branch:** feat/handoff-ignore · **Status:** reviewed (fresh Sonnet session, PASS after one delta, 2026-12-22)

## 1. Spec check

No design findings. Anchors re-read at b3b8dfdbd3a. Notes for the coder:

- Spec says `useHandoffCards` tells waiting, returned and paused queued messages apart / code shows its `queued` input is typed `readonly { text: string }[]` / needed: widen that type to carry `state` and `hold`; the session already passes the full cards (`submits.queuedMessages.cards`), whose `hold` comes from `src/shared/agent-session/view/structured-agent-session-queued-cards.ts:171`.
- The `cardAction` close case to drop is at `handoff-card-model.test.ts:495`. The byte-parity tests of `report(card, 'closed')` stay.
- Spec §5 has `handoffCloseLines?(): string[]`, which cannot say "leave the text alone" / AC-10 and the older-history rule need that / needed: return `string[] | null`. `null` (handoff cards off, or older history shown) means the message goes out exactly as written, with nothing removed or added. An empty list means nothing is owed, so closed lines at the end are removed.
- Three files are near the repo's `max-lines` limit, and no new disable is allowed: `composer/submit/use-native-chat-structured-composer-send.ts` (300 of 300), `handoff-cards/use-handoff-cards.ts` (269 of 300) and `NativeChatStructuredSession.tsx` (383 of 400) / needed: three new files, listed in S1.
- Type users outside the spec's table that need no change: `NativeChatStructuredTranscript.tsx`, `handoff-cards/handoff-cards-store.ts`, `composer/AGENTS.md`, and the other users of the composer transport type (the new field is optional).

## 2. Slices

One slice: the rule, its storage, the line on the message and the two buttons only make sense together. A card that hides without telling Claude, or the reverse, is not a state worth merging.

| Slice | Scope                                                                             | Files                                                                                                                                                                                                                                                                                                                                         | ACs                                                         | Tests                                                       | Depends on | Wave | Coder        | Tester | Reviewer |
| ----- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- | ---------- | ---- | ------------ | ------ | -------- |
| S1    | Ignore a handoff from the card or the band, and tell Claude with the next message | every file in spec §3; new `composer/submit/native-chat-composer-message-text.ts` (the reply quote and close lines, moved out of the send hook's lines 153-167); new `handoff-cards/use-handoff-ignores.ts` (ignore, hidden, owed lines); new `handoff-cards/use-handoff-composer-transport.ts` (the footer's transport with the close lines) | AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10 | AC-1, AC-2, AC-3, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9, AC-10 | none       | 1    | Sonnet, high | Opus   | Opus     |

Build order inside S1: the pure rule and replay changes with their tests; the saved ignores; the hook and context; the card, code block and band; the session wiring and the composer send hook; strings and fixtures; the pointers in `handoff-cards.spec.md`.

## 3. Order

Wave 1: S1.

## 4. AC coverage

AC-1 to AC-10 → S1.

## 5. Merge and final PR

The coder commits on `feat/handoff-ignore`. A fresh Opus tester, given only the spec and the diff, checks and extends the §6 tests, runs the touched tests, type checks and lint, and does the advisory hidden-renderer run. This repo's rule is touched tests only; CI runs the full suite. A fresh `/code-review` of the branch is the final review. No PR: this fork merges locally. Pierre gave the merge and push go with the spec (2026-12-22), to follow the build and install. `pnpm check:changed` runs once before the push.

## 6. Risks

- The composer send hook serves every chat. With no `handoffCloseLines` on the transport, with it returning `null`, or with nothing owed and no trailing closed line, the text must be byte-identical to today's; the tester checks this first.
- The footer's transport must not be rebuilt on every render: `closeLines` is a stable handler, and the composed transport is memoised on the transport.
- Accepted: with older history shown, a recalled message goes out as written, so it can keep a closed line that is no longer owed and close a newer version of the card.
- If the sync scripts for the other languages need a service or key, add the English text to those catalogs as the scripts expect and report it.

## 7. Open questions

none
