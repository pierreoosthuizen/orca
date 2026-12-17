import { getMainHttpClient } from '../network/http-client'
import { readOpenAiSpeechApiKey } from './openai-api-key-store'
import { sanitizeOpenAiTranscriptionErrorMessage } from './openai-transcription-client'
import { isReadAloudVoice, READ_ALOUD_MAX_INPUT_CHARS } from '../../shared/speech/read-aloud'

const SPEECH_URL = 'https://api.openai.com/v1/audio/speech'
const SPEECH_MODEL = 'gpt-4o-mini-tts'

const controllers = new Map<string, AbortController>()

function providerErrorMessage(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null || !('error' in data)) {
    return undefined
  }
  const { error } = data
  if (typeof error !== 'object' || error === null || !('message' in error)) {
    return undefined
  }
  return typeof error.message === 'string' ? error.message : undefined
}

export function cancelSpeechSynthesis(requestId: string): void {
  controllers.get(requestId)?.abort(new Error('Read aloud cancelled'))
}

export async function synthesizeSpeech(
  args: { requestId: string; text: string; voice: string },
  externalSignal?: AbortSignal
): Promise<ArrayBuffer> {
  const { requestId, text, voice } = args
  if (typeof text !== 'string' || text.length === 0 || text.length > READ_ALOUD_MAX_INPUT_CHARS) {
    throw new Error('Text to read aloud is empty or too long.')
  }
  if (!isReadAloudVoice(voice)) {
    throw new Error('Unknown read-aloud voice.')
  }

  let apiKey = ''
  try {
    apiKey = await readOpenAiSpeechApiKey()
  } catch {
    throw new Error('OpenAI API key is not configured')
  }

  const controller = new AbortController()
  controllers.set(requestId, controller)
  const onExternalAbort = (): void => controller.abort(externalSignal?.reason)
  if (externalSignal?.aborted) {
    onExternalAbort()
  } else {
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
  }

  try {
    const response = await getMainHttpClient().fetch(SPEECH_URL, {
      method: 'POST',
      // Bearer auth only: keep the provider's cookies out of the shared desktop session.
      credentials: 'omit',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: SPEECH_MODEL,
        voice,
        input: text,
        response_format: 'mp3'
      })
    })
    if (!response.ok) {
      let message = `Speech request failed (${response.status})`
      try {
        const detail = providerErrorMessage(await response.json())
        if (detail) {
          message = detail
        }
      } catch {
        // Keep the status-only message.
      }
      throw new Error(message)
    }
    return await response.arrayBuffer()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(sanitizeOpenAiTranscriptionErrorMessage(message, apiKey))
  } finally {
    externalSignal?.removeEventListener('abort', onExternalAbort)
    controllers.delete(requestId)
  }
}
