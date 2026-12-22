// Ported from handoffs 1.2.1 (hooks/register.tsx), MIT License, Copyright (c) 2026 Ghost Hat Studio.
// foldReports follows the handoffs-local fork; cardAction is Orca's.
import {
  isCloseOnly,
  isEmptyBlock,
  sameText,
  titleFrom,
  type HandoffBlock,
  type HandoffCard,
  type HandoffReportHow,
  type HandoffStep
} from './handoff-card-parse'

/** One step of `apply`, also naming the card the block landed on. */
export function applyBlock(
  list: HandoffCard[],
  b: HandoffBlock,
  counter: number,
  now: number,
  root: string
): { cards: HandoffCard[]; next: number; cardId?: string; added?: HandoffCard } {
  if (isCloseOnly(b)) {
    return {
      cards: list.map((c) =>
        b.close.includes(c.id) ? { ...c, status: 'done' as const, isDirty: false } : c
      ),
      next: counter
    }
  }
  if (isEmptyBlock(b)) {
    return { cards: list, next: counter }
  }
  const same =
    b.id !== undefined
      ? list.find((c) => c.id === b.id)
      : b.title === undefined
        ? undefined
        : list.find((c) => c.status === 'open' && sameText(c.title, b.title ?? ''))
  if (same !== undefined) {
    const steps: HandoffStep[] = b.steps.map((st) => ({
      text: st.text,
      isDone: st.isDone || same.steps.some((old) => old.isDone && sameText(old.text, st.text))
    }))
    const changed: HandoffCard = {
      ...same,
      title: b.title !== undefined || b.need !== '' ? titleFrom(b) : same.title,
      need: b.need || same.need,
      why: b.why,
      steps,
      options: b.options,
      pick: same.pick !== null && b.options.includes(same.pick) ? same.pick : null,
      reviews: b.reviews,
      links: b.links,
      runs: b.runs,
      status: 'open'
    }
    return {
      cards: list.map((c) => (c.id === same.id ? changed : c)),
      next: counter,
      cardId: same.id
    }
  }
  let next = counter
  const id =
    b.id !== undefined && b.id !== '' && !list.some((c) => c.id === b.id) ? b.id : `h${next++}`
  const card: HandoffCard = {
    id,
    title: titleFrom(b),
    need: b.need,
    why: b.why,
    steps: b.steps,
    options: b.options,
    pick: null,
    reviews: b.reviews,
    links: b.links,
    runs: b.runs,
    root,
    status: 'open',
    createdAt: now,
    isDirty: false
  }
  return { cards: [...list, card], next, cardId: id, added: card }
}

/** Folds a reply's blocks into the cards: new requests, changes to open cards, closes. */
export function apply(
  list: HandoffCard[],
  blocks: HandoffBlock[],
  next: number,
  now: number,
  root: string
): { cards: HandoffCard[]; next: number; added: HandoffCard[] } {
  let cards = [...list]
  let counter = next
  const added: HandoffCard[] = []
  for (const b of blocks) {
    const step = applyBlock(cards, b, counter, now, root)
    cards = step.cards
    counter = step.next
    if (step.added) {
      added.push(step.added)
    }
  }
  return { cards, next: counter, added }
}

const CLOSED_HOW = 'the person closed this card.'

export const closedLine = (card: Pick<HandoffCard, 'id' | 'title'>): string =>
  `Handoff ${card.id} (${card.title}): ${CLOSED_HOW}`

/** What Claude is told about a card: its ticks and its pick. Protocol text, never translated. */
export function report(card: HandoffCard, how: HandoffReportHow): string {
  const head =
    how === 'done'
      ? `Handoff ${card.id} (${card.title}): marked done.`
      : how === 'closed'
        ? closedLine(card)
        : how === 'open'
          ? `Handoff ${card.id} (${card.title}) is still open.`
          : `Handoff ${card.id} (${card.title}): progress so far.`
  const lines = [head]
  if (how === 'open' && card.need !== '') {
    lines.push(`Needed: ${card.need}`)
  }
  for (const s of card.steps) {
    lines.push(`- [${s.isDone ? 'x' : ' '}] ${s.text}`)
  }
  if (card.options.length > 0) {
    lines.push(
      card.pick === null
        ? `Decision: not made yet (${card.options.join(' / ')}).`
        : `Decision: ${card.pick}`
    )
  }
  if (how === 'open' && card.reviews.length > 0) {
    lines.push(`To review: ${card.reviews.join(', ')}`)
  }
  if (how === 'open') {
    for (const l of card.links) {
      lines.push(`Link: ${l.label} | ${l.url}`)
    }
    for (const command of card.runs) {
      lines.push(`Run: ${command}`)
    }
  }

  return lines.join('\n')
}

