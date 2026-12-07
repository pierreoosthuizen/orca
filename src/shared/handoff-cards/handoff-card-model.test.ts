import { describe, expect, it } from 'vitest'
import { apply, cardAction, foldReports, isFinished, report, sendable } from './handoff-card-model'
import { forShell, handoffReviewAction, openHow } from './handoff-card-shell'
import { parseAnswer, type HandoffCard } from './handoff-card-parse'
import { replayCards, type HandoffReplayMessage } from './handoff-card-replay'
import { handoffOverlay, withHandoffOverlay } from './handoff-card-overlay'

// Mod suite: ~/.claude/plugins/cache/ghosthat-studio/handoffs/1.2.1/tests/handoffs.test.tsx
const REPLY = [
  'The two thumbnails are rendered.',
  '',
  '```handoff',
  'title: Pick the 002 thumbnail',
  'need: Choose which thumbnail goes on episode 002.',
  'why: The upload is scheduled for Monday.',
  'step: Open both thumbnails',
  'step: Check them at phone size',
  'decide: Lantern | Server rack | Neither',
  'review: youtube/002/thumb-a.png',
  '```'
].join('\n')

// Mod test lines 277-288.
const LINKED = [
  '```handoff',
  'title: Merge the CMS PR',
  'need: Review and merge the pull request, then check staging at https://staging.ghosthat.ai/studio.',
  'step: Read the diff',
  'step: Merge it',
  'review: https://github.com/owner/repo/pull/22',
  'review: cms/studio/README.md',
  'link: Gmail thread | https://mail.google.com/mail/u/0/#inbox/abc123',
  'run: cd /home/me/project && npm run deploy',
  '```'
].join('\n')

const ALIASES = [
  '```handoff',
  'id: pick-hero',
  'title: Pick the hero',
  'needed: Choose the hero image.',
  'needed: Today.',
  'why: Launch is Monday.',
  'why: See https://example.com/plan.',
  '- [ ] Open both images',
  '- [x] Check phone size',
  '* [X] Star bullet',
  'step: [x] Already done',
  'step: Visit https://www.example.org/x',
  'decision: Lantern | Server rack',
  'options: Neither |  | Both',
  'review: `src/a.ts`',
  'review: `https://github.com/o/r/pull/1`',
  'url: <https://docs.example.com/guide>',
  'link: FTP | ftp://example.com/file',
  'link: Docs again | https://docs.example.com/guide',
  'command: `$ npm test`',
  'cmd: ! git status',
  'run: ``',
  'done: other-card, h3',
  'close: h4',
  'a line with no key',
  'step2: not a key',
  '```'
].join('\n')

function card(blockText: string): HandoffCard {
  return apply([], parseAnswer(blockText), 1, 0, '/work').cards[0]!
}

const assistant = (id: string, text: string): HandoffReplayMessage => ({
  id,
  role: 'assistant',
  text
})
const person = (id: string, text: string): HandoffReplayMessage => ({ id, role: 'user', text })

