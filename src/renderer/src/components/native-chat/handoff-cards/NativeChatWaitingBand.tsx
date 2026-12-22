import { useLayoutEffect, useRef } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import { invalidateNativeChatDockFit } from '../pane/dock/native-chat-dock-fit'

/** "Waiting on you" above the composer while handoff cards are open; folds with the queue when short of room. */
export function NativeChatWaitingBand({
  count,
  oldestTitle,
  onShow,
  onIgnore
}: {
  count: number
  oldestTitle: string
  onShow: () => void
  /** Absent while the named card has a report out. */
  onIgnore?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const regionRef = useRef<HTMLDivElement>(null)
  const shown = count > 0
  // A band coming or going changes no observed box, so it asks the dock to re-fit.
  useLayoutEffect(() => {
    const root = regionRef.current?.closest<HTMLElement>('[data-native-chat-root]')
    if (root) {
      invalidateNativeChatDockFit(root)
    }
    return () => {
      if (root) {
        invalidateNativeChatDockFit(root)
      }
    }
  }, [shown])
  return (
    <div
      ref={regionRef}
      aria-live="polite"
      data-native-chat-waiting-band={shown ? '' : undefined}
      className="relative shrink-0 [[data-native-chat-dock-fit~=queue]_&]:hidden"
    >
      {shown ? (
        <div className="@container shrink-0 bg-chat-pane px-3 pt-2 sm:px-4">
          <div className="mx-auto flex w-full max-w-(--chat-content-max-width) min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/50 py-1 pr-1 pl-3 text-xs text-muted-foreground shadow-xs">
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium text-foreground">
                {t(
                  'components.native-chat.handoff.bandCount',
                  'Waiting on you: {{count}} handoffs',
                  {
                    count,
                    defaultValue_one: 'Waiting on you: {{count}} handoff'
                  }
                )}
              </span>
              {oldestTitle ? <span>{` · ${oldestTitle}`}</span> : null}
            </span>
            <Button type="button" variant="ghost" size="xs" onClick={onShow} className="shrink-0">
              {t('components.native-chat.handoff.bandShow', 'Show')}
            </Button>
            {onIgnore ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                // The next handoff slides under the pointer and there is no undo.
                onClick={(event) => event.detail <= 1 && onIgnore()}
                onKeyDown={(event) => event.repeat && event.preventDefault()}
                className="shrink-0"
              >
                {t('components.native-chat.handoff.ignore', 'Ignore')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
