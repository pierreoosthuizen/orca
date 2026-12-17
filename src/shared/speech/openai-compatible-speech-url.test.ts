import { describe, expect, it } from 'vitest'
import { isSameReadAloudEndpoint, openAiCompatibleSpeechUrl } from './openai-compatible-speech-url'

describe('openAiCompatibleSpeechUrl', () => {
  it.each([
    ['http://localhost:8880/v1', 'http://localhost:8880/v1/audio/speech'],
    ['http://localhost:8880/v1/audio/speech', 'http://localhost:8880/v1/audio/speech'],
    ['http://localhost:8880/v1/audio/transcriptions', 'http://localhost:8880/v1/audio/speech'],
    ['http://localhost:8880/v1///', 'http://localhost:8880/v1/audio/speech'],
    ['http://localhost:8880/v1/audio/speech/', 'http://localhost:8880/v1/audio/speech'],
    ['https://example.com/v1?api-version=2', 'https://example.com/v1/audio/speech?api-version=2']
  ])('maps %s to %s', (input, expected) => {
    expect(openAiCompatibleSpeechUrl(input)).toBe(expected)
  })

  it('rejects credentials embedded in the URL', () => {
    expect(() => openAiCompatibleSpeechUrl('https://user:secret@example.com/v1')).toThrow(
      /API Key field/
    )
  })

  it('treats a different host as a different endpoint', () => {
    expect(isSameReadAloudEndpoint('http://a.test/v1', 'http://a.test/v1/audio/speech')).toBe(true)
    expect(isSameReadAloudEndpoint('http://a.test/v1', 'http://b.test/v1')).toBe(false)
  })
})
