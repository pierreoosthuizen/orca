import { Inbox } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

/** Marks a chat, or a workspace holding one, that reads the shared inbox of a registered peer; renders nothing for no peers. */
export function InboxHolderMark({
  peers,
  className
}: {
  peers: string
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  if (peers === '') {
    return null
  }
  const label = t(
    'auto.components.peerInbox.InboxHolderMark.holdsInbox',
    'Holds the {{value0}} inbox',
    {
      value0: peers
    }
  )
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-inbox-holder-indicator=""
      className={cn(
        'inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground/70',
        className
      )}
    >
      <Inbox className="size-3" aria-hidden="true" />
    </span>
  )
}
