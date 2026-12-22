# [POD-HANDOFF-IGNORE] Ignore button on handoff cards and the waiting band — development specification

**Source:** Pierre, chat request of 2026-12-22 (screenshot of the band) and his four design answers the same day · **Author:** pod · **Date:** 2026-12-22
**Status:** accepted (Pierre, 2026-12-22)

## 1. Summary & intent

"Sometimes a handoff request is no longer needed or I don't want to work on it. Is it possible to add an `Ignore` button that will clear out the handoff? Maybe something next to the `Show` and also in the top right corner of the handoff card?"

Pierre's decisions:

- **D1.** Ignore clears the card at once, even while Claude is working, and triggers no reply. Claude is told by a short line added to the next message Pierre sends.
- **D2.** On the card, a labelled Ignore button replaces today's X.
- **D3.** On the band, Ignore clears the handoff the band names, then the band moves to the next one.
- **D4.** Nothing is left in the chat after Ignore, and there is no undo.

**Acceptance criteria:**

- [ ] AC-1: An open card shows an Ignore button in its top right corner, in place of the X. The band shows Ignore next to Show. Both work while Claude is working and while sends are blocked. A card that is done, or whose report is already out, has no Ignore, and the band hides its Ignore while the card it names has a report out.
- [ ] AC-2: Clicking Ignore sends nothing. The card disappears from the chat at once, and so do its "updated below" lines and any "closed" line for it. A closed line that names several cards keeps only the ones not hidden. The surrounding words of the reply stay. The band's count drops by one and it names the next open card, or disappears.
- [ ] AC-3: The next ordinary message sent from the main message box ends with one line per ignored card Claude has not been told about: `Handoff <id> (<title>): the person closed this card.` The lines come after the person's own words and any reply quote, separated by a blank line, and show in the message as any other text does. Commands and picked mode skills go without the lines, which wait for the next ordinary message.
- [ ] AC-4: Claude is told once. No line is added while a queued message that will still go out carries it. If the message that carried it was rejected, stopped before it started, returned, removed from the queue, or edited so the line is gone, the next ordinary message carries it. Text sent from the message box that still ends with a closed line, such as a recalled message, keeps that line only if Claude still has to be told.
- [ ] AC-5: An ignored card stays hidden after the line is delivered, after an app restart, when the message that carried the line comes back, and when Claude closes the card itself before being told. Once the line is in the transcript, the transcript alone keeps the card hidden.
- [ ] AC-6: If Claude writes a new version of an ignored card (same id, different block), the new version appears as an open card and counts on the band. Repeating the ignored block word for word does not bring it back. One exception: a message already holding the line that goes out later without passing through the message box (from the queue, or by Send on a queued card or Retry on a failed message) closes whatever version is current then.
- [ ] AC-7: Ticks and picks not yet sent on an ignored card are dropped; the line carries no steps or decision.
- [ ] AC-8: The second click of a double-click, or a held Enter key, on Ignore (card or band) does not ignore a second handoff or send the draft in the message box. Enter acts on release.
- [ ] AC-9: When Ignore removes the button that had focus, focus moves to the message box.
- [ ] AC-10: Cards closed as done ("Send and close") still show as Done. Chats with the handoff cards setting off behave as today.

## 2. Classification

- Kind: enhancement.
- Layer/owner: Orca renderer (native chat) and the shared handoff-card model, both in this fork.
- Fixable in this repo? Yes. The handoffs plugin (owned by Forge) needs no change: it already folds a `the person closed this card.` line found anywhere in a message, and its prompt hook ran on all 93 mid-turn messages in the 250 most recent transcripts (checked 2026-12-22).

## 3. Affected files / modules

Paths under `src/renderer/src/components/native-chat/` unless they start with `src/`.

