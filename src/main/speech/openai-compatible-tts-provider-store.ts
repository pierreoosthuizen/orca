import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { createEncryptedApiKeyFileStore } from '../credentials/encrypted-api-key-file-store'
import { savedCredentialUnreadable } from '../credentials/saved-credential-readability'
import type {
  ReadAloudCompatibleProvider,
  ReadAloudCompatibleProviderSummary
} from '../../shared/speech/read-aloud'
import {
  isSameReadAloudEndpoint,
  openAiCompatibleSpeechUrl
} from '../../shared/speech/openai-compatible-speech-url'

// Its own file: the transcription provider's slot holds a transcription model, not a speech one.
// URL, model, key and voice are sealed together so a key can never go to a host it wasn't saved for.
const store = createEncryptedApiKeyFileStore({
  fileName: 'openai-compatible-tts-provider.enc',
  envelopePrefix: 'orca-openai-compatible-tts:v1:',
  providerLabel: 'OpenAI-compatible read-aloud provider',
  logScope: 'speech'
})

export const hasOpenAiCompatibleTtsProvider = store.has
export const clearOpenAiCompatibleTtsProvider = store.clear
export const openAiCompatibleTtsProviderEnvelopeFile = store.envelopeFile

const providerSchema = lazyZodSchema(
  () =>
    z.object({
      baseUrl: z.string().catch(''),
      model: z.string().catch(''),
      apiKey: z.string().catch(''),
      voice: z.string().catch('')
    }) satisfies z.ZodType<ReadAloudCompatibleProvider>
)

export async function readOpenAiCompatibleTtsProvider(): Promise<ReadAloudCompatibleProvider | null> {
  // The store caches what it read; another process may have removed the file since.
  const raw = (await store.has()) ? await store.read() : null
  if (raw === null) {
    return null
  }
  return providerSchema.parse(JSON.parse(raw))
}

/** Headless hosts may not open a desktop-sealed file; checks the disk quietly, since readiness is polled. */
export async function canReadOpenAiCompatibleTtsProvider(): Promise<boolean> {
  return (
    (await store.has()) && (await savedCredentialUnreadable(store.envelopeFile())) === undefined
  )
}

export async function summarizeOpenAiCompatibleTtsProvider(): Promise<ReadAloudCompatibleProviderSummary | null> {
  const provider = await readOpenAiCompatibleTtsProvider()
  return provider
    ? {
        baseUrl: provider.baseUrl,
        model: provider.model,
        voice: provider.voice,
        hasApiKey: provider.apiKey !== ''
      }
    : null
}

/** A blank key keeps the saved one only while the base URL reaches the same endpoint. */
export async function resolveOpenAiCompatibleTtsProviderInput(
  input: ReadAloudCompatibleProvider
): Promise<ReadAloudCompatibleProvider> {
  const baseUrl = input.baseUrl.trim()
  const model = input.model.trim()
  const voice = input.voice.trim()
  openAiCompatibleSpeechUrl(baseUrl)
  if (!model) {
    throw new Error('Enter the model name the server expects')
  }
  if (!voice) {
    throw new Error('Enter the voice name the server expects')
  }
  return { baseUrl, model, voice, apiKey: input.apiKey.trim() || (await savedKeyFor(baseUrl)) }
}

async function savedKeyFor(baseUrl: string): Promise<string> {
  try {
    const saved = await readOpenAiCompatibleTtsProvider()
    return saved !== null && isSameReadAloudEndpoint(saved.baseUrl, baseUrl) ? saved.apiKey : ''
  } catch {
    // An unreadable saved provider has no key worth keeping.
    return ''
  }
}

export async function saveOpenAiCompatibleTtsProvider(
  provider: ReadAloudCompatibleProvider
): Promise<void> {
  await store.save(JSON.stringify(provider))
}
