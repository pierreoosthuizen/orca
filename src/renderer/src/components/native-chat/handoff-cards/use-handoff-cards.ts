import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import {
  cardAction,
  type HandoffCardClick
} from '../../../../../shared/handoff-cards/handoff-card-model'
import {
  replayCards,
  type HandoffReplay,
  type HandoffReplayMessage
} from '../../../../../shared/handoff-cards/handoff-card-replay'
import { sameText, type HandoffCard } from '../../../../../shared/handoff-cards/handoff-card-parse'
import type {
  NativeChatMessage,
  NativeChatTextBlock
} from '../../../../../shared/native-chat/native-chat-types'
import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { nativeChatAgentRowWords } from '../messages/rows/native-chat-message-row-words'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'
import { completeNativeChatStructuredUserAction } from '../composer/submit/native-chat-structured-user-action'
import type { NativeChatMessageListHandle } from '../messages/actions/use-native-chat-reveal-latest'
import type { NativeChatFileLinkContext } from '../links/actions/native-chat-file-link-context'
import { motionSafeScrollBehavior } from '@/hooks/theme/usePrefersReducedMotion'
import type { HandoffCardsValue } from './handoff-cards-context'

type Overlay = { ticks: Record<string, boolean>; pick?: string | null }
type Pending = { text: string; baseline: number }
type SessionCards = {
  overlays: Map<string, Overlay>
  pending: Map<string, Pending>
}

// In memory only, per chat: unsent ticks are lost on restart by design; sent state comes from the transcript.
const sessions = new Map<string, SessionCards>()
const listeners = new Set<() => void>()

function sessionCards(sessionId: string): SessionCards {
  let state = sessions.get(sessionId)
  if (!state) {
    state = { overlays: new Map(), pending: new Map() }
    sessions.set(sessionId, state)
  }
  return state
}

