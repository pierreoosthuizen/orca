// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NativeChatMessage } from '../../../../../shared/native-chat/native-chat-types'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'
import { useHandoffCards } from './use-handoff-cards'
import { structuredAgentSessionEchoRows } from '../../../../../shared/agent-session/view/structured-agent-session-echo-rows'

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

const NONE_QUEUED: Queued = []
const TRANSPORT: NativeChatStructuredComposerTransport = {
  capturePresentation: () => () => true,
  send: vi.fn(() => true),
  dispatchCommand: vi.fn(),
  optionsSurface: {
    getSnapshot: () => [],
    setOption: vi.fn(),
    invokeAction: vi.fn(),
    subscribe: () => () => {}
  },
  optionSnapshot: [],
  onError: vi.fn(),
  runtime: 'local',
  sessionId: 's1',
  runtimeEnvironmentId: null
}

const owedAfterIgnore = (sent: NativeChatMessage[], queued: Queued): string[] | null => {
  const base = {
    enabled: true,
    sessionId: 's1',
    agent: 'claude' as const,
    transport: TRANSPORT,
    isWorking: false,
    fileLinkContext: null,
    messageListRef: { current: null },
    rootRef: { current: null },
    historyShown: false,
    focusComposer: vi.fn()
  }
  const { result, rerender } = renderHook(useHandoffCards, {
    initialProps: { ...base, messages: [ASKED], queued: NONE_QUEUED }
  })
  act(() => result.current.ignore('a'))
  rerender({ ...base, messages: [ASKED, ...sent], queued })
  expect(result.current.open).toEqual([])
  return result.current.closeLines()
}

describe('what counts as telling Claude', () => {
  afterEach(cleanup)

  const text = `hi\n\n${LINE}`
  const sent = (flags: Partial<NativeChatMessage> = {}) => [row('u1', 'user', text, flags)]
  const echoed = (uploadState: 'uploading' | 'failed') =>
    structuredAgentSessionEchoRows(
      [
        {
          clientMessageId: 'u1',
          body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text }] },
          queuedAt: 1,
          phase: 'sending',
          uploadState
        }
      ],
      new Set(),
      new Map()
    )

  it.each([
    ['a queued message that will go out', [], [{ state: 'waiting', hold: 'turn' }], []],
    ['a paused one', [], [{ state: 'waiting', hold: 'paused' }], [LINE]],
    ['a returned one', [], [{ state: 'returned', hold: 'returned' }], [LINE]],
    ['a sent row', sent(), [], []],
    ['a rejected row', sent({ unsent: true }), [], [LINE]],
    ['a row stopped before it started', sent({ stoppedBeforeStart: true }), [], [LINE]],
    ['a row awaiting Retry', sent({ awaitsRetry: true }), [], [LINE]],
    ['a send still uploading', echoed('uploading'), [], []],
    ['a send whose upload failed', echoed('failed'), [], [LINE]]
  ] as const)('%s', (_name, rows, queued, owed) => {
    expect(
      owedAfterIgnore(
        [...rows],
        queued.map((message) => ({ ...message, text }))
      )
    ).toEqual(owed)
  })
})
