import { Volume2, VolumeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'

/** Composer under-row switch for the Read aloud button on replies; same setting as Settings → Voice. */
export function NativeChatReadAloudToggle(): React.JSX.Element | null {
  const t = useTranslate()
  const voice = useAppStoreKey('settings', (settings) => settings?.voice)
  const enabled = voice?.readAloudEnabled !== false
  if (!window.api?.speech?.synthesize) {
    return null
  }
  const label = enabled
    ? t('components.native-chat.readAloudToggle.turnOff', 'Hide Read aloud on replies')
    : t('components.native-chat.readAloudToggle.turnOn', 'Show Read aloud on replies')
  const toggle = (): void => {
    if (!voice) {
      return
    }
    void appStoreActions.updateSettings({ voice: { ...voice, readAloudEnabled: !enabled } })
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="h-5.5 shrink-0"
          aria-label={label}
          aria-pressed={enabled}
          onClick={toggle}
        >
          {enabled ? (
            <Volume2 className="size-3" aria-hidden />
          ) : (
            <VolumeOff className="size-3 opacity-60" aria-hidden />
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
