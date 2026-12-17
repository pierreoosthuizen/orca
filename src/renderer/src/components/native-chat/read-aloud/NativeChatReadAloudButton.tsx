import { useEffect, useSyncExternalStore } from 'react'
import { Square, Volume2 } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '../../../i18n/use-translate'
import { readAloudPlayer } from './read-aloud-player'

/** Reads the one row Scroll to top jumps to; hidden where the host has no speech synthesis. */
export function NativeChatReadAloudButton({
  messageId,
  rowRef
}: {
  messageId: string
  rowRef: React.RefObject<HTMLDivElement | null>
}): React.JSX.Element {
  const t = useTranslate()
  const { messageId: activeId, status } = useSyncExternalStore(
    readAloudPlayer.subscribe,
    readAloudPlayer.getSnapshot
  )
  const active = activeId === messageId && status !== 'idle'

  useEffect(() => {
    readAloudPlayer.attachRow(messageId, rowRef.current)
    return () => readAloudPlayer.attachRow(messageId, null)
  }, [messageId, rowRef])

  const label = active
    ? t('components.native-chat.stopReading', 'Stop reading')
    : t('components.native-chat.readAloud', 'Read aloud')
  const Icon = active ? Square : Volume2
  return (
    <Tooltip>
      <TooltipTrigger asChild aria-describedby={undefined}>
        <button
          type="button"
          onClick={() => {
            const row = rowRef.current
            // Words still fading in are not settled DOM yet.
            if (!active && row?.querySelector('[data-word-group]')) {
              return
            }
            readAloudPlayer.toggle(messageId, row)
          }}
          aria-label={label}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-chat-hint transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
