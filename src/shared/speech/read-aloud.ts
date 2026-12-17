export const READ_ALOUD_VOICES = [
  'alloy',
  'ash',
  'ballad',
  'coral',
  'echo',
  'fable',
  'onyx',
  'nova',
  'sage',
  'shimmer',
  'verse',
  'marin',
  'cedar'
] as const

export const DEFAULT_READ_ALOUD_VOICE = 'marin'
export const READ_ALOUD_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const
export const DEFAULT_READ_ALOUD_SPEED = 1
// OpenAI's `input` maximum for the speech endpoint.
export const READ_ALOUD_MAX_INPUT_CHARS = 4096

export const READ_ALOUD_MODELS = ['gpt-4o-mini-tts', 'tts-1', 'tts-1-hd'] as const
export type ReadAloudModel = (typeof READ_ALOUD_MODELS)[number]
export const DEFAULT_READ_ALOUD_MODEL: ReadAloudModel = 'gpt-4o-mini-tts'
// Every OpenAI speech model accepts it, so it is the fallback when a saved voice is not valid.
export const FALLBACK_READ_ALOUD_VOICE = 'coral'

export const READ_ALOUD_PROVIDERS = ['openai', 'openai-compatible'] as const
export type ReadAloudProvider = (typeof READ_ALOUD_PROVIDERS)[number]

const LEGACY_TTS_VOICES = [
  'alloy',
  'ash',
  'coral',
  'echo',
  'fable',
  'onyx',
  'nova',
  'sage',
  'shimmer'
] as const

export function isReadAloudModel(value: unknown): value is ReadAloudModel {
  return READ_ALOUD_MODELS.some((model) => model === value)
}

export function isReadAloudProvider(value: unknown): value is ReadAloudProvider {
  return READ_ALOUD_PROVIDERS.some((provider) => provider === value)
}

/** The voices the model accepts, from OpenAI's text-to-speech guide. */
export function readAloudVoicesFor(model: ReadAloudModel): readonly string[] {
  return model === 'gpt-4o-mini-tts' ? READ_ALOUD_VOICES : LEGACY_TTS_VOICES
}

export function isReadAloudVoice(value: unknown, model: ReadAloudModel): boolean {
  return readAloudVoicesFor(model).some((voice) => voice === value)
}

/** The saved voice when the model accepts it, else the default for the model. */
export function resolveReadAloudVoice(value: unknown, model: ReadAloudModel): string {
  if (isReadAloudVoice(value, model)) {
    return String(value)
  }
  return isReadAloudVoice(DEFAULT_READ_ALOUD_VOICE, model)
    ? DEFAULT_READ_ALOUD_VOICE
    : FALLBACK_READ_ALOUD_VOICE
}

export type ReadAloudCompatibleProvider = {
  baseUrl: string
  model: string
  /** Empty for servers that take no key. */
  apiKey: string
  /** Free text: Orca cannot list another server's voices. */
  voice: string
}

export type ReadAloudCompatibleProviderSummary = Omit<ReadAloudCompatibleProvider, 'apiKey'> & {
  hasApiKey: boolean
}

export type ReadAloudReadiness = {
  ready: boolean
  reason: 'no-openai-key' | 'no-compatible-provider' | null
}
