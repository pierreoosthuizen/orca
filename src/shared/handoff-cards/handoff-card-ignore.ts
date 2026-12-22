import { closedLine, isClosedLine } from './handoff-card-model'
import type { HandoffReplay } from './handoff-card-replay'

/** A card the person ignored, at the block body it had then. */
export type HandoffIgnore = { cardId: string; body: string }

export type HandoffIgnoreView = {
  hidden: (cardId: string) => boolean
  /** The closed lines Claude still has to be told. */
  owed: string[]
}

/** `waitingTexts` are the queued messages that will still go out by themselves. */
export function handoffIgnoreView(
  replay: Pick<HandoffReplay, 'cards' | 'dismissed' | 'appliedBody'>,
  ignores: readonly HandoffIgnore[],
  waitingTexts: readonly string[]
): HandoffIgnoreView {
  const ignored = (cardId: string): boolean =>
    ignores.some((i) => i.cardId === cardId && i.body === replay.appliedBody.get(cardId))
  const queued = new Set(waitingTexts.flatMap((text) => text.split('\n').map((l) => l.trim())))
  return {
    hidden: (cardId) => replay.dismissed.has(cardId) || ignored(cardId),
    owed: replay.cards
      .filter((card) => card.status === 'open' && ignored(card.id))
      .map(closedLine)
      .filter((line) => !queued.has(line.trim()))
  }
}

/** Replaces the closed lines ending a message with the ones still owed. */
export function withHandoffCloseLines(text: string, owed: readonly string[]): string {
  const lines = text.split('\n')
  let end = lines.length
  let trailing = false
  while (end > 0) {
    const line = lines[end - 1] ?? ''
    if (isClosedLine(line)) {
      trailing = true
    } else if (line.trim() !== '') {
      break
    }
    end -= 1
  }
  const kept = trailing ? lines.slice(0, end).join('\n') : text
  // Nothing but closed lines and nothing owed: the person pressed Send on exactly this.
  if (owed.length === 0) {
    return trailing && kept !== '' ? kept : text
  }
  const held = new Set(kept.split('\n').map((l) => l.trim()))
  const added = owed.filter((line) => !held.has(line.trim()))
  if (added.length === 0) {
    return kept
  }
  const words = kept.trimEnd()
  return words === '' ? added.join('\n') : `${words}\n\n${added.join('\n')}`
}
