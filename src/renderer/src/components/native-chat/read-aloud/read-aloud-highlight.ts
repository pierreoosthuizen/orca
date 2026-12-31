import { extractReadAloudSentences, type ReadAloudSentence } from './read-aloud-text'

const HIGHLIGHT_NAME = 'orca-read-aloud'

let sentenceTexts: string[] = []
let rowEl: HTMLElement | null = null
let rowSentences: ReadAloudSentence[] = []
let currentSentence = -1

function paint(): void {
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

function clear(): void {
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

function begin(row: HTMLElement, sentences: ReadAloudSentence[]): void {
  rowEl = row
  rowSentences = sentences
  sentenceTexts = sentences.map((sentence) => sentence.text)
}

function show(sentence: number): void {
  currentSentence = sentence
  paint()
}

function end(): void {
  sentenceTexts = []
  rowSentences = []
  currentSentence = -1
  clear()
}

function attachRow(row: HTMLElement | null): void {
  rowEl = row
  if (!row) {
    rowSentences = []
    clear()
    return
  }
  rederiveRanges()
  paint()
}

/** Marks the sentence being spoken, following its row as it mounts and unmounts. */
export const readAloudHighlight = { begin, show, end, attachRow }
