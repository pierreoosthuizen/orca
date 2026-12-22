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

// A killed holder leaves its lease file and no event, so its process is checked while a mark shows.
const LIVENESS_MS = 3000
const MAX_IDLE_MS = 30_000
const WATCH_DEBOUNCE_MS = 200
const LEASE_SUFFIX = '.owner.json'
const LEASES_DIR = 'inbox-leases'
const REGISTRY_FILE = 'peers.json'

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
  const leasesDir = join(peersDir(), LEASES_DIR)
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
    await readFile(join(peersDir(), REGISTRY_FILE), 'utf8').catch(() => '')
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

/** Null when the directory cannot be watched; `onLost` runs if a started watch fails. */
function watchDirectory(
  path: string,
  onEntry: (name: string | null) => void,
  onLost: () => void
): FSWatcher | null {
  try {
    const watcher = watch(path, (_event, name) => onEntry(name))
    watcher.on('error', () => {
      watcher.close()
      onLost()
    })
    return watcher
  } catch {
    return null
  }
}

class PeerInboxLeaseService {
  private readonly listeners = new Set<Listener>()
  private holders: PeerInboxHolder[] = []
  private timer: NodeJS.Timeout | null = null
  private idleMs = LIVENESS_MS
  private debounce: NodeJS.Timeout | null = null
  private watcher: FSWatcher | null = null
  private parentWatcher: FSWatcher | null = null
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
    void this.refresh(true)
  }

  private stop(): void {
    if (this.timer) {
      clearTimeout(this.timer)
    }
    if (this.debounce) {
      clearTimeout(this.debounce)
    }
    this.watcher?.close()
    this.parentWatcher?.close()
    this.timer = null
    this.debounce = null
    this.watcher = null
    this.parentWatcher = null
    this.idleMs = LIVENESS_MS
    this.holders = []
  }

  // With no holder to check, the watches report every change; this only covers one they miss.
  private scheduleNext(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.listeners.size === 0) {
      return
    }
    const delay = this.holders.length > 0 ? LIVENESS_MS : this.idleMs
    this.idleMs = this.holders.length > 0 ? LIVENESS_MS : Math.min(this.idleMs * 2, MAX_IDLE_MS)
    this.timer = setTimeout(() => void this.refresh(), delay)
    this.timer.unref()
  }

  private refreshSoon(): void {
    if (this.debounce) {
      clearTimeout(this.debounce)
    }
    this.debounce = setTimeout(() => void this.refresh(), WATCH_DEBOUNCE_MS)
  }

  // Why: a watch dies with its directory and cannot start before it exists, so every refresh re-arms both.
  private armWatchers(): void {
    this.parentWatcher ??= watchDirectory(
      peersDir(),
      (name) => {
        if (name === LEASES_DIR) {
          // The lease watch may belong to a directory since deleted.
          this.watcher?.close()
          this.watcher = null
          this.refreshSoon()
        } else if (name === null || name === REGISTRY_FILE) {
          this.refreshSoon()
        }
      },
      () => (this.parentWatcher = null)
    )
    this.watcher ??= watchDirectory(
      join(peersDir(), LEASES_DIR),
      (name) => {
        if (name === null || name.endsWith(LEASE_SUFFIX)) {
          this.refreshSoon()
        }
      },
      () => (this.watcher = null)
    )
  }

  private async refresh(force = false): Promise<void> {
    if (this.listeners.size === 0) {
      return
    }
    if (this.refreshing) {
      this.again = true
      return
    }
    this.refreshing = true
    try {
      this.armWatchers()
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
      } else {
        this.scheduleNext()
      }
    }
  }
}

export const peerInboxLeaseService = new PeerInboxLeaseService()
