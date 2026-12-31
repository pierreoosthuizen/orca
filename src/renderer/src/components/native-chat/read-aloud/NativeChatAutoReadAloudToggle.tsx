import { useContext } from 'react'
import { AudioLines } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { autoReadAloud, AutoReadAloudSessionContext, useAutoReadAloudOn } from './auto-read-aloud'
import { showNotReadyToast } from './read-aloud-support'

/** Composer under-row switch: read this chat's replies aloud as each turn ends, until the chat is left. */
export function NativeChatAutoReadAloudToggle(): React.JSX.Element | null {
  const t = useTranslate()
  const sessionId = useContext(AutoReadAloudSessionContext)
  const on = useAutoReadAloudOn(sessionId)
  if (sessionId === null || !window.api?.speech?.synthesize) {
    return null
  }
  const label = on
    ? t('components.native-chat.autoReadAloudToggle.turnOff', 'Stop reading replies automatically')
    : t('components.native-chat.autoReadAloudToggle.turnOn', 'Read replies automatically')
  const toggle = (): void => {
    if (on) {
      autoReadAloud.turnOff(sessionId)
      return
    }
    autoReadAloud.turnOn(sessionId)
    void window.api.speech
      .getReadAloudReadiness?.()
      .then((readiness) => {
        if (!readiness.ready) {
          autoReadAloud.turnOff(sessionId)
          showNotReadyToast(readiness.reason)
        }
      })
      .catch(() => {})
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-5.5 shrink-0 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
          aria-label={t(
            'components.native-chat.autoReadAloudToggle.turnOn',
            'Read replies automatically'
          )}
          aria-pressed={on}
          onClick={toggle}
        >
          <AudioLines className="size-3" aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
