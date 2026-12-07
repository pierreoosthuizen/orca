import { HANDOFF_FENCE, isCloseOnly, parseBlock, type HandoffCard } from './handoff-card-parse'
import { applyBlock, foldReports } from './handoff-card-model'

export type HandoffBlockRole = { cardId: string; role: 'interactive' | 'pointer' | 'closed' }

/** One transcript row as the replay reads it; `text` is what the row renders as markdown. */
export type HandoffReplayMessage = {
  id: string
  role: 'user' | 'assistant' | 'tool' | 'reasoning' | 'system'
  text: string
  /** A subagent's row. */
  agentId?: string
  from?: boolean
  asker?: boolean
  command?: boolean
  /** A harness-switched divider: the agent the chat switched to. */
  harnessTo?: string
}

export type HandoffBlockAt = { messageId: string; startLine: number }

export type HandoffReplay = {
  cards: HandoffCard[]
  /** Where each card's newest block sits. */
  interactive: ReadonlyMap<string, HandoffBlockAt>
  roleAt: (messageId: string, startLine: number) => HandoffBlockRole | undefined
  /** By start line, else by the fence's body within the message. */
  roleOf: (
    messageId: string,
    startLine: number | undefined,
    body: string
  ) => HandoffBlockRole | undefined
}

const SEEN_CAP = 200

/** Closed fences in a markdown text, with each opening line (1-based). */
export function handoffFences(text: string): { body: string; startLine: number }[] {
  if (!text.includes('```handoff')) {
    return []
  }
  return [...text.matchAll(HANDOFF_FENCE)].map((m) => ({
    body: (m[1] ?? '').trim(),
    startLine: text.slice(0, m.index).split('\n').length
  }))
}

/** Rebuilds the cards from the transcript: blocks in assistant replies, reports in person messages. */
export function replayCards(
  messages: readonly HandoffReplayMessage[],
  options: { claude?: boolean } = {}
): HandoffReplay {
  let cards: HandoffCard[] = []
  let next = 1
  let seen: string[] = []
  let bodyCard = new Map<string, string>()
  let active = options.claude ?? true
  type Placed = HandoffBlockAt & { body: string; cardId: string; closed: boolean }
  let placed: Placed[] = []
  for (const message of messages) {
    if (message.harnessTo !== undefined) {
      cards = []
      next = 1
      seen = []
      bodyCard = new Map()
      placed = []
      active = message.harnessTo === 'claude'
      continue
    }
    if (!active || message.agentId !== undefined) {
      continue
    }
    if (message.role === 'user') {
      if (!message.from && !message.asker && !message.command) {
        cards = foldReports(cards, message.text).cards
      }
      continue
    }
    if (message.role !== 'assistant') {
      continue
    }
    const fences = handoffFences(message.text).filter((f) => f.body !== '')
    if (fences.length === 0) {
      continue
    }
    const done = new Set(seen)
    const fresh: string[] = []
    for (const fence of fences) {
      const at = { messageId: message.id, startLine: fence.startLine, body: fence.body }
      if (done.has(fence.body)) {
        const cardId = bodyCard.get(fence.body)
        if (cardId !== undefined) {
          placed.push({ ...at, cardId, closed: isCloseOnly(parseBlock(fence.body)) })
        }
        continue
      }
      fresh.push(fence.body)
      const block = parseBlock(fence.body)
      if (isCloseOnly(block)) {
        cards = applyBlock(cards, block, next, 0, '').cards
        const cardId = block.close.join(', ')
        bodyCard.set(fence.body, cardId)
        placed.push({ ...at, cardId, closed: true })
        continue
      }
      const step = applyBlock(cards, block, next, 0, '')
      cards = step.cards
      next = step.next
      if (step.cardId !== undefined) {
        bodyCard.set(fence.body, step.cardId)
        placed.push({ ...at, cardId: step.cardId, closed: false })
      }
    }
    seen = [...seen, ...fresh].slice(-SEEN_CAP)
  }
  const interactive = new Map<string, HandoffBlockAt>()
  for (const p of placed) {
    if (!p.closed) {
      interactive.set(p.cardId, { messageId: p.messageId, startLine: p.startLine })
    }
  }
  const roles = new Map<string, HandoffBlockRole>()
  const bodies = new Map<string, HandoffBlockRole>()
  for (const p of placed) {
    const newest = interactive.get(p.cardId)
    const role: HandoffBlockRole = {
      cardId: p.cardId,
      role: p.closed
        ? 'closed'
        : newest?.messageId === p.messageId && newest.startLine === p.startLine
          ? 'interactive'
          : 'pointer'
    }
    roles.set(`${p.messageId}\n${p.startLine}`, role)
    const bodyKey = `${p.messageId}\n${p.body}`
    if (!bodies.has(bodyKey)) {
      bodies.set(bodyKey, role)
    }
  }
  const roleAt = (messageId: string, startLine: number): HandoffBlockRole | undefined =>
    roles.get(`${messageId}\n${startLine}`)
  return {
    cards,
    interactive,
    roleAt,
    roleOf: (messageId, startLine, body) =>
      (startLine === undefined ? undefined : roleAt(messageId, startLine)) ??
      bodies.get(`${messageId}\n${body.trim()}`)
  }
}
