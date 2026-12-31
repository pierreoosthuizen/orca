import { createContext, useSyncExternalStore } from 'react'
import { onWindowActiveChange, readWindowActive } from '@/lib/window-activity/use-window-active'
import { trackAutoReadTurn, type AutoReadTracker, type AutoReadTurn } from './auto-read-aloud-turns'
import { readAloudPlayer } from './read-aloud-player'

// A reply that never settles (nothing to say, folded away) stops being waited for.
const REPLY_WAIT_MS = 30_000

/** The chat whose replies the composer's switch reads; null where none are, such as a group room. */
export const AutoReadAloudSessionContext = createContext<string | null>(null)

// Never saved: the switch belongs to the one chat being looked at.
let onSessionId: string | null = null
let tracker: AutoReadTracker | null = null
let waitingKey: string | null = null
let focusedSince = 0
// The turn seen running since Orca last gained focus.
let watchedItemId: string | null = null
let waitTimer: ReturnType<typeof setTimeout> | undefined
let stopFocusWatch: (() => void) | null = null
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function setWaiting(key: string | null): void {
  clearTimeout(waitTimer)
  waitingKey = key
  if (key !== null) {
    waitTimer = setTimeout(() => {
      setWaiting(null)
      notify()
    }, REPLY_WAIT_MS)
  }
}

function silence(): void {
  setWaiting(null)
  readAloudPlayer.stopAutomatic()
}

function turnOn(sessionId: string): void {
  silence()
  onSessionId = sessionId
  tracker = null
  focusedSince = 0
  watchedItemId = null
  stopFocusWatch ??= onWindowActiveChange(() => {
    if (readWindowActive() === true) {
      focusedSince = Date.now()
      watchedItemId = null
    } else {
      silence()
      notify()
    }
  })
  notify()
}

/** Turns the switch off if it is on in this chat; other chats are left alone. */
function turnOff(sessionId: string): void {
  if (onSessionId !== sessionId) {
    return
  }
  onSessionId = null
  tracker = null
  stopFocusWatch?.()
  stopFocusWatch = null
  silence()
  notify()
}

function observeTurn(
  sessionId: string,
  newest: AutoReadTurn | null,
  turnRecord: (itemId: string) => AutoReadTurn['turn'] | undefined
): void {
  if (onSessionId !== sessionId) {
    return
  }
  const watched = tracker?.live != null && tracker.live.itemId === watchedItemId
  const next = trackAutoReadTurn(tracker, newest, turnRecord)
  tracker = next.tracker
  if (newest?.turn.state === 'running') {
    watchedItemId = newest.itemId
  }
  // A turn that ended while Orca was unfocused stays silent, also when news of it comes later. The
  // host's clock can differ from this one, so it only decides for a turn not watched since.
  const { ended } = next
  if (
    ended &&
    readWindowActive() === true &&
    (watched || (ended.completedAt ?? Infinity) >= focusedSince)
  ) {
    setWaiting(ended.key)
    notify()
  }
}

function read(messageId: string, row: HTMLElement): void {
  setWaiting(null)
  readAloudPlayer.startAutomatic(messageId, row)
  notify()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const autoReadAloud = { turnOn, turnOff, observeTurn, read }

export function useAutoReadAloudOn(sessionId: string | null | undefined): boolean {
  return useSyncExternalStore(subscribe, () => sessionId != null && onSessionId === sessionId)
}

/** The turn whose reply is about to be read in this chat. */
export function useAutoReadAloudWaitingKey(sessionId: string | null | undefined): string | null {
  return useSyncExternalStore(subscribe, () =>
    sessionId != null && onSessionId === sessionId ? waitingKey : null
  )
}
