const SPEECH_PATH = '/audio/speech'
const KNOWN_SUFFIXES = [SPEECH_PATH, '/audio/transcriptions']

/** Accepts a base like `http://localhost:8880/v1` or the full `.../audio/speech` URL. */
export function openAiCompatibleSpeechUrl(baseUrl: string): string {
  let url: URL
  try {
    url = new URL(baseUrl.trim())
  } catch {
    throw new Error('Enter a full base URL, such as http://localhost:8880/v1')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('The base URL must start with https:// or http://')
  }
  // fetch refuses these, and its error would echo the password.
  if (url.username || url.password) {
    throw new Error('Put the key in the API Key field, not in the base URL')
  }
  // A linear scan: /\/+$/ backtracks quadratically on long slash runs.
  let path = url.pathname
  let end = path.length
  while (end > 0 && path[end - 1] === '/') {
    end--
  }
  path = path.slice(0, end)
  for (const suffix of KNOWN_SUFFIXES) {
    if (path.endsWith(suffix)) {
      path = path.slice(0, path.length - suffix.length)
      break
    }
  }
  url.pathname = `${path}${SPEECH_PATH}`
  return url.toString()
}

/** Whether a saved key may be reused: both base URLs must reach the same valid speech endpoint. */
export function isSameReadAloudEndpoint(savedBaseUrl: string, baseUrl: string): boolean {
  try {
    return openAiCompatibleSpeechUrl(savedBaseUrl) === openAiCompatibleSpeechUrl(baseUrl)
  } catch {
    return false
  }
}
