// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { extractReadAloudSentences, splitForSynthesis } from './read-aloud-text'

describe('extractReadAloudSentences', () => {
  it('keeps prose and drops code, tables, math, bare URLs and find-skip chrome', () => {
    const root = document.createElement('div')
    root.innerHTML = `
      <p>First sentence. Second with <code>inline</code> code.</p>
      <ul><li>A list item</li></ul>
      <pre>const skipped = 1</pre>
      <div data-native-chat-code-block>block skipped</div>
      <table><tr><td>table skipped</td></tr></table>
      <p>Math <span class="katex">x2 skipped</span> done.</p>
      <p><a href="https://example.com">https://example.com</a></p>
      <p><a href="https://example.com">named link</a></p>
      <p data-native-chat-find-skip>chrome skipped</p>`
    document.body.append(root)
    const texts = extractReadAloudSentences(root).map((s) => s.text)
    expect(texts).toEqual([
      'First sentence.',
      'Second with inline code.',
      'A list item',
      'Math done.',
      'named link'
    ])
    root.remove()
  })
})

describe('splitForSynthesis', () => {
  it('splits an unbroken string at 4096 and rejoins it', () => {
    const input = 'a'.repeat(9000)
    const pieces = splitForSynthesis(input)
    expect(pieces.every((p) => p.length <= 4096)).toBe(true)
    expect(pieces.join('')).toBe(input)
  })

  it('splits spaced text at whitespace and rejoins it', () => {
    const input = 'word '.repeat(1800)
    const pieces = splitForSynthesis(input)
    expect(pieces.length).toBeGreaterThan(1)
    expect(pieces.every((p) => p.length <= 4096)).toBe(true)
    expect(pieces.join('')).toBe(input)
  })
})
