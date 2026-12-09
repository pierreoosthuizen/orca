/** A registered peer whose shared inbox is held by the Orca chat with `orcaSessionId`. */
export type PeerInboxHolder = {
  peer: string
  orcaSessionId: string
}

export type PeerInboxHoldersSnapshot = {
  holders: PeerInboxHolder[]
}

/** Peers holding an inbox in any of `sessionIds`, deduplicated and sorted. */
export function holderPeersForSessions(
  holders: readonly PeerInboxHolder[],
  sessionIds: readonly string[]
): string[] {
  if (holders.length === 0 || sessionIds.length === 0) {
    return []
  }
  const wanted = new Set(sessionIds)
  const peers = new Set<string>()
  for (const holder of holders) {
    if (wanted.has(holder.orcaSessionId)) {
      peers.add(holder.peer)
    }
  }
  return [...peers].sort()
}

export function sameHolders(a: readonly PeerInboxHolder[], b: readonly PeerInboxHolder[]): boolean {
  return (
    a.length === b.length &&
    a.every((holder, i) => holder.peer === b[i].peer && holder.orcaSessionId === b[i].orcaSessionId)
  )
}
