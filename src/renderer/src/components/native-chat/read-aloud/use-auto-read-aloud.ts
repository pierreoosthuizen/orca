import { useEffect } from 'react'
import type { AgentSessionLatestTurn } from '../../../../../shared/agent-session/agent-session-wire'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { readAgentJournalTurn } from '../../../../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import type { NativeChatTranscriptSlot } from '../conversation/slots/native-chat-transcript-slots'
import { autoReadAloud, useAutoReadAloudOn, useAutoReadAloudWaitingKey } from './auto-read-aloud'

/** Leaving the chat (another tab, workspace or view, or closing it) turns its switch off. */
export function useAutoReadAloudUntilLeft(sessionId: string, isVisible: boolean): void {
  useEffect(() => {
    if (!isVisible) {
      return
    }
    return () => autoReadAloud.turnOff(sessionId)
  }, [sessionId, isVisible])
}

/** Reads each turn's final reply once its row settles. Returns the row to keep mounted for that, or -1. */
export function useAutoReadAloudReplies({
  sessionId,
  latestTurn,
  journalItems,
  liveTurnKey,
  slots,
  contentRef
}: {
  /** Null where nothing is read automatically, such as a subagent's sheet. */
  sessionId: string | null
  latestTurn: AgentSessionLatestTurn | null | undefined
  journalItems: readonly AgentJournalRenderItem[] | undefined
  liveTurnKey: string | undefined
  slots: readonly NativeChatTranscriptSlot[]
  contentRef: React.RefObject<HTMLElement | null>
}): number {
  const on = useAutoReadAloudOn(sessionId)
  const waitingKey = useAutoReadAloudWaitingKey(sessionId)

  useEffect(() => {
    if (!on || sessionId === null) {
      return
    }
    autoReadAloud.observeTurn(
      sessionId,
      latestTurn
        ? {
            itemId: latestTurn.itemId,
            observedAt: latestTurn.observedAt,
            liveKey: latestTurn.turn.state === 'running' ? liveTurnKey : undefined,
            turn: latestTurn.turn
          }
        : null,
      (itemId) => {
        const record = journalItems?.findLast((item) => item.itemId === itemId)
        return record ? (readAgentJournalTurn(record.body) ?? undefined) : undefined
      }
    )
  }, [on, sessionId, latestTurn, journalItems, liveTurnKey])

  const index =
    waitingKey === null
      ? -1
      : slots.findLastIndex(
          (slot) =>
            slot.kind === 'message' && slot.turnKey === waitingKey && slot.endsResponse === true
        )
  const slot = slots[index]
  const messageId = slot?.kind === 'message' ? slot.message.id : null

  useEffect(() => {
    const content = contentRef.current
    if (messageId === null || !content) {
      return
    }
    // The row names itself only once its turn is over; its last words may still be drawing then.
    const readWhenSettled = (): boolean => {
      const row = content.querySelector<HTMLElement>(
        `[data-native-chat-message-author="agent"][data-native-chat-message-id="${CSS.escape(messageId)}"]`
      )
      if (!row || row.querySelector('[data-native-chat-drawing], [data-word-group]')) {
        return false
      }
      autoReadAloud.read(messageId, row)
      return true
    }
    if (readWhenSettled()) {
      return
    }
    const observer = new MutationObserver(() => {
      if (readWhenSettled()) {
        observer.disconnect()
      }
    })
    observer.observe(content, {
      childList: true,
      subtree: true,
      attributeFilter: ['data-native-chat-message-id', 'data-native-chat-drawing']
    })
    return () => observer.disconnect()
  }, [messageId, contentRef])

  return index
}
