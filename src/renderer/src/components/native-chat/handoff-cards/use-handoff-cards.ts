import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'
import {
  cardAction,
  type HandoffCardClick
} from '../../../../../shared/handoff-cards/handoff-card-model'
import {
  replayCards,
  type HandoffReplay
} from '../../../../../shared/handoff-cards/handoff-card-replay'
import type { HandoffCard } from '../../../../../shared/handoff-cards/handoff-card-parse'
import {
  handoffOverlay,
  withHandoffOverlay
} from '../../../../../shared/handoff-cards/handoff-card-overlay'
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
import type { HandoffCardsValue, HandoffSendHold } from './handoff-cards-context'
import {
  changed,
  personTextCount,
  reconcilePending,
  sessionCards,
  subscribe,
  type ReplayInput
} from './handoff-cards-store'
import { useHandoffIgnores, type HandoffQueuedMessage } from './use-handoff-ignores'

const revisionOf = (replay: HandoffReplay, cardId: string): string => {
  const at = replay.interactive.get(cardId)
  return at ? `${at.messageId}\n${at.startLine}` : ''
}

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
    ...(message.unsent || message.uploadFailed || message.stoppedBeforeStart || message.awaitsRetry
      ? { undelivered: true }
      : {}),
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

function sameRows(a: readonly ReplayInput[], b: readonly ReplayInput[]): boolean {
  return a.length === b.length && a.every((row, index) => row === b[index])
}

type Replayed = { rows: ReplayInput[]; claude: boolean; replay: HandoffReplay }

export function useHandoffCards({
  enabled,
  sessionId,
  messages,
  queued,
  agent,
  transport,
  isWorking,
  fileLinkContext,
  messageListRef,
  rootRef,
  historyShown,
  focusComposer
}: {
  enabled: boolean
  sessionId: string
  messages: readonly NativeChatMessage[]
  /** The chat's queued messages; a report that leaves them undelivered is no longer pending. */
  queued: readonly HandoffQueuedMessage[]
  agent: AgentType
  transport: NativeChatStructuredComposerTransport
  isWorking: boolean
  fileLinkContext: NativeChatFileLinkContext | null
  messageListRef: React.RefObject<NativeChatMessageListHandle | null>
  rootRef: React.RefObject<HTMLElement | null>
  historyShown: boolean
  focusComposer: () => void
}): {
  value: HandoffCardsValue | null
  open: HandoffCard[]
  reveal: (cardId: string) => void
  ignore: (cardId: string) => void
  closeLines: () => string[] | null
} {
  const rows = useMemo(
    () => (enabled ? messages.map(replayInput).filter(canChangeCards) : null),
    [enabled, messages]
  )
  const firstSwitch = rows?.find((row) => row.harnessFrom !== undefined)
  const claude = firstSwitch ? firstSwitch.harnessFrom === 'claude' : agent === 'claude'
  // Kept across renders so a reply that touches no handoff rows never re-runs the replay.
  const [kept, setKept] = useState<Replayed | null>(null)
  let replayed = rows ? kept : null
  if (rows && (!kept || kept.claude !== claude || !sameRows(kept.rows, rows))) {
    replayed = { rows, claude, replay: replayCards(rows, { claude }) }
    setKept(replayed)
  } else if (!rows && kept) {
    setKept(null)
  }
  const cards = useSyncExternalStore(subscribe, () => sessionCards(sessionId))
  const followUp = transport.sendFollowUp
  // An alternate send flips the follow-up setting; a card send flips it only to reach the queue.
  const queueRequest =
    followUp?.action === 'steer' && followUp.offersChoice ? { alternate: true as const } : {}
  const holdKind =
    isWorking && followUp?.action === 'steer' && !followUp.offersChoice
      ? 'working'
      : transport.sendBlockedReason
        ? 'blocked'
        : transport.sendOut
          ? 'busy'
          : null
  const blockedReason = transport.sendBlockedReason ?? ''
  const hold = useMemo(
    (): HandoffSendHold | null =>
      holdKind === 'blocked'
        ? { kind: 'blocked', reason: blockedReason }
        : holdKind === null
          ? null
          : { kind: holdKind },
    [holdKind, blockedReason]
  )
  const canSend = hold === null
  const queuedKey = queued.map((message) => message.text.trim()).join('\u0000')

  useEffect(() => {
    if (!replayed) {
      return
    }
    const queuedTexts = new Set(queuedKey === '' ? [] : queuedKey.split('\u0000'))
    const check = (): number | undefined => {
      const out = reconcilePending(cards, replayed.rows, queuedTexts, Date.now())
      if (out.changed) {
        changed(sessionId)
      }
      return out.nextCheck
    }
    const next = check()
    if (next === undefined) {
      return
    }
    const timer = window.setTimeout(check, Math.max(0, next - Date.now()))
    return () => window.clearTimeout(timer)
  }, [replayed, sessionId, cards, queuedKey])

  const act = useLatestHandler((cardId: string, click: HandoffCardClick) => {
    const current = replayed
    const send = transport
    const sender = agent
    const sendable = canSend
    const state = sessionCards(sessionId)
    const base = current?.replay.cards.find((c) => c.id === cardId)
    if (!current || !base || base.status === 'done' || state.pending.has(cardId)) {
      return
    }
    const revision = revisionOf(current.replay, cardId)
    const out = cardAction(withHandoffOverlay(base, state.overlays.get(cardId), revision), click)
    if (out.send !== undefined && !sendable) {
      return
    }
    const overlay = handoffOverlay(base, out.card, revision)
    if (overlay) {
      state.overlays.set(cardId, overlay)
    } else {
      state.overlays.delete(cardId)
    }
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
        ...queueRequest,
        callerKeepsText: true,
        onSettled: (outcome) => {
          if (outcome === 'returned' || outcome === 'dropped') {
            fail()
          } else if (outcome === 'unconfirmed') {
            const entry = state.pending.get(cardId)
            if (entry?.text === text) {
              entry.unconfirmed = true
              changed(sessionId)
            }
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
  })

  const replay = replayed?.replay
  const { hidden, ignore, closeLines } = useHandoffIgnores({
    sessionId,
    replay,
    queued,
    silent: historyShown || agent !== 'claude',
    focusComposer
  })
  const value = useMemo((): HandoffCardsValue | null => {
    if (!replay) {
      return null
    }
    const state = cards
    return {
      replay,
      cardFor: (cardId) => {
        const card = replay.cards.find((c) => c.id === cardId)
        return (
          card && withHandoffOverlay(card, state.overlays.get(cardId), revisionOf(replay, cardId))
        )
      },
      pending: (cardId) => state.pending.has(cardId),
      act,
      hidden,
      ignore,
      hold,
      fileLinkContext
    }
  }, [replay, cards, act, hidden, ignore, hold, fileLinkContext])

  const open = useMemo(
    () => replay?.cards.filter((c) => c.status === 'open' && !hidden(c.id)) ?? [],
    [replay, hidden]
  )

  const reveal = useLatestHandler((cardId: string) => {
    const at = replayed?.replay.interactive.get(cardId)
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
  })

  return { value, open, reveal, ignore, closeLines }
}
