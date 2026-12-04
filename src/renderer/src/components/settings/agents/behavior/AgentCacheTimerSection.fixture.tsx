import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import { AgentCacheTimerSection } from './AgentCacheTimerSection'

const noop = (): void => {}

function fixture(overrides: Partial<GlobalSettings>) {
  const settings = { ...getDefaultSettings('/home/fixture'), ...overrides }
  return defineFixture({
    width: 640,
    render: () => (
      <div className="bg-background p-4">
        <AgentCacheTimerSection settings={settings} updateSettings={noop} />
      </div>
    )
  })
}

export const off = fixture({ promptCacheTimerEnabled: false })
export const on = fixture({ promptCacheTimerEnabled: true })
export const coloured = fixture({
  promptCacheTimerEnabled: true,
  promptCacheTimerDisplay: 'age-down'
})
