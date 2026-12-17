import type { SettingsSearchEntry } from '../search/settings-search'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export function getReadAloudSearchEntry(): SettingsSearchEntry {
  return {
    title: translate('components.settings.voice.readAloud.title', 'Read aloud'),
    description: translate(
      'components.settings.voice.readAloud.searchDescription',
      'Voice, speed and OpenAI key for reading chat replies aloud.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'components.settings.voice.readAloud.keyword.readAloud',
        'read aloud'
      ),
      ...translateSearchKeyword(
        'components.settings.voice.readAloud.keyword.textToSpeech',
        'text to speech'
      ),
      ...translateSearchKeyword('components.settings.voice.readAloud.keyword.tts', 'tts'),
      ...translateSearchKeyword('components.settings.voice.readAloud.keyword.voice', 'voice')
    ]
  }
}
