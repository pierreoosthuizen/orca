import { useSyncExternalStore } from 'react'
import type { HandoffIgnore } from '../../../../../shared/handoff-cards/handoff-card-ignore'

export type IgnoredHandoff = HandoffIgnore & { sessionId: string }

const STORAGE_KEY = 'orca.nativeChat.ignoredHandoffs'
const LIMIT = 100
const EMPTY: readonly IgnoredHandoff[] = []

let ignored: readonly IgnoredHandoff[] | null = null
let unsaved = false
const listeners = new Set<() => void>()

function isEntry(value: unknown): value is IgnoredHandoff {
  return (
    typeof value === 'object' &&
    value !== null &&
    'sessionId' in value &&
    typeof value.sessionId === 'string' &&
    'cardId' in value &&
    typeof value.cardId === 'string' &&
    'body' in value &&
    typeof value.body === 'string'
  )
}

function merged(entries: readonly IgnoredHandoff[]): readonly IgnoredHandoff[] {
  const byKey = new Map(entries.map((e) => [JSON.stringify([e.sessionId, e.cardId, e.body]), e]))
  return [...byKey.values()].slice(0, LIMIT)
}

/** Storage as it is now; what only this window holds is kept while storage cannot take it. */
function latest(): readonly IgnoredHandoff[] {
  const held = ignored ?? EMPTY
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    const rows = Array.isArray(saved) ? saved.filter(isEntry) : []
    return merged(unsaved ? [...held, ...rows] : rows)
  } catch {
    return held
  }
}

export function readIgnoredHandoffs(): readonly IgnoredHandoff[] {
  return (ignored ??= latest())
}

export function addIgnoredHandoff(entry: IgnoredHandoff): void {
  // Re-read: with no chat mounted, nothing has heard another window's writes.
  const next = merged([entry, ...latest()])
  ignored = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    unsaved = false
  } catch {
    // Storage full or blocked: the ignore still holds until the app closes.
    unsaved = true
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Another window's ignore lands in storage.
  const onStorage = (event: StorageEvent): void => {
    if (event.key === STORAGE_KEY) {
      ignored = latest()
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useIgnoredHandoffs(): readonly IgnoredHandoff[] {
  return useSyncExternalStore(subscribe, readIgnoredHandoffs, () => EMPTY)
}
