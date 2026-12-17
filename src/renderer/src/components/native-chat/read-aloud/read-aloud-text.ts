import { getIntlLocale } from '@/i18n/i18n'
import { READ_ALOUD_MAX_INPUT_CHARS } from '../../../../../shared/speech/read-aloud'

export type ReadAloudSentence = { text: string; ranges: Range[] }

// Mirrors what Find skips, plus what is not prose: code, tables, math and media.
const SKIPPED_SELECTOR =
  '.sr-only, [hidden], [data-native-chat-find-skip], pre, [data-native-chat-code-block], table, .katex, img, svg'
const BLOCK_SELECTOR = 'p, li, h1, h2, h3, h4, h5, h6, blockquote'

type TextPiece = { node: Text; start: number; end: number }

function rejectsElement(element: Element, cache: Map<Element, boolean>): boolean {
  let rejected = cache.get(element)
  if (rejected === undefined) {
    rejected =
      element.closest(SKIPPED_SELECTOR) !== null ||
      (element instanceof HTMLElement &&
        typeof element.checkVisibility === 'function' &&
        !element.checkVisibility({ visibilityProperty: true })) ||
      isBareUrlLink(element)
    cache.set(element, rejected)
  }
  return rejected
}

function isBareUrlLink(element: Element): boolean {
  const link = element.closest('a')
  return link !== null && /^https?:\/\//i.test((link.textContent ?? '').trim())
}

function sentencesOfBlock(pieces: TextPiece[], text: string, out: ReadAloudSentence[]): void {
  const segmenter = new Intl.Segmenter(getIntlLocale(), { granularity: 'sentence' })
  for (const segment of segmenter.segment(text)) {
    const raw = segment.segment
    const lead = raw.length - raw.trimStart().length
    const trimmed = raw.trim()
    if (trimmed.length === 0) {
      continue
    }
    const from = segment.index + lead
    const to = from + trimmed.length
    const ranges: Range[] = []
    for (const piece of pieces) {
      const start = Math.max(from, piece.start)
      const end = Math.min(to, piece.end)
      if (start < end) {
        const range = document.createRange()
        range.setStart(piece.node, start - piece.start)
        range.setEnd(piece.node, end - piece.start)
        ranges.push(range)
      }
    }
    out.push({ text: trimmed.replace(/\s+/g, ' '), ranges })
  }
}

/** The sentences a row shows as prose, each with the DOM ranges that cover it. */
export function extractReadAloudSentences(root: Element): ReadAloudSentence[] {
  const cache = new Map<Element, boolean>()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const out: ReadAloudSentence[] = []
  let block: Element | null = null
  let pieces: TextPiece[] = []
  let text = ''
  const flush = (): void => {
    if (pieces.length > 0) {
      sentencesOfBlock(pieces, text, out)
    }
    pieces = []
    text = ''
  }
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement
    if (!(node instanceof Text) || !parent || rejectsElement(parent, cache)) {
      continue
    }
    const owner = parent.closest(BLOCK_SELECTOR) ?? root
    if (owner !== block) {
      flush()
      block = owner
    }
    const data = node.nodeValue ?? ''
    pieces.push({ node, start: text.length, end: text.length + data.length })
    text += data
  }
  flush()
  return out
}

/** Pieces of at most `max` characters that join back to the input, cut at whitespace where possible. */
export function splitForSynthesis(text: string, max = READ_ALOUD_MAX_INPUT_CHARS): string[] {
  const pieces: string[] = []
  let rest = text
  while (rest.length > max) {
    const space = Math.max(
      rest.lastIndexOf(' ', max - 1),
      rest.lastIndexOf('\n', max - 1),
      rest.lastIndexOf('\t', max - 1)
    )
    const cut = space > 0 ? space + 1 : max
    pieces.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  if (rest.length > 0) {
    pieces.push(rest)
  }
  return pieces
}
