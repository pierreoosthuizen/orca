import type { AgentJournalTurnLifecycle } from '../../../../../shared/agent-session/journal/agent-journal-turn-lifecycle'

type TurnRecord = Pick<
  AgentJournalTurnLifecycle,
  'state' | 'outcome' | 'userItemId' | 'completedAt'
>

/** The chat's newest turn. */
export type AutoReadTurn = {
  itemId: string
  /** Host clock when the turn opened. */
  observedAt: number
  /** While it runs, the key its transcript rows carry. */
  liveKey: string | undefined
  turn: TurnRecord
}

export type AutoReadTracker = {
  live: { itemId: string; key: string | undefined } | null
  /** When the newest turn seen opened; a rewind or a stale read can bring back older ones. */
  newestObservedAt: number
}

export type AutoReadEnded = { key: string; completedAt: number | undefined }

/** The turn as one that ended with a reply. Its key only ever comes from the turn itself. */
function endedWithReply(
  itemId: string,
  liveKey: string | undefined,
  turn: TurnRecord | undefined
): AutoReadEnded | null {
  if (turn?.state !== 'completed' || (turn.outcome ?? 'success') !== 'success') {
    return null
  }
  return { key: liveKey ?? turn.userItemId ?? itemId, completedAt: turn.completedAt }
}

/**
 * Follows the newest turn and names the one that just ended with a reply.
 * The first call (no tracker) only sets the baseline, so an older reply is never named.
 */
export function trackAutoReadTurn(
  tracker: AutoReadTracker | null,
  newest: AutoReadTurn | null,
  turnRecord: (itemId: string) => TurnRecord | undefined
): { tracker: AutoReadTracker | null; ended: AutoReadEnded | null } {
  if (!newest) {
    return { tracker, ended: null }
  }
  const { itemId, observedAt, liveKey, turn } = newest
  const live = tracker?.live ?? null
  const sameTurn = live?.itemId === itemId
  const newestObservedAt = Math.max(observedAt, tracker?.newestObservedAt ?? observedAt)
  if (turn.state === 'running') {
    // A queued message can open the next turn in the same update that ended this one.
    const replaced = live !== null && !sameTurn
    return {
      tracker: {
        live: { itemId, key: liveKey ?? (sameTurn ? live.key : undefined) },
        newestObservedAt
      },
      ended: replaced ? endedWithReply(live.itemId, live.key, turnRecord(live.itemId)) : null
    }
  }
  const isNew = sameTurn || (tracker !== null && observedAt > tracker.newestObservedAt)
  return {
    tracker: { live: null, newestObservedAt },
    ended: isNew ? endedWithReply(itemId, sameTurn ? live.key : undefined, turn) : null
  }
}
