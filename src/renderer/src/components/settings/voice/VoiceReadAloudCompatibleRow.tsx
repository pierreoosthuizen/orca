import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Unlink } from 'lucide-react'
import type { ReadAloudCompatibleProviderSummary } from '../../../../../shared/speech/read-aloud'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { Button } from '../../ui/button'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { ReadAloudCompatibleProviderDialog } from './ReadAloudCompatibleProviderDialog'

export function VoiceReadAloudCompatibleRow(): React.JSX.Element {
  const t = useTranslate()
  const [summary, setSummary] = useState<ReadAloudCompatibleProviderSummary | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const refresh = useCallback((): void => {
    void window.api.speech
      .getReadAloudCompatibleProvider?.()
      .then(setSummary)
      .catch(() => {})
  }, [])

  useEffect(refresh, [refresh])

  const clear = async (): Promise<void> => {
    try {
      await window.api.speech.clearReadAloudCompatibleProvider?.()
      setSummary(null)
    } catch (error) {
      toast.error(
        readIpcErrorMessage(error) ??
          t('components.settings.voice.readAloud.removeFailed', 'Could not remove the server')
      )
    }
  }

  return (
    <>
      <SettingsRow
        label={t('components.settings.voice.readAloud.serverLabel', 'Server')}
        description={
          summary
            ? `${summary.baseUrl} · ${summary.model} · ${summary.voice}`
            : t(
                'components.settings.voice.readAloud.serverMissing',
                'Set up a server that offers /audio/speech, such as a local Kokoro server.'
              )
        }
        control={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
              {summary
                ? t('components.settings.voice.readAloud.serverChange', 'Change')
                : t('components.settings.voice.readAloud.serverSetUp', 'Set up')}
            </Button>
            {summary ? (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => void clear()}
                aria-label={t('components.settings.voice.readAloud.serverRemove', 'Remove server')}
              >
                <Unlink className="size-3.5" />
              </Button>
            ) : null}
          </div>
        }
      />
      <ReadAloudCompatibleProviderDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={setSummary}
      />
    </>
  )
}
