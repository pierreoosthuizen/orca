import { toast } from 'sonner'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store/index'
import { subscribeAppStoreKeys } from '@/store/use-app-store-keys'
import {
  ipcMessage,
  readAloudEnabled,
  showNotReadyToast,
  voiceSettings
} from './read-aloud-support'
import {
  extractReadAloudSentences,
  splitForSynthesis,
  type ReadAloudSentence
} from './read-aloud-text'

export type ReadAloudStatus = 'idle' | 'loading' | 'playing'
export type ReadAloudSnapshot = { messageId: string | null; status: ReadAloudStatus }

type Unit = { sentenceIndex: number; text: string }
type Request = { requestId: string; promise: Promise<ArrayBuffer> }

const HIGHLIGHT_NAME = 'orca-read-aloud'

let snapshot: ReadAloudSnapshot = { messageId: null, status: 'idle' }
const listeners = new Set<() => void>()
let generation = 0
let sentenceTexts: string[] = []
let units: Unit[] = []
let requests = new Map<number, Request>()
let audio: HTMLAudioElement | null = null
let audioUrl: string | null = null
let rowEl: HTMLElement | null = null
let rowSentences: ReadAloudSentence[] = []
let currentSentence = -1
let unsubscribeStore: (() => void) | null = null

function setSnapshot(next: ReadAloudSnapshot): void {
  snapshot = next
  for (const listener of listeners) {
    listener()
  }
}

function paintHighlight(): void {
  if (typeof CSS === 'undefined' || !('highlights' in CSS) || typeof Highlight !== 'function') {
    return
  }
  let ranges = rowSentences[currentSentence]?.ranges ?? []
  if (ranges.length > 0 && !ranges.every((range) => range.startContainer.isConnected)) {
    rederiveRanges()
    ranges = rowSentences[currentSentence]?.ranges ?? []
  }
  if (ranges.length > 0 && ranges.every((range) => range.startContainer.isConnected)) {
    const highlight = new Highlight()
    for (const range of ranges) {
      highlight.add(range)
    }
    // Below the find highlights, so a find match shows on top.
    highlight.priority = -1
    CSS.highlights.set(HIGHLIGHT_NAME, highlight)
  } else {
    CSS.highlights.delete(HIGHLIGHT_NAME)
  }
}

function clearHighlight(): void {
  if (typeof CSS !== 'undefined' && 'highlights' in CSS) {
    CSS.highlights.delete(HIGHLIGHT_NAME)
  }
}

function sameTexts(sentences: ReadAloudSentence[]): boolean {
  return (
    sentences.length === sentenceTexts.length &&
    sentences.every((sentence, i) => sentence.text === sentenceTexts[i])
  )
}

function rederiveRanges(): void {
  const markdown = rowEl?.querySelector('[data-native-chat-find-entry]')
  rowSentences = markdown ? extractReadAloudSentences(markdown) : []
  if (!sameTexts(rowSentences)) {
    rowSentences = []
  }
}

function releaseAudio(): void {
  if (audio) {
    audio.onended = null
    audio.onerror = null
    audio.pause()
    audio = null
  }
  if (audioUrl) {
    URL.revokeObjectURL(audioUrl)
    audioUrl = null
  }
}

function cancelRequests(): void {
  for (const { requestId, promise } of requests.values()) {
    promise.catch(() => {})
    void window.api.speech.cancelSynthesis?.(requestId)?.catch?.(() => {})
  }
  requests = new Map()
}

function stopStoreWatch(): void {
  unsubscribeStore?.()
  unsubscribeStore = null
}

function watchStore(): void {
  stopStoreWatch()
  // The row's own tab: pressing the button focused its group, so pin that group and ignore later focus moves to other panes.
  const startState = useAppStore.getState()
  const worktreeId = startState.activeWorktreeId
  const groupId = worktreeId ? startState.activeGroupIdByWorktree[worktreeId] : undefined
  const place = (): string => {
    const state = useAppStore.getState()
    const group = worktreeId
      ? state.groupsByWorktree[worktreeId]?.find((candidate) => candidate.id === groupId)
      : undefined
    return `${state.activeWorktreeId}|${group?.activeTabId}`
  }
  const startedAt = place()
  unsubscribeStore = subscribeAppStoreKeys(
    ['settings', 'activeWorktreeId', 'groupsByWorktree', 'dictationState'],
    () => {
      if (place() !== startedAt || dictationLive() || !readAloudEnabled()) {
        stop()
        return
      }
      if (audio) {
        audio.playbackRate = voiceSettings().speed
      }
    }
  )
}

