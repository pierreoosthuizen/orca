import { getMainHttpClient } from '../network/http-client'
import { hasOpenAiSpeechApiKey, readOpenAiSpeechApiKey } from './openai-api-key-store'
import { sanitizeOpenAiTranscriptionErrorMessage } from './openai-transcription-client'
import {
  canReadOpenAiCompatibleTtsProvider,
  readOpenAiCompatibleTtsProvider
} from './openai-compatible-tts-provider-store'
import { openAiCompatibleSpeechUrl } from '../../shared/speech/openai-compatible-speech-url'
import {
  DEFAULT_READ_ALOUD_MODEL,
  READ_ALOUD_MAX_INPUT_CHARS,
  isReadAloudModel,
  resolveReadAloudVoice,
  type ReadAloudReadiness
} from '../../shared/speech/read-aloud'
import type { VoiceSettings } from '../../shared/speech/speech-types'

const OPENAI_SPEECH_URL = 'https://api.openai.com/v1/audio/speech'

export type SynthesisTarget = { url: string; model: string; apiKey: string; voice: string }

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

/** Reads provider, model and voice from settings here, so the renderer never chooses where text goes. */
export async function resolveSynthesisTarget(
  voice: VoiceSettings | undefined
): Promise<SynthesisTarget> {
  if (voice?.readAloudProvider === 'openai-compatible') {
    const provider = await readOpenAiCompatibleTtsProvider().catch(() => null)
    if (!provider) {
      throw new Error('OpenAI-compatible read-aloud server is not set up')
    }
    return {
      url: openAiCompatibleSpeechUrl(provider.baseUrl),
      model: provider.model,
      apiKey: provider.apiKey,
      voice: provider.voice
    }
  }
  const model = isReadAloudModel(voice?.readAloudModel)
    ? voice.readAloudModel
    : DEFAULT_READ_ALOUD_MODEL
  let apiKey: string
  try {
    apiKey = await readOpenAiSpeechApiKey()
  } catch {
    throw new Error('OpenAI API key is not configured')
  }
  return {
    url: OPENAI_SPEECH_URL,
    model,
    apiKey,
    voice: resolveReadAloudVoice(voice?.readAloudVoice, model)
  }
}

/** A keyless compatible server is ready; OpenAI needs its key. */
export async function getReadAloudReadiness(
  voice: VoiceSettings | undefined
): Promise<ReadAloudReadiness> {
  if (voice?.readAloudProvider === 'openai-compatible') {
    const ready = await canReadOpenAiCompatibleTtsProvider().catch(() => false)
    return { ready, reason: ready ? null : 'no-compatible-provider' }
  }
  const ready = await hasOpenAiSpeechApiKey().catch(() => false)
  return { ready, reason: ready ? null : 'no-openai-key' }
}

/** One speech request; the key goes only to the target's own URL, and a keyless server gets no header. */
export async function requestSpeech(
  target: SynthesisTarget,
  text: string,
  signal: AbortSignal
): Promise<ArrayBuffer> {
  try {
    const response = await getMainHttpClient().fetch(target.url, {
      method: 'POST',
      // Bearer auth only: keep the provider's cookies out of the shared desktop session.
      credentials: 'omit',
      signal,
      headers: {
        'Content-Type': 'application/json',
        ...(target.apiKey ? { Authorization: `Bearer ${target.apiKey}` } : {})
      },
      body: JSON.stringify({
        model: target.model,
        voice: target.voice,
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
    throw new Error(sanitizeOpenAiTranscriptionErrorMessage(message, target.apiKey))
  }
}

export function cancelSpeechSynthesis(requestId: string): void {
  controllers.get(requestId)?.abort(new Error('Read aloud cancelled'))
}

export async function synthesizeSpeech(
  args: { requestId: string; text: string },
  voice: VoiceSettings | undefined,
  externalSignal?: AbortSignal
): Promise<ArrayBuffer> {
  const { requestId, text } = args
  if (typeof text !== 'string' || text.length === 0 || text.length > READ_ALOUD_MAX_INPUT_CHARS) {
    throw new Error('Text to read aloud is empty or too long.')
  }
  // Registered before the key read, so a cancel during that await still aborts the request.
  const controller = new AbortController()
  controllers.set(requestId, controller)
  const onExternalAbort = (): void => controller.abort(externalSignal?.reason)
  if (externalSignal?.aborted) {
    onExternalAbort()
  } else {
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
  }

  try {
    const target = await resolveSynthesisTarget(voice)
    controller.signal.throwIfAborted()
    return await requestSpeech(target, text, controller.signal)
  } finally {
    externalSignal?.removeEventListener('abort', onExternalAbort)
    controllers.delete(requestId)
  }
}
