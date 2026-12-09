import { watch, type FSWatcher } from 'node:fs'
import { lstat, open, readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { sameHolders, type PeerInboxHolder } from '../../shared/peer-inbox/peer-inbox-holders'
import { liveLeaseOwners } from './lease-liveness'
import {
  MAX_LEASE_FILE_BYTES,
  parseLease,
  parseRegisteredPeers,
  type PeerInboxLease
} from './parse-lease'

const POLL_MS = 3000
const WATCH_DEBOUNCE_MS = 200
const LEASE_SUFFIX = '.owner.json'

type Listener = (holders: PeerInboxHolder[]) => void

function peersDir(): string {
  return join(homedir(), '.claude', 'peers')
}

/** Reads a regular file of at most MAX_LEASE_FILE_BYTES; anything else reads as null. Read-only. */
async function readSmallRegularFile(path: string): Promise<string | null> {
  try {
    const info = await lstat(path)
    if (!info.isFile() || info.size > MAX_LEASE_FILE_BYTES) {
      return null
    }
    const handle = await open(path, 'r')
    try {
      return (await handle.readFile({ encoding: 'utf8' })).slice(0, MAX_LEASE_FILE_BYTES)
    } finally {
      await handle.close()
    }
  } catch {
    return null
  }
}

/** Live holders of registered peers' inboxes, from the lease files Conduit writes. Never writes to the peers dir. */
export async function readPeerInboxHolders(): Promise<PeerInboxHolder[]> {
  const leasesDir = join(peersDir(), 'inbox-leases')
  let names: string[]
  try {
    names = await readdir(leasesDir)
  } catch {
    return []
  }
  const leaseNames = names.filter((name) => name.endsWith(LEASE_SUFFIX)).sort()
  if (leaseNames.length === 0) {
    return []
  }
  const registered = parseRegisteredPeers(
    await readFile(join(peersDir(), 'peers.json'), 'utf8').catch(() => '')
  )
  const leases: PeerInboxLease[] = []
  for (const name of leaseNames) {
    const text = await readSmallRegularFile(join(leasesDir, name))
    const lease = text === null ? null : parseLease(text)
    if (lease && registered.has(lease.peer)) {
      leases.push(lease)
    }
  }
  const live = await liveLeaseOwners(leases)
  return live
    .flatMap((lease) =>
      lease.orcaSessionId ? [{ peer: lease.peer, orcaSessionId: lease.orcaSessionId }] : []
    )
    .sort((a, b) => a.peer.localeCompare(b.peer) || a.orcaSessionId.localeCompare(b.orcaSessionId))
}

class PeerInboxLeaseService {
  private readonly listeners = new Set<Listener>()
  private holders: PeerInboxHolder[] = []
  private timer: NodeJS.Timeout | null = null
  private debounce: NodeJS.Timeout | null = null
  private watcher: FSWatcher | null = null
  private refreshing = false
  private again = false

  /** Calls `listener` with the current holders now and after each change; runs only while listened to. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    if (this.listeners.size === 1) {
      this.start()
    } else {
      listener(this.holders)
    }
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        this.stop()
      }
    }
  }

  private start(): void {
    if (process.platform === 'win32') {
      this.listeners.forEach((listener) => listener(this.holders))
      return
    }
    this.timer = setInterval(() => void this.refresh(), POLL_MS)
    this.timer.unref()
    void this.refresh(true)
  }

  private stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
    }
    if (this.debounce) {
      clearTimeout(this.debounce)
    }
    this.watcher?.close()
    this.timer = null
    this.debounce = null
    this.watcher = null
    this.holders = []
  }

  // Why: the watch dies with its directory and cannot start before it exists, so every poll re-arms it.
  private armWatcher(): void {
    if (this.watcher) {
      return
    }
    try {
      const watcher = watch(join(peersDir(), 'inbox-leases'), (_event, name) => {
        if (name && !String(name).endsWith(LEASE_SUFFIX)) {
          return
        }
        if (this.debounce) {
          clearTimeout(this.debounce)
        }
        this.debounce = setTimeout(() => void this.refresh(), WATCH_DEBOUNCE_MS)
      })
      watcher.on('error', () => {
        watcher.close()
        if (this.watcher === watcher) {
          this.watcher = null
        }
      })
      this.watcher = watcher
    } catch {
      this.watcher = null
    }
  }

  private async refresh(force = false): Promise<void> {
    if (this.refreshing) {
      this.again = true
      return
    }
    this.refreshing = true
    try {
      this.armWatcher()
      const next = await readPeerInboxHolders()
      if (this.listeners.size === 0) {
        return
      }
      if (force || !sameHolders(this.holders, next)) {
        this.holders = next
        for (const listener of this.listeners) {
          listener(next)
        }
      }
    } catch (error) {
      console.warn('[peer-inbox-leases] refresh failed:', error)
    } finally {
      this.refreshing = false
      if (this.again) {
        this.again = false
        void this.refresh()
      }
    }
  }
}

export const peerInboxLeaseService = new PeerInboxLeaseService()
