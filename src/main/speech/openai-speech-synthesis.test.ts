import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchMock = vi.hoisted(() => vi.fn())
const readKeyMock = vi.hoisted(() => vi.fn())

vi.mock('../network/http-client', () => ({ getMainHttpClient: () => ({ fetch: fetchMock }) }))
vi.mock('./openai-api-key-store', () => ({
  readOpenAiSpeechApiKey: readKeyMock,
  hasOpenAiSpeechApiKey: vi.fn()
}))
vi.mock('./openai-compatible-tts-provider-store', () => ({
  readOpenAiCompatibleTtsProvider: vi.fn(),
  canReadOpenAiCompatibleTtsProvider: vi.fn()
}))

import { synthesizeSpeech } from './openai-speech-synthesis'

describe('synthesizeSpeech', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    readKeyMock.mockReset()
  })

  it('rejects without calling the network when no key is saved', async () => {
    readKeyMock.mockRejectedValue(new Error('OpenAI API key is not configured'))
    await expect(synthesizeSpeech({ requestId: 'r1', text: 'Hello.' }, undefined)).rejects.toThrow(
      'OpenAI API key is not configured'
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('redacts the key from a provider error', async () => {
    readKeyMock.mockResolvedValue('sk-secretsecretsecret')
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'bad key sk-secretsecretsecret' } }), {
        status: 401
      })
    )
    await expect(synthesizeSpeech({ requestId: 'r2', text: 'Hello.' }, undefined)).rejects.toThrow(
      'bad key [redacted]'
    )
  })

  it('rejects text over 4096 characters before reading the key', async () => {
    await expect(
      synthesizeSpeech({ requestId: 'r3', text: 'a'.repeat(4097) }, undefined)
    ).rejects.toThrow()
    expect(readKeyMock).not.toHaveBeenCalled()
  })
})
