import { beforeEach, describe, expect, it, vi } from 'vitest'

const files = vi.hoisted((): { raw: string | null } => ({ raw: null }))
const fetchMock = vi.hoisted(() => vi.fn())
const openAiKeyMock = vi.hoisted(() => vi.fn())

vi.mock('../credentials/encrypted-api-key-file-store', () => ({
  createEncryptedApiKeyFileStore: () => ({
    has: async () => files.raw !== null,
    read: async () => files.raw,
    save: async (value: string) => {
      files.raw = value
    },
    clear: async () => {
      files.raw = null
    },
    envelopeFile: () => ({ path: '/tmp/none' })
  })
}))
vi.mock('../credentials/saved-credential-readability', () => ({
  savedCredentialUnreadable: async () => undefined
}))
vi.mock('../network/http-client', () => ({ getMainHttpClient: () => ({ fetch: fetchMock }) }))
vi.mock('./openai-api-key-store', () => ({
  readOpenAiSpeechApiKey: openAiKeyMock,
  hasOpenAiSpeechApiKey: vi.fn()
}))

import {
  resolveOpenAiCompatibleTtsProviderInput,
  saveOpenAiCompatibleTtsProvider
} from './openai-compatible-tts-provider-store'
import { getDefaultVoiceSettings } from '../../shared/orca-profiles/constants'
import { synthesizeSpeech } from './openai-speech-synthesis'

const saved = {
  baseUrl: 'http://tts.local:8880/v1',
  model: 'kokoro',
  apiKey: 'compat-key',
  voice: 'af_bella'
}

describe('read-aloud compatible provider', () => {
  beforeEach(async () => {
    files.raw = null
    fetchMock.mockReset()
    openAiKeyMock.mockReset()
    await saveOpenAiCompatibleTtsProvider(saved)
  })

  it('keeps the saved key for the same endpoint and drops it for another host', async () => {
    const same = await resolveOpenAiCompatibleTtsProviderInput({
      ...saved,
      apiKey: '',
      baseUrl: 'http://tts.local:8880/v1/audio/speech'
    })
    expect(same.apiKey).toBe('compat-key')
    const other = await resolveOpenAiCompatibleTtsProviderInput({
      ...saved,
      apiKey: '',
      baseUrl: 'http://other.example/v1'
    })
    expect(other.apiKey).toBe('')
  })

  it('never sends the OpenAI key to the compatible server', async () => {
    openAiKeyMock.mockResolvedValue('sk-openai-key-value')
    fetchMock.mockResolvedValue(new Response(new Uint8Array([1, 2, 3])))
    await synthesizeSpeech(
      { requestId: 'x', text: 'Hi.' },
      { ...getDefaultVoiceSettings(), readAloudProvider: 'openai-compatible' }
    )
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('http://tts.local:8880/v1/audio/speech')
    expect(JSON.stringify(init.headers)).not.toContain('sk-openai-key-value')
    expect(init.headers.Authorization).toBe('Bearer compat-key')
  })
})
