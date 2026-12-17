import { useId } from 'react'
import { CheckCircle2, Unlink } from 'lucide-react'
import type { VoiceSettings } from '../../../../../shared/speech/speech-types'
import {
  DEFAULT_READ_ALOUD_SPEED,
  DEFAULT_READ_ALOUD_VOICE,
  READ_ALOUD_SPEEDS,
  READ_ALOUD_VOICES,
  isReadAloudVoice
} from '../../../../../shared/speech/read-aloud'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'

type VoiceReadAloudSettingsProps = {
  voiceSettings: VoiceSettings
  pending: boolean
  onConfigure: () => void
  onClear: () => void
  onUpdateVoiceSettings: (updates: Partial<VoiceSettings>) => void
}

export function VoiceReadAloudSettings({
  voiceSettings,
  pending,
  onConfigure,
  onClear,
  onUpdateVoiceSettings
}: VoiceReadAloudSettingsProps): React.JSX.Element {
  const t = useTranslate()
  const voiceLabelId = useId()
  const speedLabelId = useId()
  const configured = voiceSettings.openAiApiKeyConfigured
  const voice = isReadAloudVoice(voiceSettings.readAloudVoice)
    ? voiceSettings.readAloudVoice
    : DEFAULT_READ_ALOUD_VOICE
  const speed = voiceSettings.readAloudSpeed ?? DEFAULT_READ_ALOUD_SPEED

  return (
    <SettingsGroup title={t('components.settings.voice.readAloud.title', 'Read aloud')}>
      <SettingsRow
        label={t('components.settings.voice.readAloud.keyLabel', 'OpenAI speech')}
        description={
          configured
            ? t(
                'components.settings.voice.readAloud.keyConfigured',
                'API key saved. Reply text is sent to OpenAI only to be spoken.'
              )
            : t(
                'components.settings.voice.readAloud.keyMissing',
                'Add an OpenAI API key to read chat replies aloud.'
              )
        }
        control={
          <div className="flex items-center gap-2">
            {configured ? <CheckCircle2 className="size-4 text-muted-foreground" /> : null}
            <Button variant="outline" size="sm" disabled={pending} onClick={onConfigure}>
              {configured
                ? t('components.settings.voice.readAloud.change', 'Change key')
                : t('components.settings.voice.readAloud.add', 'Add key')}
            </Button>
            {configured ? (
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={pending}
                onClick={onClear}
                aria-label={t('components.settings.voice.readAloud.remove', 'Remove key')}
              >
                <Unlink className="size-3.5" />
              </Button>
            ) : null}
          </div>
        }
      />
      <SettingsRow
        label={t('components.settings.voice.readAloud.voiceLabel', 'Voice')}
        labelId={voiceLabelId}
        control={
          <Select
            value={voice}
            onValueChange={(value) => onUpdateVoiceSettings({ readAloudVoice: value })}
          >
            <SelectTrigger size="sm" className="min-w-32" aria-labelledby={voiceLabelId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {READ_ALOUD_VOICES.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
      <SettingsRow
        label={t('components.settings.voice.readAloud.speedLabel', 'Speed')}
        labelId={speedLabelId}
        control={
          <Select
            value={String(speed)}
            onValueChange={(value) => onUpdateVoiceSettings({ readAloudSpeed: Number(value) })}
          >
            <SelectTrigger size="sm" className="min-w-32" aria-labelledby={speedLabelId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {READ_ALOUD_SPEEDS.map((value) => (
                <SelectItem key={value} value={String(value)}>
                  {`${value}×`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />
    </SettingsGroup>
  )
}
