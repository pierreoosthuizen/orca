# [POD-HANDOFF-IGNORE] Build notes

**Branch:** feat/handoff-ignore · **Slice:** S1 (whole feature) · **Date:** 2026-12-22

## Built

- Rule: `src/shared/handoff-cards/handoff-card-ignore.ts` (`handoffIgnoreView`, `withHandoffCloseLines`); `closedLine`, `isClosedLine` and `foldReports(...).closed` in the model; `dismissed`, `appliedBody`, closed-role `cardIds` and `undelivered` in the replay. The `close` click is gone.
- Renderer: `handoff-ignored-store.ts`, `use-handoff-ignores.ts` (ignore, hidden, owed, focus), `use-handoff-composer-transport.ts` (footer only), `native-chat-composer-message-text.ts` (reply quote and close lines, moved out of the send hook).
- UI: Ignore on the card in place of the X, and on the band after Show. Hidden cards draw nothing.
- `en.json` key swap and runtime catalog; fixtures updated; pointers added to `handoff-cards.spec.md`.

## Deviations

- `foldReports` takes a third argument, `{ skipClosed }`, so the replay can skip closed lines in rows that never landed. Spec §5 names only the new `closed` result.
- Two existing assertions in `handoff-card-model.test.ts` follow the new contracts (`closed: []`, closed role `cardIds`), besides dropping the `close` click case.
- Added beyond the §6 table: "reopens a card whose closed line was delivered".

## Checks

| Check                                                                                                                                                                     | Result                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm test` on `src/shared/handoff-cards/`, `handoff-ignored-store.test.ts`, `native-chat-reply-send.test.tsx`, `native-chat-reply-staged-send.test.tsx` `--maxWorkers=2` | 5 files, 72 tests pass (first run: the two old assertions above failed) |
| `pnpm tc:web`, `pnpm tc:node`                                                                                                                                             | pass                                                                    |
| `oxlint`, `oxfmt --check` on the touched TS files                                                                                                                         | pass (first run: two useless fragments, three files unformatted; fixed) |
| `sync:localization-catalog`, `sync:localization-runtime-catalog` and their verify scripts                                                                                 | pass; other catalogs unchanged                                          |

## Not done

- No app launch and no rendered run (AC-1, AC-2, AC-8, AC-9 are for the tester).
- `pnpm check:changed` waits for the push.

## Fix round (tester and review findings)

- One `NativeChatHandoffIgnoreButton` for card and band: Enter acts on release, a second click does nothing, Tab and other keys pass.
- A failed attachment upload marks its row `uploadFailed`, so it does not count as telling Claude. `awaitsRetry` is unchanged.
- Adding an ignore re-reads storage and keeps what storage could not take.
- `closeLines` is null outside Claude chats; `useHandoffIgnores` takes `silent` (not Claude, or older history) in place of `historyShown`.
- Removed the duplicate row in `handoff-card-ignore.test.ts`; added upload rows and two store cases.

| Check                                                                                                   | Result                   |
| ------------------------------------------------------------------------------------------------------- | ------------------------ |
| `pnpm test` on both `handoff-cards/` folders and `shared/agent-session/view/structured-agent-session-*` | 17 files, 105 tests pass |
| `pnpm test` on the two reply-send tests                                                                 | 2 files, 33 tests pass   |
| `pnpm tc:web`, `pnpm tc:node`, `oxlint`, `oxfmt --check`                                                | pass                     |
| localization catalog verify scripts                                                                     | pass                     |

No app launch: the Enter and double-click behaviour still needs the tester's rendered run.

## Independent test and review (2026-12-22)

- Test (fresh Opus session, real app in a hidden window with a stub Claude): FAIL on `bc5e0030b4a` for a held Enter on Ignore sending the unsent draft; PASS on `bccbb82adbe`.
- Code review (fresh Opus session): changes needed on `bc5e0030b4a`; approved at `bccbb82adbe`.
- Left as is: a card id containing a space is told to Claude on every message; a second window with no chat open can show an ignored card until its next update.
- Not checked in the app: a failed upload, a chat whose agent is not Claude, sends blocked, two windows, remote hosts, Windows and Linux.
