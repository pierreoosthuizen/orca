import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store/index'
import { openVoiceSettings } from '../../dictation/dictation-toasts'
import {
  DEFAULT_READ_ALOUD_SPEED,
  DEFAULT_READ_ALOUD_VOICE,
  isReadAloudVoice
} from '../../../../../shared/speech/read-aloud'

export function voiceSettings(): { voice: string; speed: number } {
  const voice = useAppStore.getState().settings?.voice
  return {
    voice: isReadAloudVoice(voice?.readAloudVoice)
      ? voice.readAloudVoice
      : DEFAULT_READ_ALOUD_VOICE,
    speed: voice?.readAloudSpeed ?? DEFAULT_READ_ALOUD_SPEED
  }
}

export function ipcMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  return message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')
}

export function showNoKeyToast(): void {
  toast.error(
    translate(
      'components.native-chat.readAloudNoKey',
      'Add an OpenAI key in Settings → Voice to read replies aloud'
    ),
    {
      action: {
        label: translate('components.native-chat.readAloudOpenSettings', 'Open Settings'),
        onClick: openVoiceSettings
      }
    }
  )
}
