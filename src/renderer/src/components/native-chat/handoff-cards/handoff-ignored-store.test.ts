// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'orca.nativeChat.ignoredHandoffs'
const entry = { sessionId: 's1', cardId: 'a', body: 'id: a' }
const load = () => {
  vi.resetModules()
  return import('./handoff-ignored-store')
}

describe('survives a reload and bad data', () => {
  beforeEach(() => localStorage.clear())

  it('finds a saved ignore after a fresh load', async () => {
    ;(await load()).addIgnoredHandoff(entry)
    expect((await load()).readIgnoredHandoffs()).toEqual([entry])
  })

  it('reads invalid JSON as empty and drops unreadable entries', async () => {
    localStorage.setItem(KEY, '{not json')
    expect((await load()).readIgnoredHandoffs()).toEqual([])
    localStorage.setItem(KEY, JSON.stringify([null, { sessionId: 's1' }, entry]))
    expect((await load()).readIgnoredHandoffs()).toEqual([entry])
  })
})
