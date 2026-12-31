import { describe, expect, it } from 'vitest'
import { trackAutoReadTurn, type AutoReadTracker, type AutoReadTurn } from './auto-read-aloud-turns'

type State = AutoReadTurn['turn']
const running: State = { state: 'running' }
const done: State = { state: 'completed', outcome: 'success' }

const turn = (n: number, state: State): AutoReadTurn => ({
  itemId: `turn-${n}`,
  observedAt: n,
  liveKey: state.state === 'running' ? `user-${n}` : undefined,
  turn: { ...state, userItemId: `user-${n}` }
})

/** The turns named as ended, over a run of updates that starts when the switch is turned on. */
function named(updates: (AutoReadTurn | null)[], records: Record<string, State> = {}): string[] {
  let tracker: AutoReadTracker | null = null
  const keys: string[] = []
  for (const update of updates) {
    const next = trackAutoReadTurn(tracker, update, (id) => records[id])
    tracker = next.tracker
    if (next.ended) {
      keys.push(next.ended.key)
    }
  }
  return keys
}

// Naming the wrong turn speaks an old reply, which also sends its text to the speech provider.
describe('trackAutoReadTurn', () => {
  it('names each reply once, and never one from before the switch was on', () => {
    expect(named([turn(1, done), turn(1, done)])).toEqual([])
    expect(named([null, turn(1, done)])).toEqual([])
    expect(
      named([turn(1, done), turn(2, running), turn(2, done), turn(2, done), turn(3, done)])
    ).toEqual(['user-2', 'user-3'])
  })

  it('names a turn that was already running when the switch was turned on', () => {
    expect(named([turn(1, running), turn(1, done)])).toEqual(['user-1'])
  })

  it('names a turn whose end arrives together with the next turn opening', () => {
    const updates = [turn(1, running), turn(2, running)]
    expect(named(updates, { 'turn-1': { ...done, userItemId: 'user-1' } })).toEqual(['user-1'])
    expect(named(updates, { 'turn-1': { state: 'interrupted', outcome: 'superseded' } })).toEqual(
      []
    )
  })

  it('stays silent on a rewind to an older turn, and on stopped or failed turns', () => {
    expect(named([turn(5, done), turn(3, done), turn(5, done)])).toEqual([])
    expect(named([turn(1, running), turn(1, { state: 'interrupted' })])).toEqual([])
    expect(named([turn(1, running), turn(1, { state: 'completed', outcome: 'failure' })])).toEqual(
      []
    )
  })
})