| File                                                                                           | Change                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/handoff-cards/handoff-card-model.ts:108-146`                                       | Export the closed line as its own function, used by `report(card, 'closed')`. `foldReports` (`:150-205`) also returns which cards the text closed. Remove the `close` click from `HandoffCardClick` (`:223-227`) and `cardAction` (`:255-260`). |
| `src/shared/handoff-cards/handoff-card-replay.ts:22-33, 49-150`                                | `HandoffReplay` gains `dismissed` and `appliedBody`; the closed role gains `cardIds`; closed lines in person rows marked `undelivered` are not folded.                                                                                          |
| `src/shared/handoff-cards/handoff-card-model.test.ts`                                          | Drop the `cardAction` close cases.                                                                                                                                                                                                              |
| `src/shared/handoff-cards/handoff-card-ignore.ts` and `.test.ts` (new)                         | The pure rule: what is hidden, which lines are owed, and how they are put on a message.                                                                                                                                                         |
| `handoff-cards/handoff-ignored-store.ts` (new)                                                 | Persisted ignores.                                                                                                                                                                                                                              |
| `handoff-cards/use-handoff-cards.ts:85-287`                                                    | `ignore`, `hidden`, `closeLines`; `open` (`:260`) leaves out hidden cards; `replayInput` (`:44`) marks undelivered rows; new inputs `historyShown` and `focusComposer`.                                                                         |
| `handoff-cards/handoff-cards-context.ts`                                                       | `HandoffCardsValue` gains `hidden` and `ignore`.                                                                                                                                                                                                |
| `handoff-cards/NativeChatHandoffCodeBlock.tsx:41-91`                                           | Draw nothing for a hidden card in all three roles; a closed line for several cards lists those still shown; pass `onIgnore`.                                                                                                                    |
| `handoff-cards/NativeChatHandoffCard.tsx:95-107`                                               | Ignore button in place of the X.                                                                                                                                                                                                                |
| `handoff-cards/NativeChatWaitingBand.tsx:7-56`                                                 | Ignore button next to Show.                                                                                                                                                                                                                     |
| `handoff-cards/NativeChatHandoffIgnoreButton.tsx`                                              | The one Ignore button for card and band: single click, Enter on release.                                                                                                                                                                        |
| `src/shared/agent-session/view/structured-agent-session-echo-rows.ts`                          | Mark a failed upload's row `uploadFailed`.                                                                                                                                                                                                      |
| `src/shared/agent-session/view/structured-agent-session-message-projection.ts`                 | The optimistic message type carries `uploadState`.                                                                                                                                                                                              |
| `src/shared/native-chat/native-chat-types.ts`                                                  | `uploadFailed?: true`.                                                                                                                                                                                                                          |
| `NativeChatStructuredSession.tsx:205-216, 361-379`                                             | Pass `historyShown` (`session.returnToLive !== undefined`) and `focusComposer`; wire the band's Ignore; give the footer's transport the close lines.                                                                                            |
| `composer/submit/native-chat-structured-composer-transport.ts:23-94`                           | Optional `handoffCloseLines` next to `addressReply` (`:26`).                                                                                                                                                                                    |
| `composer/submit/use-native-chat-structured-composer-send.ts:156-167`                          | Append the lines.                                                                                                                                                                                                                               |
| `handoff-cards/NativeChatHandoffCard.fixture.tsx`, `composer/ComposerSurroundings.fixture.tsx` | New props.                                                                                                                                                                                                                                      |
| `src/renderer/src/i18n/locales/*.json`                                                         | §7.                                                                                                                                                                                                                                             |
| `.claude/specs/handoff-cards.spec.md`                                                          | One pointer to this spec at each of its three criteria on the card's ✕, the `cardAction` close click and the band.                                                                                                                              |

Code read: every file in the table except the locale files other than `en.json`; also `handoff-cards/handoff-cards-store.ts`, `src/shared/handoff-cards/handoff-card-overlay.ts`, `native-chat-recent-mentions.ts`, `messages/rows/NativeChatAssistantMessageRow.tsx:85-165`, `session/structured/delivery/use-structured-agent-session-transcript-pending.ts`, `composer/NativeChatComposerPane.tsx:222-262`, `session/structured/use-structured-agent-session-transcript.ts:45-75`, `src/shared/native-chat/native-chat-types.ts:331-349`, `composer/reply/native-chat-reply-quote.ts:38-54`, and the plugin's `prompt.submit` handler in `~/.claude/local-plugins/handoffs-local/hooks/register.tsx`.

Blast radius (Q8): `foldReports` has one production caller, `handoff-card-replay.ts:75`; `replayCards` is used by `use-handoff-cards.ts` only. Both are covered by `handoff-card-model.test.ts`. Undelivered rows still fold every other report as today, so a card's own Send behaves as it does now. The composer send hook is used by every structured chat (`NativeChatComposerPane.tsx:232`) and is covered by `native-chat-reply-send.test.tsx` and `native-chat-reply-staged-send.test.tsx`; with no `handoffCloseLines` on the transport its behaviour is unchanged. `git grep "handoff.closeCard"` finds only `NativeChatHandoffCard.tsx:101-102`.

## 4. Change approach (design)

**One rule, mostly derived.** A card is hidden when either holds:

1. **Ignored here:** a saved ignore matches this chat, this card id and the block body last applied to the card. The card's status does not matter, so a `close:` from Claude does not bring it back.
2. **Dismissed in the transcript:** the last thing that closed the card was the person's `the person closed this card.` line.

Nothing tracks delivery. Each time a message is sent, a card is **owed** a line when it is ignored here, the transcript still shows it open, and no queued message that will go out by itself holds its line. A queued message counts when its state is `waiting` and it is not held as `paused`; returned and paused ones go out only if the person sends them again. A sent message shows as a transcript row before the host records it, so a second message sent straight after does not repeat the line.

The rule lives in one pure module, `handoff-card-ignore.ts`, which takes the replay, the saved ignores and the queue. The hook, the band and the send path all read it.

**Replay.** `appliedBody` maps a card id to the body of the last block that opened or rewrote it. A close-only block does not change it, nor does a repeated body, which the existing `seen` check skips (`handoff-card-replay.ts:90-96`). Using the newest placed block instead would hide a rewritten card when Claude quotes the old block. `dismissed` gains an id when a person row's fold closes it with the `closed` status. It loses the id when a later block or a `progress so far.` report opens the card, or a `marked done.` report closes it. A harness switch clears both, as it clears the cards (`:61-69`).

A person row that never reached Claude must not count as telling it. `replayInput` marks a row `undelivered` when the message has `unsent`, `uploadFailed`, `stoppedBeforeStart` or `awaitsRetry` (`native-chat-types.ts:342-351`). `uploadFailed` is set by `structured-agent-session-echo-rows.ts` from the pending send's `uploadState`; `awaitsRetry` is left alone because other readers act on it, and the replay skips closed lines in such rows. Other reports in them fold as today: skipping those too would reopen a card whose Send was rejected with the person's ticks already gone.

**Saved ignores.** `handoff-ignored-store.ts` follows `native-chat-recent-mentions.ts`: one localStorage key, `orca.nativeChat.ignoredHandoffs`, holding a list of `{ sessionId, cardId, body }`, newest first, capped at 100, with a `storage` listener for other windows and a memory fallback when storage is full or blocked. Adding re-reads storage, since no listener runs while no chat is mounted. Unreadable entries are dropped. Entries are not deleted on delivery, because the message can still come back; the cap clears them. An ignore that falls off the cap before Claude was told brings its card back.

**Ignore.** `ignore(cardId)` does nothing when the card is done, has a report out (`pending`) or is already hidden. Otherwise it saves the entry and deletes the card's overlay (AC-7). It never touches the transport, so `hold` does not apply.

**Sending the line.** The composer send hook puts the lines on right after the reply quote (`use-native-chat-structured-composer-send.ts:156-167`), under the same test that decides whether a message takes a reply: not a host command, not a picked mode skill, not a listed command. The quote goes before the text, so the lines stay last. One pure function first removes closed lines from the end of the text, then adds the owed ones that the text does not already hold as a line of their own. That covers Up-arrow recall, rewind and hand-back, which all put the old text back in the box, without changing any of them. The one exception is text that is nothing but closed lines, with nothing owed: it is sent as it is, because the person pressed Send on it.

The lines must come last: `foldReports` applies `- [x]` and `Decision:` lines after a report head to that card, so words after the line could tick its steps.

`closeLines` returns null, leaving the text untouched, in a chat whose active agent is not Claude, and while an older part of the history is shown (`session.returnToLive` is set): the loaded rows are then that part alone, and the lines go with the next message sent from the live chat. Only the footer's composer gets the lines. The queued-message editor keeps the plain transport (`NativeChatStructuredSession.tsx:358`), so an edit never adds one. `closeLines` uses `useLatestHandler`, so the footer's transport is rebuilt only when the transport changes.

**Band.** Ignore is a ghost `xs` button after Show and acts on `open[0]`. The card and the band share one button, `NativeChatHandoffIgnoreButton`. The next handoff slides into place and there is no undo, so a click with `event.detail > 1` does nothing. Enter acts on release, as Space does: keydown is prevented and arms the button, keyup acts if it is armed, and blur disarms it. A repeat never arms it (AC-8). Other keys pass through.

**Focus.** After an ignore that removes the button, the hook calls `focusComposer`, which the session passes in. When the band stays, its button keeps focus. Since Enter acts on release, no key repeat reaches the message box.

**Accepted behaviour.**

- A line in a message that is queued, or sent again from its queued card or by Retry, still closes the card if Claude rewrote it in the meantime. Today's X behaves the same way, and the person did ask to drop that handoff.
- Cards closed earlier with the X become hidden instead of showing Done.
- If the app restarts before Claude was told and the card's block is no longer in the loaded history, no line goes out until that part is loaded.
- A card Claude wrote without an `id:` is numbered from the loaded rows. If the number changes when older rows load, an ignore not yet delivered stops matching and the card returns.
- If Claude writes the identical block with the same id again after `/clear` or a harness switch, it stays hidden.
- If the person recalls an old message and types below its closed line, that line is sent as typed.
- A reply that held only the card keeps its row of message controls, and Copy still copies the block.

**Alternatives rejected.** Appending in the shared `transport.send` would also touch card reports, bot offers and declines. Tracking each message that carries a line, as replies do, needs custody and return handling that the derived rule avoids. Hiding from saved ignores alone would show the card as Done on another device or after the cap.

**Probe.** A throwaway model ran every sequence of up to 6 events on the real `replayCards`: ignore, send, recall and resend, reject, queue, deliver, return, rewrite, repeat, Claude closes, and opening older history. Over 247,477 steps, a hidden card came back only on a rewrite or when the only message closing a rewritten card was rejected; a rewrite always showed when it arrived; a line went out only when owed; a direct send while owed closed the card; and a rejected line was owed again. The one case that hides a card without a click is the queued line above (191 steps).

Dependencies (Q9): none new; no deprecated APIs.

## 5. Contracts / props / interfaces touched

- `HandoffReplay`: `dismissed: ReadonlySet<string>`, `appliedBody: ReadonlyMap<string, string>`.
- `foldReports` result: adds `closed: string[]`, the ids whose last status in the text is `the person closed this card.`
- `HandoffReplayMessage`: adds `undelivered?: boolean`. The closed `HandoffBlockRole`: adds `cardIds: string[]`.
- `handoff-card-ignore.ts`: `handoffIgnoreView(replay, ignores, waitingTexts)` returns `{ hidden(cardId), owed: string[] }`; `withHandoffCloseLines(text, owed)` returns the text to send.
- `HandoffCardClick`: loses `{ kind: 'close' }`.
- `HandoffCardsValue`: adds `hidden(cardId): boolean` and `ignore(cardId): void`.
- `useHandoffCards` result: adds `ignore` and `closeLines(): string[] | null`.
- `NativeChatHandoffCard`: adds `onIgnore(): void`. `NativeChatWaitingBand`: adds `onIgnore?(): void`; absent hides the button.
- `NativeChatStructuredComposerTransport`: adds optional `handoffCloseLines?(): string[] | null`.
- `NativeChatMessage` and `StructuredAgentSessionOptimisticMessage`: add optional `uploadFailed?: true` and `uploadState?: 'uploading' | 'failed'`.
- Report text (Contract B of `handoff-cards.spec.md`): wording unchanged. New: the closed line may follow other text in a person's message.
- localStorage key `orca.nativeChat.ignoredHandoffs`, as in §4.

## 6. Test plan (the test map)

Run with `pnpm test <file> --maxWorkers=2`. The first four are in `src/shared/handoff-cards/handoff-card-ignore.test.ts` and use the real `replayCards`.

- AC-4, AC-5, AC-10 → a cleared handoff comes back, or Claude is never told → "hidden and owed through a message's life" → a table of row lists with the expected hidden and owed values: ignored, nothing sent: hidden, owed; line in a waiting queued message: hidden, not owed; line in a returned or paused one: hidden, owed; line delivered: hidden without the saved ignore, not owed; line in an `undelivered` row: hidden, owed; a `marked done.` report in an `undelivered` row: done, as today; Claude's `close: a, b` before being told: hidden, not owed; `marked done.`: not hidden.
- AC-6 → a new request from Claude stays hidden, so the person never sees it → "a rewrite shows, a repeat does not" → ignore, then a new body: not hidden, open, not owed; ignore, new body, then the first body again: still not hidden; ignore, then the same body: hidden.
- AC-3, AC-7 → the person's own checklist ticks or decides the ignored card → "close lines go last" → `do this\n- [x] s1\nDecision: y` plus one owed line is exactly the text, a blank line, then the line; folded, the card is done with `s1` unticked and no pick.
- AC-4 → a recalled message closes a newer version of the card → "drops a closed line that is no longer owed" → text ending with the line and nothing owed loses it; with the line owed it holds it once; text with nothing but the line is unchanged.
- AC-3 → a command such as `/clear` is sent with extra text and stops being a command → `composer/submit/native-chat-reply-send.test.tsx`, "commands go without close lines" → with one line owed, an ordinary message is sent with the line, and a listed command is sent as typed.
- AC-5 → an ignored handoff comes back after a restart, or a corrupt list breaks the chat → `handoff-cards/handoff-ignored-store.test.ts`, "survives a reload and bad data" → a saved ignore is found after a fresh module load; invalid JSON reads as empty.
- AC-1, AC-2, AC-8, AC-9 → layout and focus faults: Ignore overlapping the status, a gap where the card was, focus lost, two cards cleared at once → advisory hidden-renderer run over CDP, once at the end: seeded chat with three open cards, narrow and wide panes; Ignore from the card and from the band, one while a turn runs; double-click and repeated Enter on the band leave the third card; after the last card `document.activeElement` is the message box.

## 7. i18n impact

Add `components.native-chat.handoff.ignore` ("Ignore") to `en.json` and remove `components.native-chat.handoff.closeCard`. Update the other catalogs with the repo's sync scripts (`sync:localization-catalog`, `sync:localization-runtime-catalog`). The line sent to Claude stays English, as in `handoff-cards.spec.md` §7.

## 8. Implementation model (complexity → tier)

- Estimated complexity: medium
- Proposed model/executor: Sonnet as coder: a well-specified change over about fifteen files with existing patterns to follow. Tester and reviewer on a different model (Opus), because the send hook serves every chat.
- Slices: in the implementation plan (`create-impl-plan`), written after acceptance.

## 9. Open questions / spec-blocking unknowns

None.

**Readiness (all five before the owner is asked to accept):**

- [x] Code read: the existing code was read, paths listed in §3
- [x] Scope: the spec covers one specific feature; a larger request is split into several specs
- [x] Test map: every §6 row names its AC and the failure it guards (XP-0002)
- [x] Buildable: the panel's verdict that the design is buildable: buildable (delta review by the state and send-path reviewer, 2026-12-22, after both reviewers returned the first draft as not buildable; its four last findings are folded in and were not reviewed again)
- [x] Open questions: zero

## 10. Out of scope / non-goals

- An undo, a list of ignored handoffs, or an "ignore all" button.
- Telling Claude at once, or waking it.
- Adding the line to messages sent any other way: another card's report, queued-message edits, bot replies, the terminal chat or the mobile app.
- Changes to the handoffs plugin or its pane.
