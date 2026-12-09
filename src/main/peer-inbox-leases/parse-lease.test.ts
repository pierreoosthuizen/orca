import { describe, expect, it } from 'vitest'
import { parseLease, parseRegisteredPeers } from './parse-lease'

const lease = (over: Record<string, unknown>): string =>
  JSON.stringify({
    pid: 4242,
    peer: 'conduit',
    cwd: '/x',
    orca_session_id: 'bf04b393-55cc-42fb-b2d8-b818a3104d06',
    started_at: '2026-12-09T08:31:02.260Z',
    ...over
  })

describe('parseLease', () => {
  it('AC-5 accepts extra fields and a missing session id, and rejects everything unsafe', () => {
    expect(parseLease(lease({ extra: 1, tmux_pane: '%1' }))).toEqual({
      peer: 'conduit',
      pid: 4242,
      startedAtMs: Date.parse('2026-12-09T08:31:02.260Z'),
      orcaSessionId: 'bf04b393-55cc-42fb-b2d8-b818a3104d06'
    })
    expect(parseLease(lease({ orca_session_id: undefined }))?.orcaSessionId).toBeNull()
    for (const bad of [
      lease({ pid: 0 }),
      lease({ pid: 1 }),
      lease({ pid: -1 }),
      lease({ pid: 1.5 }),
      lease({ pid: '4242' }),
      lease({ peer: '' }),
      lease({ started_at: 'not a date' }),
      '{"pid": 4242, "peer": "con',
      '[]',
      'null'
    ]) {
      expect(parseLease(bad)).toBeNull()
    }
  })
})

describe('parseRegisteredPeers', () => {
  it('AC-4 reads session_name from the peers list, the real peers.json shape', () => {
    const text = JSON.stringify({
      peers: [{ session_name: 'conduit', alias: 'c' }, { session_name: 'pod' }, { alias: 'x' }]
    })
    expect([...parseRegisteredPeers(text)].sort()).toEqual(['conduit', 'pod'])
    expect(parseRegisteredPeers(JSON.stringify({ peers: { conduit: {} } })).size).toBe(0)
    expect(parseRegisteredPeers('garbage').size).toBe(0)
  })
})
