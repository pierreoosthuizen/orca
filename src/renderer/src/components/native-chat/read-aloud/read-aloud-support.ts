import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store/index'
import { openVoiceSettings } from '../../dictation/dictation-toasts'
import { DEFAULT_READ_ALOUD_SPEED } from '../../../../../shared/speech/read-aloud'

export function voiceSettings(): { speed: number } {
  return {
    speed: useAppStore.getState().settings?.voice?.readAloudSpeed ?? DEFAULT_READ_ALOUD_SPEED
  }
}

export function readAloudEnabled(): boolean {
  return useAppStore.getState().settings?.voice?.readAloudEnabled !== false
}

export function ipcMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  return message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')
}

export function showNotReadyToast(reason: 'no-openai-key' | 'no-compatible-provider' | null): void {
  const message =
    reason === 'no-compatible-provider'
      ? translate(
          'components.native-chat.readAloudNoProvider',
          'Set up an OpenAI-compatible server in Settings → Voice to read replies aloud'
        )
      : translate(
          'components.native-chat.readAloudNoKey',
          'Add an OpenAI key in Settings → Voice to read replies aloud'
        )
  toast.error(message, {
    action: {
      label: translate('components.native-chat.readAloudOpenSettings', 'Open Settings'),
      onClick: openVoiceSettings
    }
  })
}
