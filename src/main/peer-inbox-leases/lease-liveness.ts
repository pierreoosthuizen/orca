import { runProcess } from '@orca/process-host'

// Why: a reused pid starts after the lease was written; the writer's own clock is not exact.
const START_TOLERANCE_MS = 2000

export type PeerInboxLeaseOwner = { pid: number; startedAtMs: number }

/** Whether a pid's process started no later than the lease says (pid reuse starts a newer process). */
export function ownerStartedBeforeLease(
  owner: PeerInboxLeaseOwner,
  processStartMs: number
): boolean {
  return processStartMs <= owner.startedAtMs + START_TOLERANCE_MS
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM means the process exists under another user.
    return error instanceof Error && 'code' in error && error.code === 'EPERM'
  }
}

/** Seconds in a ps `etime` value, `[[dd-]hh:]mm:ss`; null when it is not one. */
export function parseElapsed(text: string): number | null {
  const match = /^(?:(?:(\d+)-)?(\d+):)?(\d+):(\d+)$/.exec(text)
  if (!match) {
    return null
  }
  const [, days = '0', hours = '0', minutes, seconds] = match
  return ((Number(days) * 24 + Number(hours)) * 60 + Number(minutes)) * 60 + Number(seconds)
}

/** Elapsed seconds per pid from one `ps` call; pids `ps` does not know are absent. */
async function elapsedSecondsByPid(pids: readonly number[]): Promise<Map<number, number>> {
  const elapsed = new Map<number, number>()
  try {
    // ps exits non-zero when some pid is gone yet still prints the rest.
    const { stdout } = await runProcess({
      program: 'ps',
      args: ['-o', 'pid=,etime=', '-p', pids.join(',')],
      timeoutMs: 5000
    })
    for (const line of stdout.split('\n')) {
      const [pidText, etime = ''] = line.trim().split(/\s+/)
      const pid = Number(pidText)
      const seconds = parseElapsed(etime)
      if (Number.isSafeInteger(pid) && seconds !== null) {
        elapsed.set(pid, seconds)
      }
    }
  } catch {
    // No answer means no owner is confirmed running.
  }
  return elapsed
}

/** The owners still running as the process that wrote their lease. */
export async function liveLeaseOwners<T extends PeerInboxLeaseOwner>(
  owners: readonly T[],
  now: number = Date.now()
): Promise<T[]> {
  const running = owners.filter((owner) => processExists(owner.pid))
  if (running.length === 0) {
    return []
  }
  const elapsed = await elapsedSecondsByPid(running.map((owner) => owner.pid))
  return running.filter((owner) => {
    const seconds = elapsed.get(owner.pid)
    return seconds !== undefined && ownerStartedBeforeLease(owner, now - seconds * 1000)
  })
}
