import { requestSpeech } from './openai-speech-synthesis'
import {
  resolveOpenAiCompatibleTtsProviderInput,
  saveOpenAiCompatibleTtsProvider,
  summarizeOpenAiCompatibleTtsProvider
} from './openai-compatible-tts-provider-store'
import { openAiCompatibleSpeechUrl } from '../../shared/speech/openai-compatible-speech-url'
import type {
  ReadAloudCompatibleProvider,
  ReadAloudCompatibleProviderSummary
} from '../../shared/speech/read-aloud'

const VERIFY_TEXT = 'Read aloud is ready.'
const VERIFY_TIMEOUT_MS = 15_000

/**
 * Speaks one short line through the unsaved input and saves only if audio comes back. Stricter than
 * the transcription provider's check on purpose: a read-aloud server that cannot speak is useless.
 */
export async function saveVerifiedReadAloudCompatibleProvider(
  input: ReadAloudCompatibleProvider
): Promise<{ summary: ReadAloudCompatibleProviderSummary; audio: ArrayBuffer }> {
  const provider = await resolveOpenAiCompatibleTtsProviderInput(input)
  const signal = AbortSignal.timeout(VERIFY_TIMEOUT_MS)
  let audio: ArrayBuffer
  try {
    audio = await requestSpeech(
      {
        url: openAiCompatibleSpeechUrl(provider.baseUrl),
        model: provider.model,
        apiKey: provider.apiKey,
        voice: provider.voice
      },
      VERIFY_TEXT,
      signal
    )
  } catch (error) {
    if (signal.aborted) {
      throw new Error('The server did not answer within 15 seconds')
    }
    throw error
  }
  if (audio.byteLength === 0) {
    throw new Error('The server returned no audio')
  }
  await saveOpenAiCompatibleTtsProvider(provider)
  const summary = await summarizeOpenAiCompatibleTtsProvider()
  if (!summary) {
    throw new Error('Could not save the read-aloud server')
  }
  return { summary, audio }
}
