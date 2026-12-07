// Ported from handoffs 1.2.1 (hooks/register.tsx), MIT License, Copyright (c) 2026 Ghost Hat Studio.

export type HandoffStep = { text: string; isDone: boolean }

export type HandoffLink = { label: string; url: string }

export type HandoffCard = {
  id: string
  title: string
  need: string
  why: string
  steps: HandoffStep[]
  options: string[]
  pick: string | null
  reviews: string[]
  links: HandoffLink[]
  runs: string[]
  root: string
  status: 'open' | 'done'
  createdAt: number
  isDirty: boolean
}

export type HandoffBlock = {
  id?: string
  title?: string
  need: string
  why: string
  steps: HandoffStep[]
  options: string[]
  reviews: string[]
  links: HandoffLink[]
  runs: string[]
  close: string[]
}

export type HandoffReportHow = 'progress' | 'done' | 'closed' | 'open'

export const HANDOFF_FENCE = /```handoff[^\n]*\n([\s\S]*?)```/g

const URL_IN_TEXT = /https?:\/\/[^\s<>()`'"]+[^\s<>()`'".,;:!?]/g

export const isUrl = (value: string): boolean => /^https?:\/\/\S+$/.test(value)

const stepFrom = (value: string): HandoffStep => {
  const box = value.match(/^\[([ xX]?)\]\s*(.+)$/)

  return box?.[2] !== undefined
    ? { text: box[2].trim(), isDone: (box[1] ?? '').trim() !== '' }
    : { text: value, isDone: false }
}

export const linkFrom = (value: string): HandoffLink | undefined => {
  const bar = value.lastIndexOf('|')
  const url = (bar === -1 ? value : value.slice(bar + 1)).trim().replace(/^<|>$/g, '')
  if (!isUrl(url)) {
    return undefined
  }
  const label = bar === -1 ? '' : value.slice(0, bar).trim()

  return { label: label === '' ? url.replace(/^https?:\/\/(www\.)?/, '') : label, url }
}

const addLink = (list: HandoffLink[], link: HandoffLink | undefined): void => {
  if (link !== undefined && !list.some((l) => l.url === link.url)) {
    list.push(link)
  }
}

export function parseBlock(body: string): HandoffBlock {
  const out: HandoffBlock = {
    need: '',
    why: '',
    steps: [],
    options: [],
    reviews: [],
    links: [],
    runs: [],
    close: []
  }
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (line === '') {
      continue
    }
    const box = line.match(/^[-*]\s*(\[[ xX]?\].+)$/)
    if (box?.[1] !== undefined) {
      out.steps.push(stepFrom(box[1].trim()))
      continue
    }
    const m = line.match(/^([a-zA-Z]+)\s*:\s*(.*)$/)
    if (m === null) {
      continue
    }
    const key = (m[1] ?? '').toLowerCase()
    const value = (m[2] ?? '').trim()
    if (key === 'id') {
      out.id = value
    } else if (key === 'title') {
      out.title = value
    } else if (key === 'need' || key === 'needed') {
      out.need = out.need === '' ? value : `${out.need} ${value}`
    } else if (key === 'why') {
      out.why = out.why === '' ? value : `${out.why} ${value}`
    } else if (key === 'step') {
      out.steps.push(stepFrom(value))
    } else if (key === 'decide' || key === 'decision' || key === 'options') {
      out.options.push(
        ...value
          .split('|')
          .map((o) => o.trim())
          .filter((o) => o !== '')
      )
    } else if (key === 'review') {
      const path = value.replace(/^`|`$/g, '')
      if (isUrl(path)) {
        addLink(out.links, linkFrom(path))
      } else {
        out.reviews.push(path)
      }
    } else if (key === 'link' || key === 'url') {
      addLink(out.links, linkFrom(value))
    } else if (key === 'run' || key === 'command' || key === 'cmd') {
      const command = value
        .replace(/^`|`$/g, '')
        .replace(/^\$\s+/, '')
        .replace(/^!\s*/, '')
      if (command !== '') {
        out.runs.push(command)
      }
    } else if (key === 'close' || key === 'done') {
      out.close.push(...value.split(/[\s,]+/).filter(Boolean))
    }
  }
  for (const text of [out.need, out.why, ...out.steps.map((st) => st.text)]) {
    for (const url of text.match(URL_IN_TEXT) ?? []) {
      addLink(out.links, { label: url.replace(/^https?:\/\/(www\.)?/, ''), url })
    }
  }

  return out
}

export function parseAnswer(text: string): HandoffBlock[] {
  return [...text.matchAll(HANDOFF_FENCE)].map((m) => parseBlock(m[1] ?? ''))
}

export const titleFrom = (p: HandoffBlock): string => {
  if (p.title !== undefined && p.title !== '') {
    return p.title
  }
  const first = p.need.split(/(?<=[.?!])\s/)[0] ?? p.need

  return first.length > 60 ? `${first.slice(0, 57)}...` : first
}

export const sameText = (a: string, b: string): boolean =>
  a.toLowerCase().replace(/\s+/g, ' ').trim() === b.toLowerCase().replace(/\s+/g, ' ').trim()

export const isCloseOnly = (b: HandoffBlock): boolean => b.close.length > 0 && b.need === ''

export const isEmptyBlock = (b: HandoffBlock): boolean =>
  b.need === '' &&
  b.steps.length === 0 &&
  b.options.length === 0 &&
  b.links.length === 0 &&
  b.runs.length === 0
