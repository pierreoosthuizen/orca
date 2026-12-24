import { spawn } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { liveLeaseOwners, parseElapsed } from './lease-liveness'

describe.skipIf(process.platform === 'win32')('liveLeaseOwners', () => {
  it('AC-4 keeps a running owner and drops reused, exited and unsafe pids', async () => {
    const child = spawn('sleep', ['30'], { stdio: 'ignore' })
    const exited = spawn('true', [], { stdio: 'ignore' })
    await new Promise((resolve) => exited.on('exit', resolve))
    try {
      // ast-grep-ignore: test-no-wall-clock -- compared with the start time ps reports for a real process
      const now = Date.now()
      const live = { pid: child.pid!, startedAtMs: now }
      const reused = { pid: child.pid!, startedAtMs: now - 3_600_000 }
      const gone = { pid: exited.pid!, startedAtMs: now }
      expect(await liveLeaseOwners([live, reused, gone, { pid: 0, startedAtMs: now }])).toEqual([
        live
      ])
    } finally {
      child.kill()
    }
  })
})

describe('parseElapsed', () => {
  it('reads every ps etime form', () => {
    expect(parseElapsed('00:07')).toBe(7)
    expect(parseElapsed('03:20')).toBe(200)
    expect(parseElapsed('01:03:20')).toBe(3800)
    expect(parseElapsed('2-01:03:20')).toBe(2 * 86400 + 3800)
    expect(parseElapsed('garbage')).toBeNull()
  })
})
