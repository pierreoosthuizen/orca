import { useLayoutEffect, useMemo, useRef } from 'react'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { handoffIgnoreView } from '../../../../../shared/handoff-cards/handoff-card-ignore'
import type { HandoffReplay } from '../../../../../shared/handoff-cards/handoff-card-replay'
import type { QueuedMessageCard } from '../../../../../shared/agent-session/view/structured-agent-session-queued-cards'
import { changed, sessionCards } from './handoff-cards-store'
import { addIgnoredHandoff, useIgnoredHandoffs } from './handoff-ignored-store'

export type HandoffQueuedMessage = Pick<QueuedMessageCard, 'text' | 'state' | 'hold'>

/** Which cards are hidden, what Claude is still owed, and the Ignore click. */
export function useHandoffIgnores({
  sessionId,
  replay,
  queued,
  historyShown,
  focusComposer
}: {
  sessionId: string
  replay: HandoffReplay | undefined
  queued: readonly HandoffQueuedMessage[]
  /** An older part of the history is loaded alone, so what is owed cannot be told. */
  historyShown: boolean
  focusComposer: () => void
}): {
  hidden: (cardId: string) => boolean
  ignore: (cardId: string) => void
  closeLines: () => string[] | null
} {
  const ignores = useIgnoredHandoffs()
  const waitingKey = queued
    .filter((message) => message.state === 'waiting' && message.hold !== 'paused')
    .map((message) => message.text)
    .join('\u0000')
  const view = useMemo(
    () =>
      replay &&
      handoffIgnoreView(
        replay,
        ignores.filter((entry) => entry.sessionId === sessionId),
        waitingKey.split('\u0000')
      ),
    [replay, ignores, sessionId, waitingKey]
  )
  const hidden = useMemo(() => (cardId: string) => view?.hidden(cardId) ?? false, [view])

  const focused = useRef<Element | null>(null)
  // After the commit: focus moves only if the ignore removed the control that held it.
  useLayoutEffect(() => {
    const control = focused.current
    focused.current = null
    if (control && !control.isConnected) {
      focusComposer()
    }
  }, [ignores, focusComposer])

  const ignore = useLatestHandler((cardId: string) => {
    const card = replay?.cards.find((c) => c.id === cardId)
    const body = replay?.appliedBody.get(cardId)
    const state = sessionCards(sessionId)
    if (card?.status !== 'open' || body === undefined || hidden(cardId)) {
      return
    }
    if (state.pending.has(cardId)) {
      return
    }
    focused.current = document.activeElement
    addIgnoredHandoff({ sessionId, cardId, body })
    state.overlays.delete(cardId)
    changed(sessionId)
  })
  const closeLines = useLatestHandler(() => (!view || historyShown ? null : view.owed))

  return { hidden, ignore, closeLines }
}
