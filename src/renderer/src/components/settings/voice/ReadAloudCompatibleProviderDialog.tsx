import { useEffect, useState } from 'react'
import { Loader2, Lock } from 'lucide-react'
import { Button } from '../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../ui/dialog'
import { Input } from '../../ui/input'
import { Label } from '../../ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { readIpcErrorMessage } from '@/runtime/errors/ipc-error'
import type { ReadAloudCompatibleProviderSummary } from '../../../../../shared/speech/read-aloud'
import { isSameReadAloudEndpoint } from '../../../../../shared/speech/openai-compatible-speech-url'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: (summary: ReadAloudCompatibleProviderSummary) => void
}

/** Separate from the transcription provider's dialog: that slot holds a transcription model. */
export function ReadAloudCompatibleProviderDialog({
  open,
  onOpenChange,
  onSaved
}: Props): React.JSX.Element {
  const t = useTranslate()
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [voice, setVoice] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [saved, setSaved] = useState<ReadAloudCompatibleProviderSummary | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    let cancelled = false
    setApiKey('')
    setError(null)
    void window.api.speech
      .getReadAloudCompatibleProvider?.()
      .then((summary) => {
        if (cancelled) {
          return
        }
        setBaseUrl(summary?.baseUrl ?? '')
        setModel(summary?.model ?? '')
        setVoice(summary?.voice ?? '')
        setSaved(summary)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open])

  const canSave = !pending && baseUrl.trim() !== '' && model.trim() !== '' && voice.trim() !== ''
  const keepsSavedKey = saved?.hasApiKey === true && isSameReadAloudEndpoint(saved.baseUrl, baseUrl)

  const save = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!canSave || !window.api.speech.saveReadAloudCompatibleProvider) {
      return
    }
    setPending(true)
    setError(null)
    try {
      const { summary, audio } = await window.api.speech.saveReadAloudCompatibleProvider({
        baseUrl,
        model,
        apiKey,
        voice
      })
      const url = URL.createObjectURL(new Blob([new Uint8Array(audio)], { type: 'audio/mpeg' }))
      const sample = new Audio(url)
      const release = (): void => URL.revokeObjectURL(url)
      sample.onended = release
      sample.onerror = release
      void sample.play().catch(release)
      onSaved(summary)
      onOpenChange(false)
    } catch (err) {
      setError(
        readIpcErrorMessage(err) ??
          t('components.settings.voice.readAloud.dialog.failed', 'Could not verify the server')
      )
    }
    setPending(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t('components.settings.voice.readAloud.dialog.title', 'Read-aloud server')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'components.settings.voice.readAloud.dialog.description',
              'Reply text goes here only when this provider is selected. Saving speaks one short line to check the server.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(event) => void save(event)}>
          <div className="space-y-2">
            <Label htmlFor="read-aloud-base-url">
              {t('components.settings.voice.readAloud.dialog.baseUrl', 'Base URL')}
            </Label>
            <Input
              id="read-aloud-base-url"
              value={baseUrl}
              placeholder={t(
                'components.settings.voice.readAloud.dialog.baseUrlPlaceholder',
                'http://localhost:8880/v1'
              )}
              spellCheck={false}
              disabled={pending}
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="read-aloud-model">
              {t('components.settings.voice.readAloud.dialog.model', 'Model')}
            </Label>
            <Input
              id="read-aloud-model"
              value={model}
              placeholder={t(
                'components.settings.voice.readAloud.dialog.modelPlaceholder',
                'kokoro'
              )}
              spellCheck={false}
              disabled={pending}
              onChange={(event) => setModel(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="read-aloud-voice">
              {t('components.settings.voice.readAloud.dialog.voice', 'Voice')}
            </Label>
            <Input
              id="read-aloud-voice"
              value={voice}
              placeholder={t(
                'components.settings.voice.readAloud.dialog.voicePlaceholder',
                'af_bella'
              )}
              spellCheck={false}
              disabled={pending}
              onChange={(event) => setVoice(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="read-aloud-api-key">
              {t('components.settings.voice.readAloud.dialog.apiKey', 'API Key')}
            </Label>
            <Input
              id="read-aloud-api-key"
              type="password"
              value={apiKey}
              placeholder={
                keepsSavedKey
                  ? t('components.settings.voice.readAloud.dialog.keySaved', 'Saved key kept')
                  : t(
                      'components.settings.voice.readAloud.dialog.keyOptional',
                      'Optional for local servers'
                    )
              }
              disabled={pending}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
            <Lock className="size-3 shrink-0" />
            {t(
              'components.settings.voice.readAloud.dialog.stored',
              'Saved encrypted in ~/.orca when Electron encrypted storage is available.'
            )}
          </p>
          {error ? (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={!canSave}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
              {t('components.settings.voice.readAloud.dialog.save', 'Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
