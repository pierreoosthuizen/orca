// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'
import { useHandoffCards } from './use-handoff-cards'

const LINE = 'Handoff a (Alpha): the person closed this card.'
const row = (
  id: string,
  role: 'assistant' | 'user',
  text: string,
  flags: Partial<NativeChatMessage> = {}
): NativeChatMessage => ({
  id,
  role,
  blocks: [{ type: 'text', text }],
  timestamp: 0,
  source: 'transcript',
  ...flags
})
const ASKED = row('a1', 'assistant', '```handoff\nid: a\ntitle: Alpha\nstep: s1\n```')

type Queued = Parameters<typeof useHandoffCards>[0]['queued']

const owedAfterIgnore = (sent: NativeChatMessage[], queued: Queued): string[] | null => {
  const base = {
    enabled: true,
    sessionId: 's1',
    agent: 'claude' as const,
    transport: {} as NativeChatStructuredComposerTransport,
    isWorking: false,
    fileLinkContext: null,
    messageListRef: { current: null },
    rootRef: { current: null },
    historyShown: false,
    focusComposer: vi.fn()
  }
  const { result, rerender } = renderHook(useHandoffCards, {
    initialProps: { ...base, messages: [ASKED], queued: [] as Queued }
  })
  act(() => result.current.ignore('a'))
  rerender({ ...base, messages: [ASKED, ...sent], queued })
  expect(result.current.open).toEqual([])
  return result.current.closeLines()
}

describe('what counts as telling Claude', () => {
  afterEach(cleanup)

  it.each([
    ['a queued message that will go out', [], [{ state: 'waiting', hold: 'turn' }], []],
    ['a paused one', [], [{ state: 'waiting', hold: 'paused' }], [LINE]],
    ['a returned one', [], [{ state: 'returned', hold: 'returned' }], [LINE]],
    ['a sent row', [{}], [], []],
    ['a rejected row', [{ unsent: true }], [], [LINE]],
    ['a row stopped before it started', [{ stoppedBeforeStart: true }], [], [LINE]],
    ['a row awaiting Retry', [{ awaitsRetry: true }], [], [LINE]]
  ] as const)('%s', (_name, sent, queued, owed) => {
    const text = `hi\n\n${LINE}`
    expect(
      owedAfterIgnore(
        sent.map((flags) => row('u1', 'user', text, flags)),
        queued.map((message) => ({ ...message, text }))
      )
    ).toEqual(owed)
  })
})
