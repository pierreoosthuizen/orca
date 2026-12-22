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
