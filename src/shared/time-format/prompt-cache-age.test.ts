import { describe, expect, it } from 'vitest'
import { promptCacheAgeDisplay } from './prompt-cache-age'

// AC-2 AC-3 AC-4 AC-7: band boundaries and the single floor shared by text and tone.
const HOUR = 3_600_000
const at = (min: number, sec: number): number => (min * 60 + sec) * 1000
const down = (elapsed: number, ttlMs = HOUR) =>
  promptCacheAgeDisplay({ anchorAt: 0, now: elapsed, ttlMs, direction: 'age-down' })

describe('promptCacheAgeDisplay', () => {
  it('bands at a 1 hour TTL', () => {
    expect(down(at(30, 59))).toEqual({ minutes: 30, tone: 'fresh' })
    expect(down(at(31, 0))).toEqual({ minutes: 29, tone: 'warm' })
    expect(down(at(50, 59))).toEqual({ minutes: 10, tone: 'warm' })
    expect(down(at(51, 0))).toEqual({ minutes: 9, tone: 'cold' })
    expect(down(at(59, 59))).toEqual({ minutes: 1, tone: 'cold' })
    expect(down(at(60, 0))).toEqual({ minutes: 0, tone: 'expired' })
  })

  it('counting up and down add to the TTL', () => {
    const up = promptCacheAgeDisplay({
      anchorAt: 0,
      now: at(42, 30),
      ttlMs: HOUR,
      direction: 'age-up'
    })
    expect(up).toEqual({ minutes: 42, tone: 'warm' })
    expect(up.minutes + down(at(42, 30)).minutes).toBe(60)
  })

  it('scales the bands to a 5 minute TTL', () => {
    expect(down(at(2, 0), 300_000)).toEqual({ minutes: 3, tone: 'fresh' })
    expect(down(at(3, 0), 300_000)).toEqual({ minutes: 2, tone: 'warm' })
    expect(down(at(4, 0), 300_000)).toEqual({ minutes: 1, tone: 'warm' })
  })
})
