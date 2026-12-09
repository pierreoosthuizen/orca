import { useSyncExternalStore } from 'react'
import {
  holderPeersForSessions,
  sameHolders,
  type PeerInboxHolder
} from '../../../../shared/peer-inbox/peer-inbox-holders'
import { subscribeRuntimeRpc } from '@/runtime/rpc/subscriptions/runtime-rpc-subscribe'

const EMPTY: readonly PeerInboxHolder[] = []
const RETRY_MS = 5000

let holders: readonly PeerInboxHolder[] = EMPTY
const listeners = new Set<() => void>()
let unsubscribe: (() => void) | null = null
let retry: ReturnType<typeof setTimeout> | null = null

function setHolders(next: readonly PeerInboxHolder[]): void {
  if (sameHolders(holders, next)) {
    return
  }
  holders = next
  listeners.forEach((listener) => listener())
}

function parseHolders(result: unknown): PeerInboxHolder[] | null {
  const list =
    typeof result === 'object' && result !== null && 'holders' in result ? result.holders : null
  if (!Array.isArray(list)) {
    return null
  }
  return list.flatMap((entry: unknown) =>
    typeof entry === 'object' &&
    entry !== null &&
    'peer' in entry &&
    'orcaSessionId' in entry &&
    typeof entry.peer === 'string' &&
    typeof entry.orcaSessionId === 'string'
      ? [{ peer: entry.peer, orcaSessionId: entry.orcaSessionId }]
      : []
  )
}

// Local host only; paired hosts are not followed yet.
function connect(): void {
  let lost = false
  const lose = (): void => {
    if (lost) {
      return
    }
    lost = true
    unsubscribe?.()
    unsubscribe = null
    setHolders(EMPTY)
    if (listeners.size > 0 && !retry) {
      retry = setTimeout(() => {
        retry = null
        if (listeners.size > 0 && !unsubscribe) {
          connect()
        }
      }, RETRY_MS)
    }
  }
  unsubscribe = () => {}
  subscribeRuntimeRpc({ kind: 'local' }, 'peerInbox.subscribe', null, {
    onEvent: (result) => {
      const next = parseHolders(result)
      if (!lost && next) {
        setHolders(next)
      }
    },
    onError: lose,
    onClose: lose
  })
    .then((subscription) => {
      if (lost || listeners.size === 0) {
        subscription.unsubscribe()
        return
      }
      unsubscribe = subscription.unsubscribe
    })
    .catch(lose)
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1 && !unsubscribe && !retry) {
    connect()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      unsubscribe?.()
      unsubscribe = null
      if (retry) {
        clearTimeout(retry)
        retry = null
      }
      setHolders(EMPTY)
    }
  }
}

/** Peers whose shared inbox is held by one of these chats; a stable string so unrelated tabs do not re-render. */
export function useInboxHolderPeers(sessionIds: readonly string[]): string {
  return useSyncExternalStore(
    subscribe,
    () => holderPeersForSessions(holders, sessionIds).join(', '),
    () => ''
  )
}
