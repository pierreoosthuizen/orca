import { useId } from 'react'
import { X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { forShell } from '../../../../../shared/handoff-cards/handoff-card-shell'
import {
  isFinished,
  sendable,
  type HandoffCardClick
} from '../../../../../shared/handoff-cards/handoff-card-model'
import type { HandoffCard } from '../../../../../shared/handoff-cards/handoff-card-parse'
import {
  NativeChatCardActions,
  NativeChatCardFrame,
  NativeChatCardStatus
} from '../NativeChatCardFrame'
import { NativeChatCopyButton } from '../messages/actions/NativeChatCopyButton'
import type { HandoffSendHold } from './handoff-cards-context'

/** What a Review row's button does; null when the path was not found or cannot be acted on here. */
export type HandoffReviewTarget = { action: 'open' | 'text' | 'show'; run: () => void }

export type NativeChatHandoffCardProps = {
  card: HandoffCard
  /** A report is out: every control waits until it shows in the transcript. */
  pending?: boolean
  /** Why sends are held; null or absent when the card can send. */
  hold?: HandoffSendHold | null
  windowsHost?: boolean
  onAct: (click: HandoffCardClick) => void
  reviewTarget: (path: string) => HandoffReviewTarget | null
  onOpenLink: (url: string, event: React.MouseEvent<HTMLElement>) => void
}

function SectionLabel({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="mt-3 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </div>
  )
}

const shortDir = (path: string): string =>
  path.slice(0, Math.max(0, path.lastIndexOf('/'), path.lastIndexOf('\\')))

/** Keys from the text, with a count suffix on repeats, so a repeated step or command keeps its own row. */
function keyedByText<T>(items: T[], text: (item: T) => string) {
  const seen = new Map<string, number>()
  return items.map((item, index) => {
    const value = text(item)
    const count = (seen.get(value) ?? 0) + 1
    seen.set(value, count)
    return { key: count === 1 ? value : `${value}\u0000${count}`, item, index }
  })
}

const baseName = (path: string): string => path.split(/[\\/]/).findLast(Boolean) ?? path

export function NativeChatHandoffCard({
  card,
  pending = false,
  hold = null,
  windowsHost = false,
  onAct,
  reviewTarget,
  onOpenLink
}: NativeChatHandoffCardProps): React.JSX.Element {
  const t = useTranslate()
  const uid = useId()
  const done = card.status === 'done'
  const locked = pending || done
  const choiceOnly = card.options.length > 0 && card.steps.length === 0
  const ticked = card.steps.filter((s) => s.isDone).length
  const canSend = hold === null
  const holdText =
    hold === null
      ? undefined
      : hold.kind === 'blocked'
        ? hold.reason
        : hold.kind === 'working'
          ? t('components.native-chat.handoff.holdWorking', 'Sends are paused while Claude works')
          : t('components.native-chat.handoff.holdBusy', 'Waiting for the last message to send')
  const status = pending ? (
    <NativeChatCardStatus tone="muted">
      {t('components.native-chat.handoff.sending', 'Sending')}
    </NativeChatCardStatus>
  ) : done ? (
    <NativeChatCardStatus tone="muted">
      {t('components.native-chat.handoff.done', 'Done')}
    </NativeChatCardStatus>
  ) : null
  const close = locked ? null : (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      disabled={!canSend}
      aria-label={t('components.native-chat.handoff.closeCard', 'Close card')}
      title={holdText ?? t('components.native-chat.handoff.closeCard', 'Close card')}
      onClick={() => onAct({ kind: 'close' })}
    >
      <X />
    </Button>
  )
  const hint =
    holdText && !locked ? (
      <span className="min-w-0 flex-1 text-xs text-muted-foreground">{holdText}</span>
    ) : undefined
  const footer =
    !done && (sendable(card) || hint) ? (
      <NativeChatCardActions start={hint}>
        {sendable(card) ? (
          <Button
            type="button"
            size="sm"
            disabled={locked || !canSend}
            title={holdText}
            onClick={() => onAct({ kind: 'send' })}
          >
            {isFinished(card)
              ? t('components.native-chat.handoff.sendAndClose', 'Send and close')
              : t('components.native-chat.handoff.send', 'Send')}
          </Button>
        ) : null}
      </NativeChatCardActions>
    ) : undefined

  return (
    <div
      data-handoff-card={card.id}
      data-native-chat-find-skip
      tabIndex={-1}
      dir="auto"
      className="my-3 rounded-xl focus-visible:outline-none"
    >
      <NativeChatCardFrame
        heading={
          <>
            {t('components.native-chat.handoff.heading', 'Handoff')}
            {' · '}
            <span className="font-mono">{card.id}</span>
          </>
        }
        status={status}
        trailing={close}
        title={card.title}
        label={card.title}
        footer={footer}
      >
        {card.need ? (
          <>
            <SectionLabel>
              {t('components.native-chat.handoff.need', 'What is needed')}
            </SectionLabel>
            <p className="mt-0.5 [overflow-wrap:anywhere]">{card.need}</p>
          </>
        ) : null}
        {card.why ? (
          <>
            <SectionLabel>{t('components.native-chat.handoff.why', 'Why')}</SectionLabel>
            <p className="mt-0.5 [overflow-wrap:anywhere]">{card.why}</p>
          </>
        ) : null}
        {card.steps.length > 0 ? (
          <>
            <SectionLabel>
              {t('components.native-chat.handoff.steps', 'Steps')}
              <span className="ml-2 font-normal normal-case tracking-normal">
                {t('components.native-chat.handoff.stepsDone', '{{done}} of {{total}} done', {
                  done: ticked,
                  total: card.steps.length
                })}
              </span>
            </SectionLabel>
            <ul className="mt-1 space-y-1">
              {keyedByText(card.steps, (step) => step.text).map(({ key, item: step, index }) => (
                <li key={key} className="flex items-start gap-2">
                  <Checkbox
                    id={`${uid}-step-${index}`}
                    checked={step.isDone}
                    disabled={locked}
                    onCheckedChange={() => onAct({ kind: 'tick', index })}
                    className="mt-0.5"
                  />
                  <label
                    htmlFor={`${uid}-step-${index}`}
                    className={cn(
                      'min-w-0 [overflow-wrap:anywhere]',
                      step.isDone && 'text-muted-foreground line-through'
                    )}
                  >
                    {step.text}
                  </label>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {card.options.length > 0 ? (
          <>
            <SectionLabel>{t('components.native-chat.handoff.decide', 'Decide')}</SectionLabel>
            <ToggleGroup
              type="single"
              variant="chip-filter"
              size="sm"
              spacing={2}
              value={card.pick ?? ''}
              disabled={locked || (choiceOnly && !canSend)}
              aria-label={t('components.native-chat.handoff.decide', 'Decide')}
              onValueChange={(option) =>
                onAct({ kind: 'pick', option: option || (card.pick ?? '') })
              }
              className="mt-1 flex w-full flex-wrap"
            >
              {card.options.map((option) => (
                <ToggleGroupItem
                  key={option}
                  value={option}
                  title={choiceOnly ? holdText : undefined}
                  className="h-auto min-h-8 max-w-full whitespace-normal"
                >
                  {option}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </>
        ) : null}
        {card.reviews.length > 0 ? (
          <>
            <SectionLabel>{t('components.native-chat.handoff.review', 'Review')}</SectionLabel>
            <ul className="mt-1 space-y-1">
              {card.reviews.map((path) => {
                const target = reviewTarget(path)
                const dir = shortDir(path)
                return (
                  <li key={path} className="flex min-w-0 items-center gap-2">
                    {target ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={target.run}
                        className="shrink-0"
                      >
                        {target.action === 'show'
                          ? t('components.native-chat.handoff.show', 'Show')
                          : t('components.native-chat.handoff.open', 'Open')}
                      </Button>
                    ) : null}
                    <span className="min-w-0 truncate" title={path}>
                      <span className="font-medium">{baseName(path)}</span>
                      {dir ? (
                        <span className="ml-2 font-mono text-xs text-muted-foreground">{dir}</span>
                      ) : null}
                    </span>
                  </li>
                )
              })}
            </ul>
          </>
        ) : null}
        {card.links.length > 0 ? (
          <>
            <SectionLabel>{t('components.native-chat.handoff.links', 'Links')}</SectionLabel>
            <ul className="mt-1 space-y-1">
              {card.links.map((link) => {
                const bare = link.url.replace(/^https?:\/\/(www\.)?/, '')
                return (
                  <li key={link.url} className="flex min-w-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={(event) => onOpenLink(link.url, event)}
                      className="shrink-0"
                    >
                      {t('components.native-chat.handoff.open', 'Open')}
                    </Button>
                    <span className="min-w-0 truncate" title={link.url}>
                      <span className="font-medium">{link.label}</span>
                      {link.label !== bare ? (
                        <span className="ml-2 font-mono text-xs text-muted-foreground">
                          {link.url.replace(/^https?:\/\//, '')}
                        </span>
                      ) : null}
                    </span>
                  </li>
                )
              })}
            </ul>
          </>
        ) : null}
        {card.runs.length > 0 ? (
          <>
            <SectionLabel>{t('components.native-chat.handoff.run', 'Run')}</SectionLabel>
            <ul className="mt-1 space-y-1.5">
              {keyedByText(card.runs, (command) => command).map(({ key, item: command }) => {
                const shown = forShell(command, windowsHost ? 'windows' : undefined)
                return (
                  <li
                    key={key}
                    dir="ltr"
                    className="flex min-w-0 items-start rounded-lg border border-chat-code-border bg-chat-code-surface"
                  >
                    <pre className="scrollbar-sleek m-0 min-w-0 flex-1 overflow-x-auto px-3 py-1.5 font-mono text-chat-code text-chat-code-foreground">
                      {shown}
                    </pre>
                    <div className="shrink-0 p-1">
                      <NativeChatCopyButton
                        text={shown}
                        label={t('components.native-chat.handoff.copy', 'Copy')}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        ) : null}
      </NativeChatCardFrame>
    </div>
  )
}

/** A `close:`-only block. */
export function NativeChatHandoffClosedLine({ cardId }: { cardId: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <p data-native-chat-find-skip className="my-3 text-xs text-chat-foreground-faint">
      {t('components.native-chat.handoff.closedLine', 'Handoff {{id}} closed', { id: cardId })}
    </p>
  )
}

/** An older block for a card a later block rewrote. */
export function NativeChatHandoffPointerLine({ cardId }: { cardId: string }): React.JSX.Element {
  const t = useTranslate()
  return (
    <p data-native-chat-find-skip className="my-3 text-xs text-chat-foreground-faint">
      {t('components.native-chat.handoff.pointerLine', 'Handoff {{id}} · updated below', {
        id: cardId
      })}
    </p>
  )
}
