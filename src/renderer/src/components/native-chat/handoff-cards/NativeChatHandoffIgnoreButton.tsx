import { useRef } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'

/** Ignore, on a card and on the waiting band. There is no undo, so one press acts once. */
export function NativeChatHandoffIgnoreButton({
  onIgnore,
  className
}: {
  onIgnore: () => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const armed = useRef(false)
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className={className}
      // A double-click's second click lands on the handoff that slid into place.
      onClick={(event) => event.detail <= 1 && onIgnore()}
      // Enter acts on release, so no key repeat reaches the message box that takes focus.
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          armed.current = armed.current || !event.repeat
        }
      }}
      onKeyUp={(event) => {
        if (event.key === 'Enter' && armed.current) {
          armed.current = false
          onIgnore()
        }
      }}
      onBlur={() => {
        armed.current = false
      }}
    >
      {t('components.native-chat.handoff.ignore', 'Ignore')}
    </Button>
  )
}
