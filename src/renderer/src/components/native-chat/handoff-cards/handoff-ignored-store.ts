import { useSyncExternalStore } from 'react'
import type { HandoffIgnore } from '../../../../../shared/handoff-cards/handoff-card-ignore'

export type IgnoredHandoff = HandoffIgnore & { sessionId: string }

const STORAGE_KEY = 'orca.nativeChat.ignoredHandoffs'
const LIMIT = 100
const EMPTY: readonly IgnoredHandoff[] = []

let ignored: readonly IgnoredHandoff[] | null = null
const listeners = new Set<() => void>()

function isEntry(value: unknown): value is IgnoredHandoff {
  const entry = value as Partial<IgnoredHandoff> | null
  return (
    typeof entry?.sessionId === 'string' &&
    typeof entry.cardId === 'string' &&
    typeof entry.body === 'string'
  )
}

export function readIgnoredHandoffs(): readonly IgnoredHandoff[] {
  if (ignored) {
    return ignored
  }
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    ignored = Array.isArray(saved) ? saved.filter(isEntry).slice(0, LIMIT) : EMPTY
  } catch {
    ignored = EMPTY
  }
  return ignored
}

export function addIgnoredHandoff(entry: IgnoredHandoff): void {
  const others = readIgnoredHandoffs().filter(
    (e) => e.sessionId !== entry.sessionId || e.cardId !== entry.cardId || e.body !== entry.body
  )
  const next = [entry, ...others].slice(0, LIMIT)
  ignored = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: the ignore still holds until the app closes.
  }
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Another window's ignore lands in storage; re-read so this window's next one keeps it.
  const onStorage = (event: StorageEvent): void => {
    if (event.key === STORAGE_KEY) {
      ignored = null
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
