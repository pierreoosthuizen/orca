import type { HandoffOverlay } from '../../../../../shared/handoff-cards/handoff-card-overlay'
import type { HandoffReplayMessage } from '../../../../../shared/handoff-cards/handoff-card-replay'

export type ReplayInput = HandoffReplayMessage & { harnessFrom?: string }

/** A report out for a card: `queued` once seen in the queue, `goneAt` once it left the queue or went unconfirmed without landing. */
export type Pending = {
  text: string
  baseline: number
  queued?: boolean
  unconfirmed?: boolean
  goneAt?: number
}
export type SessionCards = {
  overlays: Map<string, HandoffOverlay>
  pending: Map<string, Pending>
}

// In memory only, per chat: unsent ticks are lost on restart by design; sent state comes from the transcript.
const sessions = new Map<string, SessionCards>()
const listeners = new Set<() => void>()

export function sessionCards(sessionId: string): SessionCards {
  let state = sessions.get(sessionId)
  if (!state) {
    state = { overlays: new Map(), pending: new Map() }
    sessions.set(sessionId, state)
  }
  return state
}

// A fresh object per change is what subscribers compare.
export function changed(sessionId: string): void {
  sessions.set(sessionId, { ...sessionCards(sessionId) })
  for (const listener of listeners) {
    listener()
  }
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// Long enough for a delivered message's transcript row to arrive after it leaves the queue.
const UNDELIVERED_GRACE_MS = 10_000

/** Ends a pending mark once its report lands, or once it left the queue (deleted, cleared) or went unconfirmed and never landed. */
export function reconcilePending(
  state: SessionCards,
  rows: readonly ReplayInput[],
  queued: ReadonlySet<string>,
  now: number
): { changed: boolean; nextCheck?: number } {
  let changed = false
  let nextCheck: number | undefined
  for (const [cardId, pending] of state.pending) {
    if (personTextCount(rows, pending.text) > pending.baseline) {
      state.pending.delete(cardId)
      state.overlays.delete(cardId)
      changed = true
    } else if (queued.has(pending.text)) {
      pending.queued = true
      pending.goneAt = undefined
    } else if (pending.queued || pending.unconfirmed) {
      pending.goneAt ??= now
      const due = pending.goneAt + UNDELIVERED_GRACE_MS
      if (now >= due) {
        // The ticks stay unsent on the card, so the person can send again.
        state.pending.delete(cardId)
        changed = true
      } else {
        nextCheck = Math.min(nextCheck ?? due, due)
      }
    }
  }
  return { changed, nextCheck }
}

/** How many plain person rows carry exactly this text. */
export function personTextCount(rows: readonly ReplayInput[], text: string): number {
  return rows.filter(
    (row) =>
      row.role === 'user' &&
      !row.from &&
      !row.asker &&
      !row.command &&
      row.agentId === undefined &&
      row.text.trim() === text
  ).length
}