export function stop(): void {
  generation += 1
  releaseAudio()
  cancelRequests()
  stopStoreWatch()
  sentenceTexts = []
  units = []
  rowSentences = []
  currentSentence = -1
  clearHighlight()
  if (snapshot.status !== 'idle') {
    setSnapshot({ messageId: null, status: 'idle' })
  }
}

function fail(message: string): void {
  stop()
  const prefix = translate('components.native-chat.readAloudFailed', 'Read aloud failed')
  toast.error(message ? `${prefix}: ${message}` : prefix)
}

function request(index: number): Request | null {
  const unit = units[index]
  if (!unit) {
    return null
  }
  let existing = requests.get(index)
  if (!existing) {
    const requestId = createNonSecureContextUuid()
    const speech = window.api.speech
    const promise = speech.synthesize
      ? speech.synthesize({ requestId, text: unit.text })
      : Promise.reject(new Error('Read aloud is not available here'))
    existing = { requestId, promise }
    requests.set(index, existing)
  }
  return existing
}

async function playUnit(gen: number, index: number): Promise<void> {
  const pending = request(index)
  if (!pending) {
    stop()
    return
  }
  let buffer: ArrayBuffer
  try {
    buffer = await pending.promise
  } catch (error) {
    if (gen === generation) {
      fail(ipcMessage(error))
    }
    return
  }
  if (gen !== generation) {
    return
  }
  releaseAudio()
  requests.delete(index)
  audioUrl = URL.createObjectURL(new Blob([new Uint8Array(buffer)], { type: 'audio/mpeg' }))
  const element = new Audio(audioUrl)
  element.playbackRate = voiceSettings().speed
  element.onended = () => {
    if (gen !== generation) {
      return
    }
    if (index + 1 >= units.length) {
      stop()
    } else {
      void playUnit(gen, index + 1)
    }
  }
  element.onerror = () => {
    if (gen === generation) {
      fail('')
    }
  }
  audio = element
  try {
    await element.play()
  } catch (error) {
    if (gen === generation) {
      fail(error instanceof Error ? error.message : '')
    }
    return
  }
  if (gen !== generation) {
    return
  }
  currentSentence = units[index].sentenceIndex
  paintHighlight()
  setSnapshot({ messageId: snapshot.messageId, status: 'playing' })
  request(index + 1)?.promise.catch((error: unknown) => {
    if (gen === generation) {
      fail(ipcMessage(error))
    }
  })
}

// The microphone would transcribe the spoken reply into the draft.
function dictationLive(): boolean {
  const state = useAppStore.getState().dictationState
  return state === 'starting' || state === 'listening'
}

export function toggle(messageId: string, row: HTMLElement | null): void {
  if (snapshot.messageId === messageId && snapshot.status !== 'idle') {
    stop()
    return
  }
  stop()
  if (dictationLive()) {
    toast(translate('components.native-chat.readAloudDictating', 'Stop dictating to read aloud'))
    return
  }
  const markdown = row?.querySelector('[data-native-chat-find-entry]')
  if (!row || !markdown) {
    return
  }
  const sentences = extractReadAloudSentences(markdown)
  if (sentences.length === 0) {
    toast(translate('components.native-chat.readAloudNothing', 'Nothing to read aloud'))
    return
  }
  const gen = generation
  rowEl = row
  rowSentences = sentences
  sentenceTexts = sentences.map((sentence) => sentence.text)
  units = sentences.flatMap((sentence, sentenceIndex) =>
    splitForSynthesis(sentence.text).map((text) => ({ sentenceIndex, text }))
  )
  setSnapshot({ messageId, status: 'loading' })
  watchStore()
  void window.api.speech.getReadAloudReadiness?.().then(
    (readiness) => {
      if (gen !== generation) {
        return
      }
      if (!readiness.ready) {
        stop()
        showNotReadyToast(readiness.reason)
        return
      }
      void playUnit(gen, 0)
    },
    (error: unknown) => {
      if (gen === generation) {
        fail(error instanceof Error ? error.message : '')
      }
    }
  )
}

/** A virtualized row mounts and unmounts while audio plays; the highlight follows the live row. */
export function attachRow(messageId: string, row: HTMLElement | null): void {
  if (snapshot.messageId !== messageId || snapshot.status === 'idle') {
    return
  }
  rowEl = row
  if (!row) {
    rowSentences = []
    clearHighlight()
    return
  }
  rederiveRanges()
  paintHighlight()
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getSnapshot(): ReadAloudSnapshot {
  return snapshot
}

export const readAloudPlayer = { toggle, stop, attachRow, subscribe, getSnapshot }
