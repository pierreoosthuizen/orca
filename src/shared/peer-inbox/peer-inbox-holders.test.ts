import { describe, expect, it } from 'vitest'
import { holderPeersForSessions } from './peer-inbox-holders'

describe('holderPeersForSessions', () => {
  it('AC-1 AC-2 AC-8 matches any chat, lists each peer once, and returns none without a match', () => {
    const holders = [
      { peer: 'pod', orcaSessionId: 'a' },
      { peer: 'conduit', orcaSessionId: 'a' },
      { peer: 'forge', orcaSessionId: 'b' }
    ]
    expect(holderPeersForSessions(holders, ['a'])).toEqual(['conduit', 'pod'])
    expect(holderPeersForSessions(holders, ['x', 'b'])).toEqual(['forge'])
    expect(holderPeersForSessions(holders, ['x'])).toEqual([])
    expect(holderPeersForSessions(holders, [])).toEqual([])
  })
})
