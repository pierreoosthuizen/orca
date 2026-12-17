import type { IpcHandleRegistrar } from './lazy-ipc-handle-group'
import type { Store } from '../persistence/loading-store/store'
import { abortWhenRendererGone } from './renderer-requests/renderer-lifetime-abort'
import {
  cancelSpeechSynthesis,
  getReadAloudReadiness,
  synthesizeSpeech
} from '../speech/openai-speech-synthesis'
import {
  clearOpenAiCompatibleTtsProvider,
  summarizeOpenAiCompatibleTtsProvider
} from '../speech/openai-compatible-tts-provider-store'
import { saveVerifiedReadAloudCompatibleProvider } from '../speech/openai-compatible-tts-provider-verification'
import type { ReadAloudCompatibleProvider } from '../../shared/speech/read-aloud'

export function registerSpeechSynthesisHandlers(ipc: IpcHandleRegistrar, store: Store): void {
  ipc.handle(
    'speech:synthesize',
    async (event, args: { requestId: string; text: string }): Promise<ArrayBuffer> => {
      const lifetime = abortWhenRendererGone(event.sender)
      try {
        return await synthesizeSpeech(
          { requestId: String(args?.requestId), text: args?.text },
          store.getSettings().voice,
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
  ipc.handle('speech:getReadAloudReadiness', () => getReadAloudReadiness(store.getSettings().voice))
  ipc.handle('speech:getReadAloudCompatibleProvider', async () => {
    try {
      return await summarizeOpenAiCompatibleTtsProvider()
    } catch {
      return null
    }
  })
  ipc.handle(
    'speech:saveReadAloudCompatibleProvider',
    (_event, input: ReadAloudCompatibleProvider) => saveVerifiedReadAloudCompatibleProvider(input)
  )
  ipc.handle('speech:clearReadAloudCompatibleProvider', () => clearOpenAiCompatibleTtsProvider())
}
