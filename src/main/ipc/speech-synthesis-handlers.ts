import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import { abortWhenRendererGone } from './renderer-requests/renderer-lifetime-abort'
import { cancelSpeechSynthesis, synthesizeSpeech } from '../speech/openai-speech-synthesis'

export function registerSpeechSynthesisHandlers(ipc: IpcHandleRegistrar): void {
  ipc.handle(
    'speech:synthesize',
    async (
      event,
      args: { requestId: string; text: string; voice: string }
    ): Promise<ArrayBuffer> => {
      const lifetime = abortWhenRendererGone(event.sender)
      try {
        return await synthesizeSpeech(
          { requestId: String(args?.requestId), text: args?.text, voice: args?.voice },
          lifetime.signal
        )
      } finally {
        lifetime.dispose()
      }
    }
  )
  ipc.handle('speech:cancelSynthesis', (_event, requestId: unknown) => {
    if (typeof requestId === 'string') {
      cancelSpeechSynthesis(requestId)
    }
  })
}