describe('handoff card model', () => {
  it('AC-1 parser parity: every key and alias, bullets, stripping and in-text URLs', () => {
    expect(parseAnswer(ALIASES)).toEqual([
      {
        id: 'pick-hero',
        title: 'Pick the hero',
        need: 'Choose the hero image. Today.',
        why: 'Launch is Monday. See https://example.com/plan.',
        steps: [
          { text: 'Open both images', isDone: false },
          { text: 'Check phone size', isDone: true },
          { text: 'Star bullet', isDone: true },
          { text: 'Already done', isDone: true },
          { text: 'Visit https://www.example.org/x', isDone: false }
        ],
        options: ['Lantern', 'Server rack', 'Neither', 'Both'],
        reviews: ['src/a.ts'],
        links: [
          { label: 'github.com/o/r/pull/1', url: 'https://github.com/o/r/pull/1' },
          { label: 'docs.example.com/guide', url: 'https://docs.example.com/guide' },
          { label: 'example.com/plan', url: 'https://example.com/plan' },
          { label: 'example.org/x', url: 'https://www.example.org/x' }
        ],
        runs: ['npm test', 'git status'],
        close: ['other-card', 'h3', 'h4']
      }
    ])
  })

  it('AC-1 parser parity: the mod LINKED block (mod test 325-344, 346-378)', () => {
    expect(parseAnswer(LINKED)).toEqual([
      {
        title: 'Merge the CMS PR',
        need: 'Review and merge the pull request, then check staging at https://staging.ghosthat.ai/studio.',
        why: '',
        steps: [
          { text: 'Read the diff', isDone: false },
          { text: 'Merge it', isDone: false }
        ],
        options: [],
        reviews: ['cms/studio/README.md'],
        links: [
          { label: 'github.com/owner/repo/pull/22', url: 'https://github.com/owner/repo/pull/22' },
          { label: 'Gmail thread', url: 'https://mail.google.com/mail/u/0/#inbox/abc123' },
          { label: 'staging.ghosthat.ai/studio', url: 'https://staging.ghosthat.ai/studio' }
        ],
        runs: ['cd /home/me/project && npm run deploy'],
        close: []
      }
    ])
  })

  it('AC-1 parser parity: run prefixes, unclosed fences and several blocks', () => {
    const [block] = parseAnswer('```handoff\nneed: Go.\nrun: `! ls -la`\nrun: $ echo hi\n```')
    expect(block?.runs).toEqual(['ls -la', 'echo hi'])
    expect(parseAnswer('```handoff\nneed: Still streaming.\n')).toEqual([])
    expect(
      parseAnswer('```handoff\nneed: One.\n```\ntext\n```handoff title\nneed: Two.\n```').map(
        (b) => b.need
      )
    ).toEqual(['One.', 'Two.'])
  })

  it('AC-2 apply parity: slug-id create, rewrite with carry-over, and close', () => {
    const created = apply(
      [],
      parseAnswer(
        '```handoff\nid: pick-hero\ntitle: Pick the hero\nneed: Choose one.\nstep: Look at both\nstep: Ask design\ndecide: A | B | C\n```'
      ),
      1,
      0,
      '/work'
    )
    expect(created.next).toBe(1)
    expect(created.cards.map((c) => c.id)).toEqual(['pick-hero'])
    const picked = created.cards.map((c) => ({
      ...c,
      pick: 'B',
      steps: c.steps.map((s, i) => (i === 0 ? { ...s, isDone: true } : s))
    }))
    const kept = apply(
      picked,
      parseAnswer(
        '```handoff\nid: pick-hero\nneed: Choose one now.\nstep: look at  BOTH\nstep: Ship it\ndecide: B | D\n```'
      ),
      created.next,
      1,
      '/work'
    )
    expect(kept.added).toHaveLength(0)
    expect(kept.cards).toEqual([
      {
        id: 'pick-hero',
        title: 'Choose one now.',
        need: 'Choose one now.',
        why: '',
        steps: [
          { text: 'look at  BOTH', isDone: true },
          { text: 'Ship it', isDone: false }
        ],
        options: ['B', 'D'],
        pick: 'B',
        reviews: [],
        links: [],
        runs: [],
        root: '/work',
        status: 'open',
        createdAt: 0,
        isDirty: false
      }
    ])
    const dropped = apply(
      kept.cards,
      parseAnswer('```handoff\nid: pick-hero\nneed: Choose.\ndecide: A | D\n```'),
      kept.next,
      2,
      '/work'
    )
    expect(dropped.cards[0]?.pick).toBeNull()
    expect(dropped.cards[0]?.steps).toEqual([])
    const closed = apply(
      dropped.cards,
      parseAnswer('```handoff\nclose: pick-hero\n```'),
      1,
      3,
      '/w'
    )
    expect(closed.cards[0]?.status).toBe('done')
    expect(closed.cards[0]?.isDirty).toBe(false)
  })

  it('AC-2 apply parity: rewriting by id drops left-out lines and keeps ticks (mod test 402-416)', () => {
    const start = apply([], parseAnswer(LINKED), 1, 0, '/work/project')
    const ticked = start.cards.map((c) => ({
      ...c,
      steps: c.steps.map((s, i) => (i === 0 ? { ...s, isDone: true } : s))
    }))
    const after = apply(
      ticked,
      parseAnswer(
        '```handoff\nid: h1\nneed: Merge the pull request.\nstep: Read the diff\nstep: [x] Merge it\nstep: Check staging\n```'
      ),
      start.next,
      1,
      '/work/project'
    )
    expect(after.cards).toHaveLength(1)
    expect(after.cards[0]?.title).toBe('Merge the pull request.')
    expect(after.cards[0]?.reviews).toEqual([])
    expect(after.cards[0]?.runs).toEqual([])
    expect(after.cards[0]?.steps).toEqual([
      { text: 'Read the diff', isDone: true },
      { text: 'Merge it', isDone: true },
      { text: 'Check staging', isDone: false }
    ])
  })

  it('AC-2 apply parity: no-id title match, else h<seq> (mod test 488-506)', () => {
    const [first] = parseAnswer(
      '```handoff\ntitle: Launch handoffs\nneed: Say go.\nstep: Read the README\nstep: Check staging\n```'
    )
    const start = apply([], [first!], 1, 0, '/work')
    const ticked = start.cards.map((c) => ({
      ...c,
      steps: c.steps.map((s, i) => (i === 0 ? { ...s, isDone: true } : s))
    }))
    const [again] = parseAnswer(
      '```handoff\ntitle: launch  Handoffs\nneed: Say go once the fixes are in.\nstep: Read the README\nstep: Try the new cards\n```'
    )
    const after = apply(ticked, [again!], start.next, 1, '/work')
    expect(after.cards).toHaveLength(1)
    expect(after.added).toHaveLength(0)
    expect(after.cards[0]?.id).toBe('h1')
    expect(after.cards[0]?.need).toBe('Say go once the fixes are in.')
    expect(after.cards[0]?.steps).toEqual([
      { text: 'Read the README', isDone: true },
      { text: 'Try the new cards', isDone: false }
    ])
    const closed = after.cards.map((c) => ({ ...c, status: 'done' as const }))
    expect(apply(closed, [again!], after.next, 2, '/work').added.map((c) => c.id)).toEqual(['h2'])
    const [other] = parseAnswer('```handoff\ntitle: Old Nain episode\nneed: Pick the angle.\n```')
    expect(apply(after.cards, [other!], after.next, 2, '/work').cards.map((c) => c.id)).toEqual([
      'h1',
      'h2'
    ])
    const [named] = parseAnswer('```handoff\nid: h9\nneed: Unused id.\n```')
    const withNamed = apply(after.cards, [named!], after.next, 2, '/work')
    expect(withNamed.cards.map((c) => c.id)).toEqual(['h1', 'h9'])
    expect(withNamed.next).toBe(2)
  })

  it('AC-2 apply parity: a block read twice makes one card (mod test 418-425)', () => {
    const replay = replayCards([assistant('a1', REPLY), assistant('a2', REPLY)])
    expect(replay.cards.map((c) => c.id)).toEqual(['h1'])
  })

  it('AC-2 apply parity: the seen list keeps the last 200 bodies', () => {
    const messages = Array.from({ length: 201 }, (_, i) =>
      assistant(`a${i + 1}`, `\`\`\`handoff\nneed: Request ${i + 1}.\n\`\`\``)
    )
    const replay = replayCards([
      ...messages,
      assistant('again-2', '```handoff\nneed: Request 2.\n```'),
      assistant('again-1', '```handoff\nneed: Request 1.\n```')
    ])
    expect(replay.cards).toHaveLength(202)
    expect(replay.cards.at(-1)?.id).toBe('h202')
  })

  it('AC-3 report text: progress, done and closed (mod test 103-106, 159, 185)', () => {
    const base = card(REPLY)
    const ticked: HandoffCard = {
      ...base,
      steps: [
        { text: 'Open both thumbnails', isDone: true },
        { text: 'Check them at phone size', isDone: false }
      ]
    }
    expect(report({ ...ticked, pick: 'Server rack' }, 'progress')).toBe(
      'Handoff h1 (Pick the 002 thumbnail): progress so far.\n- [x] Open both thumbnails\n- [ ] Check them at phone size\nDecision: Server rack'
    )
    expect(report({ ...ticked, pick: 'Server rack' }, 'done')).toBe(
      'Handoff h1 (Pick the 002 thumbnail): marked done.\n- [x] Open both thumbnails\n- [ ] Check them at phone size\nDecision: Server rack'
    )
    expect(report(ticked, 'closed')).toBe(
      'Handoff h1 (Pick the 002 thumbnail): the person closed this card.\n- [x] Open both thumbnails\n- [ ] Check them at phone size\nDecision: not made yet (Lantern / Server rack / Neither).'
    )
    expect(report(card('```handoff\nneed: Sign in.\n```'), 'done')).toBe(
      'Handoff h1 (Sign in.): marked done.'
    )
  })

  describe('AC-4 foldReports', () => {
    const hero: HandoffCard = {
      ...card(
        '```handoff\nid: pick-hero\ntitle: Pick the hero\nneed: Choose.\nstep: Open both (draft) images\nstep: Check phone size\ndecide: Lantern | Server rack\n```'
      )
    }
    const fold = (text: string, list: HandoffCard[] = [hero]) => foldReports(list, text)

    it('AC-4 a ticked step in a progress report', () => {
      const out = fold(
        'Handoff pick-hero (Pick the hero): progress so far.\n- [x] Open both (draft) images\n- [ ] Check phone size\nDecision: not made yet (Lantern / Server rack).'
      )
      expect(out.changed).toEqual(['pick-hero'])
      expect(out.cards[0]).toMatchObject({
        status: 'open',
        pick: null,
        steps: [
          { text: 'Open both (draft) images', isDone: true },
          { text: 'Check phone size', isDone: false }
        ]
      })
    })

    it('AC-4 a pick with trailing space', () => {
      const out = fold(
        'Handoff pick-hero (Pick the hero): progress so far.\nDecision: Server rack '
      )
      expect(out.cards[0]).toMatchObject({ status: 'open', pick: 'Server rack' })
    })

    it('AC-4 marked done, closed, then progress reopens', () => {
      const done = fold(
        'Handoff pick-hero (Pick (the) hero): marked done.\n- [x] Open both (draft) images\n- [x] check  PHONE size\nDecision: lantern'
      )
      expect(done.cards[0]).toMatchObject({
        status: 'done',
        pick: 'Lantern',
        steps: [
          { text: 'Open both (draft) images', isDone: true },
          { text: 'Check phone size', isDone: true }
        ]
      })
      const closed = fold(
        'Handoff pick-hero (Pick the hero): the person closed this card.\n- [ ] Open both (draft) images',
        done.cards
      )
      expect(closed.cards[0]).toMatchObject({
        status: 'done',
        steps: [
          { text: 'Open both (draft) images', isDone: false },
          { text: 'Check phone size', isDone: true }
        ]
      })
      const reopened = fold('Handoff pick-hero (Pick the hero): progress so far.', closed.cards)
      expect(reopened.cards[0]?.status).toBe('open')
    })

    it('AC-4 unknown cards, steps, options and non-report heads change nothing', () => {
      expect(fold('Handoff other (X): marked done.\n- [x] Open both (draft) images')).toEqual({
        cards: [hero],
        changed: []
      })
      const out = fold(
        'Handoff pick-hero (Pick the hero): progress so far.\n- [x] Not a step\nDecision: Maybe'
      )
      expect(out.cards[0]).toMatchObject({ steps: hero.steps, pick: null, status: 'open' })
      expect(
        fold('Handoff pick-hero (Pick the hero) is still open.\n- [x] Open both (draft) images')
          .cards[0]?.steps[0]?.isDone
      ).toBe(false)
    })

    it('AC-4 only plain person messages fold: from, asker or command set are ignored', () => {
      const block =
        '```handoff\nid: pick-hero\ntitle: Pick the hero\nneed: Choose.\ndecide: Lantern | Server rack\n```'
      const sent = 'Handoff pick-hero (Pick the hero): marked done.\nDecision: Lantern'
      const ignored = replayCards([
        assistant('a1', block),
        { ...person('u1', sent), from: true },
        { ...person('u2', sent), asker: true },
        { ...person('u3', sent), command: true }
      ])
      expect(ignored.cards[0]).toMatchObject({ status: 'open', pick: null })
      const folded = replayCards([assistant('a1', block), person('u1', sent)])
      expect(folded.cards[0]).toMatchObject({ status: 'done', pick: 'Lantern' })
    })
  })

  it('AC-5 block roles: newest block interactive, older ones pointers, close-only closed', () => {
    const replay = replayCards([
      assistant('a1', `Intro\n\n${REPLY}`),
      assistant(
        'a2',
        'Updated.\n```handoff\nid: h1\nneed: Choose now.\ndecide: Lantern | Rack\n```\nand\n```handoff\nid: brief\nneed: Approve the brief.\n```'
      ),
      assistant('a3', '```handoff\nclose: brief\n```'),
      assistant(
        'a4',
        'Same again:\n```handoff\nid: h1\nneed: Choose now.\ndecide: Lantern | Rack\n```'
      )
    ])
    expect(replay.roleAt('a1', 5)).toEqual({ cardId: 'h1', role: 'pointer' })
    expect(replay.roleAt('a2', 2)).toEqual({ cardId: 'h1', role: 'pointer' })
    expect(replay.roleAt('a2', 8)).toEqual({ cardId: 'brief', role: 'interactive' })
    expect(replay.roleAt('a3', 1)).toEqual({ cardId: 'brief', role: 'closed' })
    expect(replay.roleAt('a4', 2)).toEqual({ cardId: 'h1', role: 'interactive' })
    expect(replay.roleAt('a4', 1)).toBeUndefined()
    expect(replay.interactive.get('h1')).toEqual({ messageId: 'a4', startLine: 2 })
    expect(replay.cards.map((c) => [c.id, c.status])).toEqual([
      ['h1', 'open'],
      ['brief', 'done']
    ])
  })

  it('AC-5 a harness switch or a non-Claude segment resets the replay', () => {
    const block = '```handoff\nid: a\nneed: One.\n```'
    expect(
      replayCards([
        assistant('a1', block),
        { id: 's', role: 'system', text: '', harnessTo: 'codex' }
      ]).cards
    ).toEqual([])
    const back = replayCards([
      { id: 's1', role: 'system', text: '', harnessTo: 'codex' },
      assistant('a1', block),
      { id: 's2', role: 'system', text: '', harnessTo: 'claude' },
      assistant('a2', '```handoff\nneed: Two.\n```')
    ])
    expect(back.cards.map((c) => c.id)).toEqual(['h1'])
    expect(back.roleAt('a1', 1)).toBeUndefined()
    expect(replayCards([assistant('a1', block)], { claude: false }).cards).toEqual([])
    expect(replayCards([{ ...assistant('a1', block), agentId: 'sub' }]).cards).toEqual([])
  })

  describe('AC-8 cardAction', () => {
    const thumbs = card(REPLY)

    it('AC-8 a tick or a pick changes local state and sends nothing', () => {
      const ticked = cardAction(thumbs, { kind: 'tick', index: 0 })
      expect(ticked.send).toBeUndefined()
      expect(ticked.card.steps[0]).toEqual({ text: 'Open both thumbnails', isDone: true })
      expect(ticked.card.isDirty).toBe(true)
      const picked = cardAction(ticked.card, { kind: 'pick', option: 'Server rack' })
      expect(picked).toEqual({ card: { ...ticked.card, pick: 'Server rack' } })
      expect(cardAction(picked.card, { kind: 'pick', option: 'Server rack' }).card.pick).toBeNull()
    })

    it('AC-8 a pick on a choice-only card sends at once (mod test 115-132)', () => {
      const choice = card(
        '```handoff\ntitle: Pick a database\nneed: Choose one.\ndecide: Postgres | SQLite\n```'
      )
      expect(sendable(choice)).toBe(false)
      const out = cardAction(choice, { kind: 'pick', option: 'SQLite' })
      expect(out.send).toBe('Handoff h1 (Pick a database): marked done.\nDecision: SQLite')
      expect(out.card).toMatchObject({ pick: 'SQLite', status: 'done', isDirty: false })
    })

    it('AC-8 Send reports progress until finished, then done', () => {
      expect(cardAction(thumbs, { kind: 'send' })).toEqual({ card: thumbs })
      const some = cardAction(cardAction(thumbs, { kind: 'tick', index: 0 }).card, {
        kind: 'send'
      })
      expect(some.send).toBe(
        'Handoff h1 (Pick the 002 thumbnail): progress so far.\n- [x] Open both thumbnails\n- [ ] Check them at phone size\nDecision: not made yet (Lantern / Server rack / Neither).'
      )
      expect(some.card).toMatchObject({ status: 'open', isDirty: false })
      const all: HandoffCard = {
        ...thumbs,
        pick: 'Lantern',
        steps: thumbs.steps.map((s) => ({ ...s, isDone: true }))
      }
      expect(isFinished(all)).toBe(true)
      const finished = cardAction(all, { kind: 'send' })
      expect(finished.send).toBe(
        'Handoff h1 (Pick the 002 thumbnail): marked done.\n- [x] Open both thumbnails\n- [x] Check them at phone size\nDecision: Lantern'
      )
      expect(finished.card.status).toBe('done')
      const bare = card('```handoff\nneed: Sign in to the dashboard.\n```')
      expect(sendable(bare) && isFinished(bare)).toBe(true)
      expect(cardAction(bare, { kind: 'send' }).send).toBe(
        'Handoff h1 (Sign in to the dashboard.): marked done.'
      )
    })

    it('AC-8 close sends closed at once and marks the card done', () => {
      const out = cardAction(cardAction(thumbs, { kind: 'tick', index: 1 }).card, { kind: 'close' })
      expect(out.send).toBe(
        'Handoff h1 (Pick the 002 thumbnail): the person closed this card.\n- [ ] Open both thumbnails\n- [x] Check them at phone size\nDecision: not made yet (Lantern / Server rack / Neither).'
      )
      expect(out.card).toMatchObject({ status: 'done', isDirty: false })
    })
  })

  describe('AC-8 unsent clicks over Claude rewrites', () => {
    const thumbs = card(REPLY)
    const rewrite = (decide: string): HandoffCard =>
      apply(
        [thumbs],
        parseAnswer(
          `\`\`\`handoff\ntitle: Pick the 002 thumbnail\nstep: Open both thumbnails\nstep: [x] Check them at phone size\ndecide: ${decide}\n\`\`\``
        ),
        2,
        0,
        ''
      ).cards[0]!

    it('AC-8 an unsent tick never masks a step Claude ticked in a rewrite', () => {
      const edited = cardAction(thumbs, { kind: 'tick', index: 0 }).card
      const overlay = handoffOverlay(thumbs, edited, 'a1\n3')
      expect(overlay).toEqual({
        revision: 'a1\n3',
        steps: [{ index: 0, text: 'Open both thumbnails', isDone: true }]
      })
      const merged = withHandoffOverlay(
        rewrite('Lantern | Server rack | Neither'),
        overlay,
        'a2\n1'
      )
      expect(merged.steps).toEqual([
        { text: 'Open both thumbnails', isDone: true },
        { text: 'Check them at phone size', isDone: true }
      ])
      expect(cardAction(merged, { kind: 'send' }).send).toBe(
        'Handoff h1 (Pick the 002 thumbnail): progress so far.\n- [x] Open both thumbnails\n- [x] Check them at phone size\nDecision: not made yet (Lantern / Server rack / Neither).'
      )
    })

    it('AC-8 an unsent untick holds on its revision and drops when Claude rewrites', () => {
      const claude = rewrite('Lantern | Server rack | Neither')
      const overlay = handoffOverlay(
        claude,
        cardAction(claude, { kind: 'tick', index: 1 }).card,
        'a2\n1'
      )
      expect(withHandoffOverlay(claude, overlay, 'a2\n1').steps[1]?.isDone).toBe(false)
      expect(withHandoffOverlay(claude, overlay, 'a3\n1').steps[1]?.isDone).toBe(true)
    })

    it('AC-8 two steps with the same text keep their own ticks', () => {
      const twice = card('```handoff\ntitle: Twice\nstep: Check\nstep: Check\n```')
      const overlay = handoffOverlay(
        twice,
        cardAction(twice, { kind: 'tick', index: 1 }).card,
        'a1\n1'
      )
      expect(withHandoffOverlay(twice, overlay, 'a1\n1').steps).toEqual([
        { text: 'Check', isDone: false },
        { text: 'Check', isDone: true }
      ])
    })

    it('AC-8 a pick stays only while it is still an option; no change records nothing', () => {
      const picked = cardAction(thumbs, { kind: 'pick', option: 'Server rack' }).card
      const overlay = handoffOverlay(thumbs, picked, 'a1\n3')
      expect(overlay).toEqual({ revision: 'a1\n3', steps: [], pick: 'Server rack' })
      expect(withHandoffOverlay(thumbs, overlay, 'a1\n3').pick).toBe('Server rack')
      expect(withHandoffOverlay(rewrite('Lantern | Neither'), overlay, 'a2\n1').pick).toBeNull()
      const back = cardAction(cardAction(thumbs, { kind: 'tick', index: 0 }).card, {
        kind: 'tick',
        index: 0
      }).card
      expect(handoffOverlay(thumbs, back, 'a1\n3')).toBeUndefined()
    })
  })

  it('AC-12 forShell wraps sticky commands except on Windows (mod test 518-534)', () => {
    expect(forShell('cd x && ls')).toBe('( cd x && ls )')
    expect(forShell('cd x && ls', 'windows')).toBe('cd x && ls')
    expect(forShell('export NODE_ENV=production; npm run build')).toBe(
      '( export NODE_ENV=production; npm run build )'
    )
    expect(forShell('source .venv/bin/activate && pytest')).toBe(
      '( source .venv/bin/activate && pytest )'
    )
    expect(forShell('(cd /a && make)')).toBe('(cd /a && make)')
    expect(forShell('(make a) && cd /b && (make c)')).toBe('( (make a) && cd /b && (make c) )')
    expect(forShell('gh pr merge 22 --squash')).toBe('gh pr merge 22 --squash')
    expect(forShell('npm run abcd')).toBe('npm run abcd')
  })

  it('AC-11 openHow never runs a program (mod test 455-478)', () => {
    expect(openHow('/Applications/Calculator.app', 'dir', false)).toBe('show')
    expect(openHow('/p/folder', 'dir', false)).toBe('open')
    expect(openHow('/p/setup.pkg', 'file', false)).toBe('show')
    expect(openHow('/p/notes.md', 'file', false)).toBe('open')
    expect(openHow('/p/deploy.sh', 'file', false)).toBe('text')
    expect(openHow('/p/page.html', 'file', false)).toBe('open')
    expect(openHow('/p/binary', 'file', false)).toBe('show')
    expect(openHow('/p/.gitignore', 'file', false)).toBe('text')
    expect(openHow('/p/notes.md', 'file', true)).toBe('show')
    expect(openHow('/p/gone', 'other', false)).toBe('show')
    expect(openHow('C:\\p\\setup.exe', 'file', false)).toBe('show')
    expect(handoffReviewAction('/Applications/Calculator.app')).toBe('show')
    expect(handoffReviewAction('docs/')).toBe('show')
    expect(handoffReviewAction('README.md')).toBe('open')
    expect(handoffReviewAction('scripts/run.sh')).toBe('text')
    expect(handoffReviewAction('bin/tool')).toBe('show')
  })
})
