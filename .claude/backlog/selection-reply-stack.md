---
id: POD-SELECTION-REPLY-STACK
status: backlog
raised: 2026-12-17
raised-by: Pierre
area: native chat (composer, transcript)
---

# Ask about highlighted text, and stack several quoted replies

## Requirement (Pierre, 2026-12-17)

Match the Claude Desktop behaviour: select text in a chat message, ask a question about it in a
popup, and send several of these quoted questions with the next message.

What Claude Desktop does (from Pierre's screenshots, 2026-12-17):

1. **Selection popup.** Selecting text in a transcript message opens a small popover next to the
   selection. It shows the selected text as a quote and has a "Reply to Claude" field with mic
   and send buttons.
2. **Quote chip in the composer.** Submitting the popover does not send right away. It adds a
   chip above the message box: the quoted text (truncated, in quotation marks), a "With reply"
   tag when a question was typed, and an X to remove it.
3. **Several chips.** Further selections add more chips, stacked in order. When the user sends,
   the agent gets every quote, each with its question, plus whatever the user typed in the
   message box, and works through them together.

## What Orca already has (checked 2026-12-17, merge `5cb7478aff3`)

- Reply to a whole message: `composer/reply/` (`native-chat-reply-context.ts`,
  `NativeChatReplyStrip.tsx`, `NativeChatReplyQuoteChip.tsx`). It holds **one** reply target per
  composer (`setNativeChatReplyTarget(scopeKey, …)`), and it targets a message, not a selection.
- Right-click "Quote" on a selection: `pane/actions/NativeChatContextMenuItems.tsx` (`onQuote`).
  It drops the quote into the composer text. It has no popover and no separate question.

## Gap to build

- A selection popover on transcript text, with the quote and a question field.
- A reply target that holds a list of `{ quote, sourceMessageId, question? }` instead of one
  target, rendered as stacked chips with remove buttons.
- A send format that sends every quote and question together with the typed message, in the
  order they were added.
- Restore paths: chips survive switching chats or reloading, as the current reply target does
  (`native-chat-reply-restore-paths.test.tsx`).

## Open questions (for the spec)

- Extend the existing reply target to a list, or build a separate store next to it?
- Popover only, or also a keyboard shortcut and a context-menu entry?
- Behaviour on mobile and with remote hosts (AGENTS.md "First Class Citizens").
- Should a quote point back to its source message (click a chip to scroll to it)?

Next step: `/create-dev-spec` from this note when Pierre schedules it.
