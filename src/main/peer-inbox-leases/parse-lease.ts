export const MAX_LEASE_FILE_BYTES = 4096

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export type PeerInboxLease = {
  peer: string
  pid: number
  startedAtMs: number
  orcaSessionId: string | null
}

/** Reads one lease file's text; unknown fields are ignored and anything malformed returns null. */
export function parseLease(text: string): PeerInboxLease | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isRecord(value)) {
    return null
  }
  const { peer, pid, started_at: startedAt, orca_session_id: sessionId } = value
  if (typeof peer !== 'string' || peer === '') {
    return null
  }
  // Why: kill(0, 0) and kill(-1, 0) address process groups, so only a real pid may reach liveness.
  if (typeof pid !== 'number' || !Number.isSafeInteger(pid) || pid <= 1) {
    return null
  }
  const startedAtMs = typeof startedAt === 'string' ? Date.parse(startedAt) : Number.NaN
  if (!Number.isFinite(startedAtMs)) {
    return null
  }
  return {
    peer,
    pid,
    startedAtMs,
    orcaSessionId: typeof sessionId === 'string' && sessionId !== '' ? sessionId : null
  }
}

/** `session_name` of every peer in a peers.json document (`peers` is a list of objects). */
export function parseRegisteredPeers(text: string): Set<string> {
  const names = new Set<string>()
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return names
  }
  const peers = isRecord(value) ? value.peers : undefined
  if (!Array.isArray(peers)) {
    return names
  }
  for (const entry of peers) {
    const name = isRecord(entry) ? entry.session_name : undefined
    if (typeof name === 'string' && name !== '') {
      names.add(name)
    }
  }
  return names
}
