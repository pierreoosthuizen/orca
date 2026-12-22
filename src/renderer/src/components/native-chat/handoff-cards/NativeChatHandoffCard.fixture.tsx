import { defineFixture } from '../../../component-fixtures/component-fixture'
import '../appearance/native-chat-appearance.css'
import { apply } from '../../../../../shared/handoff-cards/handoff-card-model'
import { handoffReviewAction } from '../../../../../shared/handoff-cards/handoff-card-shell'
import {
  parseAnswer,
  type HandoffCard
} from '../../../../../shared/handoff-cards/handoff-card-parse'
import { replayCards } from '../../../../../shared/handoff-cards/handoff-card-replay'
import { NativeChatMarkdown } from '../markdown/NativeChatMarkdown'
import {
  HandoffCardsContext,
  type HandoffCardsValue,
  type HandoffSendHold
} from './handoff-cards-context'
import { NativeChatHandoffCodeBlock } from './NativeChatHandoffCodeBlock'
import {
  NativeChatHandoffCard,
  NativeChatHandoffClosedLine,
  NativeChatHandoffPointerLine,
  type HandoffReviewTarget
} from './NativeChatHandoffCard'

const noop = (): void => {}

const cardOf = (body: string): HandoffCard =>
  apply([], parseAnswer(`\`\`\`handoff\n${body}\n\`\`\``), 1, 0, '').cards[0]!

// Paths the fixture's existence check "finds"; anything under /nonexistent has no action.
const reviewTarget = (path: string): HandoffReviewTarget | null =>
  path.startsWith('/nonexistent') ? null : { action: handoffReviewAction(path), run: noop }

function Canvas({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="native-chat-appearance bg-chat-canvas p-4 text-sm text-chat-foreground">
      {children}
    </div>
  )
}

function Card(props: {
  card: HandoffCard
  pending?: boolean
  hold?: HandoffSendHold | null
}): React.JSX.Element {
  return (
    <Canvas>
      <NativeChatHandoffCard
        {...props}
        onAct={noop}
        onIgnore={noop}
        reviewTarget={reviewTarget}
        onOpenLink={noop}
      />
    </Canvas>
  )
}

const FULL = [
  'id: pick-hero',
  'title: Pick the hero image',
  'need: Choose which image leads the launch page.',
  'why: Design locks the page on Monday.',
  'step: [x] Open both images',
  'step: Check them at phone size',
  'decide: Lantern | Server rack | Neither',
  'review: design/hero-a.png',
  'link: Figma frame | https://www.figma.com/file/abc/hero',
  'run: cd /Users/me/site && pnpm dev'
].join('\n')

export const open = defineFixture({ width: 560, render: () => <Card card={cardOf(FULL)} /> })

export const picked = defineFixture({
  width: 560,
  render: () => <Card card={{ ...cardOf(FULL), pick: 'Server rack' }} />
})

export const held = defineFixture({
  width: 560,
  render: () => <Card card={{ ...cardOf(FULL), pick: 'Lantern' }} hold={{ kind: 'working' }} />
})

export const choiceHeld = defineFixture({
  width: 560,
  render: () => (
    <Card
      card={cardOf('id: db\ntitle: Pick a database\nneed: Choose one.\ndecide: Postgres | SQLite')}
      hold={{ kind: 'working' }}
    />
  )
})

export const choiceOnly = defineFixture({
  width: 560,
  render: () => (
    <Card
      card={cardOf('id: db\ntitle: Pick a database\nneed: Choose one.\ndecide: Postgres | SQLite')}
    />
  )
})

export const finished = defineFixture({
  width: 560,
  render: () => {
    const card = cardOf(FULL)
    return (
      <Card
        card={{ ...card, pick: 'Lantern', steps: card.steps.map((s) => ({ ...s, isDone: true })) }}
      />
    )
  }
})

export const rows = defineFixture({
  width: 560,
  render: () => (
    <Card
      card={cardOf(
        [
          'id: ship-docs',
          'need: Review the docs, then ship them.',
          'review: README.md',
          'review: scripts/release.sh',
          'review: /Applications/Calculator.app',
          'review: /nonexistent/x.md',
          'link: Pull request 22 | https://github.com/owner/repo/pull/22',
          'link: https://staging.example.com/docs',
          'run: cd /Users/me/project && npm run deploy',
          'run: gh pr merge 22 --squash'
        ].join('\n')
      )}
    />
  )
})

export const longTitle = defineFixture({
  width: 340,
  render: () => (
    <Card
      card={cardOf(
        [
          'id: a-rather-long-kebab-case-handoff-identifier',
          'title: Decide whether the quarterly migration of every customer workspace runs before or after the freeze',
          'need: Pick a slot. Supercalifragilisticexpialidocious-sized-word-without-breaks-to-wrap.',
          'step: Read /Users/me/projects/orca/docs/migrations/2026-12-quarterly-plan.md',
          'decide: Before the freeze, with a rollback window | After the freeze'
        ].join('\n')
      )}
    />
  )
})

export const pendingSend = defineFixture({
  width: 560,
  render: () => (
    <Card
      pending
      card={{ ...cardOf(FULL), steps: cardOf(FULL).steps.map((s) => ({ ...s, isDone: true })) }}
    />
  )
})

export const closedLine = defineFixture({
  width: 560,
  render: () => (
    <Canvas>
      <NativeChatHandoffClosedLine cardId="pick-hero" />
    </Canvas>
  )
})

export const pointerLine = defineFixture({
  width: 560,
  render: () => (
    <Canvas>
      <NativeChatHandoffPointerLine cardId="pick-hero" />
    </Canvas>
  )
})

// The real markdown path: rowKey and sourceLine must find each fence's role in the replay.
const REPLY = [
  'Here is where things stand.',
  '',
  '```handoff',
  'id: pick-hero',
  'need: Choose the hero.',
  'decide: Lantern | Rack',
  '```',
  '',
  'Changed my mind on the options:',
  '',
  '- one list item',
  '',
  '```handoff',
  'id: pick-hero',
  'title: Pick the hero image',
  'need: Choose the hero.',
  'step: Look at both',
  'decide: Lantern | Server rack',
  '```',
  '',
  '```handoff',
  'close: old-brief',
  '```',
  '',
  '```ts',
  'const plain = true',
  '```'
].join('\n')

function InTranscript(): React.JSX.Element {
  const replay = replayCards([{ id: 'm1', role: 'assistant', text: REPLY }])
  const value: HandoffCardsValue = {
    replay,
    cardFor: (id) => replay.cards.find((c) => c.id === id),
    pending: () => false,
    act: noop,
    hidden: () => false,
    ignore: noop,
    hold: null,
    fileLinkContext: null
  }
  return (
    <Canvas>
      <HandoffCardsContext value={value}>
        <NativeChatMarkdown
          rowKey="m1"
          content={REPLY}
          variant="document"
          renderCodeBlock={NativeChatHandoffCodeBlock}
        />
      </HandoffCardsContext>
    </Canvas>
  )
}

export const inTranscript = defineFixture({
  width: 560,
  render: () => <InTranscript />,
  interact: async (frame) => {
    const cards = frame.querySelectorAll('[data-handoff-card]').length
    const code = frame.querySelectorAll('[data-native-chat-code-block]').length
    if (cards !== 1 || code !== 1) {
      console.error(`handoff keying: expected 1 card and 1 code block, got ${cards} and ${code}`)
    }
  }
})
