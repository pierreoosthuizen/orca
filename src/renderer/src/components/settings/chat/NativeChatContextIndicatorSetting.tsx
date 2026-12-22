import { useId } from 'react'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useTranslate } from '@/i18n/use-translate'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { useAppStoreKey } from '../../../store/use-app-store-keys'
import { matchesSettingsSearch } from '../search/settings-search'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { getChatContextIndicatorSearchEntry } from './chat-context-indicator-search'

type NativeChatContextIndicatorSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
  forceVisible?: boolean
}

export function NativeChatContextIndicatorSetting({
  settings,
  updateSettings,
  forceVisible = false
}: NativeChatContextIndicatorSettingProps): React.JSX.Element | null {
  const t = useTranslate()
  const labelId = useId()
  const entry = getChatContextIndicatorSearchEntry()
  const query = useAppStoreKey('settingsSearchQuery')
  if (!forceVisible && !matchesSettingsSearch(query, [entry])) {
    return null
  }
  return (
    <SettingsGroup>
      <SearchableSetting
        {...entry}
        id="chat-context-indicator"
        forceVisible={forceVisible}
        className="max-w-none"
      >
        <SettingsRow
          label={entry.title}
          description={entry.description}
          labelId={labelId}
          control={
            <Select
              value={settings.nativeChatContextIndicator ?? 'ring'}
              onValueChange={(value) => {
                if (value === 'ring' || value === 'bar') {
                  updateSettings({ nativeChatContextIndicator: value })
                }
              }}
            >
              <SelectTrigger size="sm" className="min-w-32" aria-labelledby={labelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ring">
                  {t('components.settings.nativeChat.contextIndicatorRing', 'Ring')}
                </SelectItem>
                <SelectItem value="bar">
                  {t('components.settings.nativeChat.contextIndicatorBar', 'Bar')}
                </SelectItem>
              </SelectContent>
            </Select>
          }
        />
      </SearchableSetting>
    </SettingsGroup>
  )
}
