import { describe, expect, it } from 'vitest'
import { foldReports } from './handoff-card-model'
import { handoffIgnoreView, withHandoffCloseLines, type HandoffIgnore } from './handoff-card-ignore'
import { replayCards, type HandoffReplayMessage } from './handoff-card-replay'

const BODY = 'id: a\ntitle: Alpha\nstep: s1\ndecide: y | n'
const REWRITE = 'id: a\ntitle: Alpha\nstep: s2'
const LINE = 'Handoff a (Alpha): the person closed this card.'
const DONE = 'Handoff a (Alpha): marked done.'
const IGNORE: HandoffIgnore[] = [{ cardId: 'a', body: BODY }]

const assistant = (id: string, body: string): HandoffReplayMessage => ({
  id,
  role: 'assistant',
  text: `\`\`\`handoff\n${body}\n\`\`\``
})
const person = (id: string, text: string, undelivered?: true): HandoffReplayMessage => ({
  id,
  role: 'user',
  text,
  ...(undelivered ? { undelivered } : {})
})

const read = (
  rows: HandoffReplayMessage[],
  ignores: HandoffIgnore[] = IGNORE,
  waiting: string[] = []
) => {
  const replay = replayCards(rows)
  const view = handoffIgnoreView(replay, ignores, waiting)
  return { status: replay.cards[0]?.status, hidden: view.hidden('a'), owed: view.owed }
}

describe('hidden and owed through a message’s life', () => {
  const asked = assistant('a1', BODY)

  it.each([
    ['ignored, nothing sent', [asked], IGNORE, [], 'open', true, [LINE]],
    ['in a waiting queued message', [asked], IGNORE, [`hi\n\n${LINE}`], 'open', true, []],
    // A returned or paused message is left out of the waiting texts.
    ['only in a returned or paused message', [asked], IGNORE, [], 'open', true, [LINE]],
    ['delivered', [asked, person('u1', `hi\n\n${LINE}`)], [], [], 'done', true, []],
    [
      'in a row that never landed',
      [asked, person('u1', LINE, true)],
      IGNORE,
      [],
      'open',
      true,
      [LINE]
    ],
    [
      'done in a row that never landed',
      [asked, person('u1', DONE, true)],
      [],
      [],
      'done',
      false,
      []
    ],
    [
      'closed by Claude first',
      [asked, assistant('a2', 'close: a, b')],
      IGNORE,
      [],
      'done',
      true,
      []
    ],
    ['marked done', [asked, person('u1', DONE)], [], [], 'done', false, []]
  ] as const)('%s', (_name, rows, ignores, waiting, status, hidden, owed) => {
    expect(read([...rows], [...ignores], [...waiting])).toEqual({ status, hidden, owed })
  })
})

describe('a rewrite shows, a repeat does not', () => {
  it('opens a new body, stays open on the old one again, and keeps the same one hidden', () => {
    const first = assistant('a1', BODY)
    const second = assistant('a2', REWRITE)
    const shown = { status: 'open', hidden: false, owed: [] }
    expect(read([first, second])).toEqual(shown)
    expect(read([first, second, assistant('a3', BODY)])).toEqual(shown)
    expect(read([first, assistant('a3', BODY)])).toMatchObject({ hidden: true })
  })

  it('reopens a card whose closed line was delivered', () => {
    const rows = [assistant('a1', BODY), person('u1', LINE), assistant('a2', REWRITE)]
    expect(read(rows)).toEqual({ status: 'open', hidden: false, owed: [] })
  })
})

describe('close lines go last', () => {
  it('leaves the person’s checklist off the ignored card', () => {
    const typed = 'do this\n- [x] s1\nDecision: y'
    const sent = withHandoffCloseLines(typed, [LINE])
    expect(sent).toBe(`${typed}\n\n${LINE}`)
    const card = foldReports(replayCards([assistant('a1', BODY)]).cards, sent).cards[0]
    expect(card).toMatchObject({
      status: 'done',
      pick: null,
      steps: [{ text: 's1', isDone: false }]
    })
  })
})

describe('drops a closed line that is no longer owed', () => {
  it('removes it, holds an owed one once, and keeps a message that is only the line', () => {
    const recalled = `hi\n\n${LINE}`
    expect(withHandoffCloseLines(recalled, [])).toBe('hi')
    expect(withHandoffCloseLines(recalled, [LINE])).toBe(recalled)
    expect(withHandoffCloseLines(LINE, [])).toBe(LINE)
    expect(withHandoffCloseLines('hi\n\n', [])).toBe('hi\n\n')
  })
})
