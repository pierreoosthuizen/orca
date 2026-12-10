import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'

export const getChatContextIndicatorSearchEntry = createLocalizedCatalog(
  (): SettingsSearchEntry => ({
    targetSectionId: 'chat-context-indicator',
    title: translate('components.settings.nativeChat.contextIndicatorTitle', 'Context indicator'),
    description: translate(
      'components.settings.nativeChat.contextIndicatorCopy',
      'How the composer shows context-window usage: a compact ring, or a full-width bar that turns amber and red as it fills.'
    )
  })
)