const REPORT_HEAD =
  /^Handoff (\S+) \(.*\): (marked done\.|the person closed this card\.|progress so far\.)$/

export const isClosedLine = (line: string): boolean =>
  line.trim().match(REPORT_HEAD)?.[2] === CLOSED_HOW

/** Applies the reports in one person message: ticks, pick and open/done status. */
export function foldReports(
  list: HandoffCard[],
  text: string,
  options: { skipClosed?: boolean } = {}
): { cards: HandoffCard[]; changed: string[]; closed: string[] } {
  let cards = list
  const changed: string[] = []
  const closed = new Set<string>()
  let current: HandoffCard | undefined
  const put = (card: HandoffCard): void => {
    current = card
    cards = cards.map((c) => (c.id === card.id ? card : c))
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const head = line.match(REPORT_HEAD)
    if (head !== null) {
      const card = cards.find((c) => c.id === head[1])
      current = undefined
      if (card === undefined || (options.skipClosed && head[2] === CLOSED_HOW)) {
        continue
      }
      if (head[2] === CLOSED_HOW) {
        closed.add(card.id)
      } else {
        closed.delete(card.id)
      }
      put({ ...card, status: head[2] === 'progress so far.' ? 'open' : 'done', isDirty: false })
      if (!changed.includes(card.id)) {
        changed.push(card.id)
      }
      continue
    }
    if (current === undefined) {
      continue
    }
    const box = line.match(/^- \[([ xX])\] (.+)$/)
    if (box !== null) {
      const isDone = (box[1] ?? ' ').trim() !== ''
      const stepText = box[2] ?? ''
      if (current.steps.some((s) => sameText(s.text, stepText))) {
        put({
          ...current,
          steps: current.steps.map((s) => (sameText(s.text, stepText) ? { ...s, isDone } : s))
        })
      }
      continue
    }
    if (/^Decision: not made yet\b/.test(line)) {
      put({ ...current, pick: null })
      continue
    }
    const decision = line.match(/^Decision: (.+)$/)
    if (decision !== null) {
      const option = current.options.find((o) => sameText(o, decision[1] ?? ''))
      if (option !== undefined) {
        put({ ...current, pick: option })
      }
    }
  }

  return { cards, changed, closed: [...closed] }
}

/** Everything on the card is ticked and any choice made, so sending it finishes the card. */
export const isFinished = (card: HandoffCard): boolean =>
  card.steps.every((s) => s.isDone) && (card.options.length === 0 || card.pick !== null)

/** A choice-only card sends from its options; otherwise Send shows once something is ticked or picked. */
export const sendable = (card: HandoffCard): boolean => {
  if (card.options.length > 0 && card.steps.length === 0) {
    return false
  }
  if (card.steps.length === 0) {
    return true
  }

  return card.steps.some((s) => s.isDone) || card.pick !== null
}

export type HandoffCardClick =
  | { kind: 'tick'; index: number }
  | { kind: 'pick'; option: string }
  | { kind: 'send' }

/** The mod's click rules as a pure step: the next card, and the report to send if any. */
export function cardAction(
  card: HandoffCard,
  click: HandoffCardClick
): { card: HandoffCard; send?: string } {
  if (click.kind === 'tick') {
    return {
      card: {
        ...card,
        isDirty: true,
        steps: card.steps.map((x, j) => (j === click.index ? { ...x, isDone: !x.isDone } : x))
      }
    }
  }
  if (click.kind === 'pick') {
    if (card.steps.length === 0) {
      const picked = { ...card, pick: click.option }
      return {
        card: { ...picked, isDirty: false, status: 'done' },
        send: report(picked, 'done')
      }
    }
    return {
      card: { ...card, isDirty: true, pick: card.pick === click.option ? null : click.option }
    }
  }
  if (!sendable(card)) {
    return { card }
  }
  const finished = isFinished(card)
  return {
    card: { ...card, isDirty: false, status: finished ? 'done' : card.status },
    send: report(card, finished ? 'done' : 'progress')
  }
}
