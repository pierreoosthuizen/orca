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

export function isReadAloudVoice(value: unknown): value is (typeof READ_ALOUD_VOICES)[number] {
  return READ_ALOUD_VOICES.some((voice) => voice === value)
}