// A fresh object per change is what subscribers compare.
function changed(sessionId: string): void {
  sessions.set(sessionId, { ...sessionCards(sessionId) })
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const stepKey = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim()

function overlayFrom(card: HandoffCard): Overlay {
  return {
    ticks: Object.fromEntries(card.steps.map((s) => [stepKey(s.text), s.isDone])),
    pick: card.pick
  }
}

/** Unsent clicks on top of the replayed card, kept across Claude's rewrites by step text. */
function withOverlay(card: HandoffCard, overlay: Overlay | undefined): HandoffCard {
  if (!overlay) {
    return card
  }
  const pick =
    overlay.pick !== undefined &&
    (overlay.pick === null || card.options.some((o) => sameText(o, overlay.pick ?? '')))
      ? overlay.pick
      : card.pick
  return {
    ...card,
    pick,
    steps: card.steps.map((s) => {
      const tick = overlay.ticks[stepKey(s.text)]
      return tick === undefined ? s : { ...s, isDone: tick }
    })
  }
}

type ReplayInput = HandoffReplayMessage & { harnessFrom?: string }

const inputs = new WeakMap<NativeChatMessage, ReplayInput>()

function replayInput(message: NativeChatMessage): ReplayInput {
  const cached = inputs.get(message)
  if (cached) {
    return cached
  }
  const harness = message.blocks.find(
    (block): block is NativeChatTextBlock =>
      block.type === 'text' && block.harnessSwitch !== undefined
  )?.harnessSwitch
  const input: ReplayInput = {
    id: message.id,
    role: message.role,
    text:
      message.role === 'assistant' || message.role === 'user'
        ? nativeChatAgentRowWords(message)
        : '',
    ...(message.agentId ? { agentId: message.agentId } : {}),
    ...(message.from ? { from: true } : {}),
    ...(message.asker ? { asker: true } : {}),
    ...(message.command ? { command: true } : {}),
    ...(harness ? { harnessTo: harness.toAgent, harnessFrom: harness.fromAgent } : {})
  }
  inputs.set(message, input)
  return input
}

/** Only these rows can change a card; the rest never re-run the replay. */
function canChangeCards(input: ReplayInput): boolean {
  return (
    input.harnessTo !== undefined ||
    (input.role === 'assistant' && input.text.includes('```handoff')) ||
    (input.role === 'user' && input.text.includes('Handoff '))
  )
}

function personTextCount(rows: readonly ReplayInput[], text: string): number {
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

function sameRows(a: readonly ReplayInput[], b: readonly ReplayInput[]): boolean {
  return a.length === b.length && a.every((row, index) => row === b[index])
}

type Replayed = { rows: ReplayInput[]; claude: boolean; replay: HandoffReplay }

export function useHandoffCards({
  enabled,
  sessionId,
  messages,
  agent,
  transport,
  isWorking,
  fileLinkContext,
  messageListRef,
  rootRef
}: {
  enabled: boolean
  sessionId: string
  messages: readonly NativeChatMessage[]
  agent: AgentType
  transport: NativeChatStructuredComposerTransport
  isWorking: boolean
  fileLinkContext: NativeChatFileLinkContext | null
  messageListRef: React.RefObject<NativeChatMessageListHandle | null>
  rootRef: React.RefObject<HTMLElement | null>
}): { value: HandoffCardsValue | null; open: HandoffCard[]; reveal: (cardId: string) => void } {
  const last = useRef<Replayed | null>(null)
  const replayed = useMemo((): Replayed | null => {
    if (!enabled) {
      return null
    }
    const rows = messages.map(replayInput).filter(canChangeCards)
    const firstSwitch = rows.find((row) => row.harnessFrom !== undefined)
    const claude = firstSwitch ? firstSwitch.harnessFrom === 'claude' : agent === 'claude'
    const previous = last.current
    if (previous && previous.claude === claude && sameRows(previous.rows, rows)) {
      return previous
    }
    const next = { rows, claude, replay: replayCards(rows, { claude }) }
    last.current = next
    return next
  }, [enabled, messages, agent])
  const cards = useSyncExternalStore(subscribe, () => sessionCards(sessionId))
  const followUp = transport.sendFollowUp
  // An alternate send flips the follow-up setting; a card send flips it only to reach the queue.
  const queueRequest =
    followUp?.action === 'steer' && followUp.offersChoice ? { alternate: true as const } : {}
  const onlySteers = isWorking && followUp?.action === 'steer' && !followUp.offersChoice
  const canSend = !onlySteers && !transport.sendOut && !transport.sendBlockedReason
  const latest = useRef({ replayed, transport, agent, canSend, queueRequest })
  latest.current = { replayed, transport, agent, canSend, queueRequest }

  useEffect(() => {
    if (!replayed) {
      return
    }
    const state = cards
    let landed = false
    for (const [cardId, pending] of state.pending) {
      if (personTextCount(replayed.rows, pending.text) > pending.baseline) {
        state.pending.delete(cardId)
        state.overlays.delete(cardId)
        landed = true
      }
    }
    if (landed) {
      changed(sessionId)
    }
  }, [replayed, sessionId, cards])

  const act = useCallback(
    (cardId: string, click: HandoffCardClick) => {
      const {
        replayed: current,
        transport: send,
        agent: sender,
        canSend: sendable
      } = latest.current
      const state = sessionCards(sessionId)
      const base = current?.replay.cards.find((c) => c.id === cardId)
      if (!current || !base || base.status === 'done' || state.pending.has(cardId)) {
        return
      }
      const out = cardAction(withOverlay(base, state.overlays.get(cardId)), click)
      if (out.send !== undefined && !sendable) {
        return
      }
      state.overlays.set(cardId, overlayFrom(out.card))
      if (out.send === undefined) {
        changed(sessionId)
        return
      }
      const text = out.send
      state.pending.set(cardId, { text, baseline: personTextCount(current.rows, text) })
      changed(sessionId)
      const fail = (): void => {
        if (state.pending.get(cardId)?.text === text) {
          state.pending.delete(cardId)
          changed(sessionId)
        }
      }
      let admission: ReturnType<NativeChatStructuredComposerTransport['send']>
      try {
        admission = send.send(text, [], {
          ...latest.current.queueRequest,
          callerKeepsText: true,
          onSettled: (outcome) => {
            if (outcome === 'returned' || outcome === 'dropped') {
              fail()
            }
          }
        })
      } catch {
        fail()
        return
      }
      if (admission === false) {
        fail()
        return
      }
      if (typeof admission === 'object') {
        void admission.then((ok) => (ok ? undefined : fail()), fail)
      }
      completeNativeChatStructuredUserAction(
        sender,
        send,
        admission === true ? send.onSubmitted : undefined
      )
    },
    [sessionId]
  )

  const replay = replayed?.replay
  const value = useMemo((): HandoffCardsValue | null => {
    if (!replay) {
      return null
    }
    const state = cards
    return {
      replay,
      cardFor: (cardId) => {
        const card = replay.cards.find((c) => c.id === cardId)
        return card && withOverlay(card, state.overlays.get(cardId))
      },
      pending: (cardId) => state.pending.has(cardId),
      act,
      canSend,
      fileLinkContext
    }
  }, [replay, cards, act, canSend, fileLinkContext])

  const open = useMemo(() => replay?.cards.filter((c) => c.status === 'open') ?? [], [replay])

  const reveal = useCallback(
    (cardId: string) => {
      const at = latest.current.replayed?.replay.interactive.get(cardId)
      if (!at) {
        return
      }
      const scrollToCard = (): boolean => {
        const card = rootRef.current?.querySelector<HTMLElement>(
          `[data-handoff-card="${CSS.escape(cardId)}"]`
        )
        if (!card) {
          return false
        }
        card.scrollIntoView({ block: 'nearest', behavior: motionSafeScrollBehavior() })
        card.focus({ preventScroll: true })
        return true
      }
      if (scrollToCard()) {
        return
      }
      // A windowed transcript draws the row first; its card may not render, so the row is the fallback.
      messageListRef.current?.revealFindRow(at.messageId)
      requestAnimationFrame(() => requestAnimationFrame(() => void scrollToCard()))
    },
    [messageListRef, rootRef]
  )

  return { value, open, reveal }
}
