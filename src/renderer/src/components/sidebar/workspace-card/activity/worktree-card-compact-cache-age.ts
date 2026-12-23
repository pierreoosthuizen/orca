import { useAppStoreKey } from '@/store/use-app-store-keys'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type { DashboardAgentRow as DashboardAgentRowData } from '@/components/dashboard/rows/dashboard-agent-row'
import { lastEnteredDoneAt } from '@/components/dashboard/rows/agent-finished-timestamp'
import {
  promptCacheAgeDisplay,
  type PromptCacheAgeTone
} from '../../../../../../shared/time-format/prompt-cache-age'

const CACHE_AGE_TONE_CLASS: Record<PromptCacheAgeTone, string> = {
  fresh: 'text-status-success',
  warm: 'text-status-warning-text',
  cold: 'text-destructive',
  expired: 'text-destructive'
}

type Settings = GlobalSettings | null
const selectTimerEnabled = (s: Settings): boolean => s?.promptCacheTimerEnabled ?? false
const selectTtlMs = (s: Settings): number => s?.promptCacheTtlMs ?? 0
const selectDisplay = (s: Settings) => s?.promptCacheTimerDisplay ?? 'chip'

type Translate = (key: string, fallback: string, values?: Record<string, string>) => string

/** Whether rows show the coloured cache age instead of the timer chip. */
export function useCompactCacheColoured(): boolean {
  const enabled = useAppStoreKey('settings', selectTimerEnabled)
  const display = useAppStoreKey('settings', selectDisplay)
  return enabled && display !== 'chip'
}

/** The coloured prompt-cache age that replaces a compact agent row's time when the timer is on. */
export function useCompactCacheAge(
  agent: DashboardAgentRowData,
  now: number,
  shortTime: string,
  t: Translate
) {
  const cacheTimerEnabled = useAppStoreKey('settings', selectTimerEnabled)
  const cacheTtlMs = useAppStoreKey('settings', selectTtlMs)
  const cacheDisplay = useAppStoreKey('settings', selectDisplay)
  const cacheDirection = cacheTimerEnabled && cacheDisplay !== 'chip' ? cacheDisplay : null
  // Why: only a finished Claude main turn has a meaningful cache clock; other states fall back to stale history.
  const cacheDoneAt =
    cacheDirection &&
    cacheTtlMs > 0 &&
    agent.rowSource !== 'subagent' &&
    agent.agentType === 'claude' &&
    agent.state === 'done'
      ? lastEnteredDoneAt(agent)
      : null
  const cacheAge =
    cacheDirection && cacheDoneAt !== null
      ? promptCacheAgeDisplay({
          anchorAt: cacheDoneAt,
          now,
          ttlMs: cacheTtlMs,
          direction: cacheDirection
        })
      : null
  const cacheExpired = cacheAge?.tone === 'expired'
  const cacheRemainingMin = cacheAge
    ? cacheDirection === 'age-down'
      ? cacheAge.minutes
      : Math.round(cacheTtlMs / 60_000) - cacheAge.minutes
    : 0
  const cacheLabel = !cacheAge
    ? null
    : cacheExpired
      ? t(
          'auto.components.sidebar.workspace.card.activity.worktree.card.compact.agent.row.525ad2ec19',
          'Expired'
        )
      : cacheDirection === 'age-down'
        ? `${cacheAge.minutes}m`
        : shortTime
  const cacheTooltip = !cacheAge
    ? undefined
    : cacheExpired
      ? t(
          'auto.components.sidebar.CacheTimer.expiredTooltip',
          'The next message will re-send the full context as uncached tokens'
        )
      : t('auto.components.sidebar.CacheTimer.expiresIn', 'Prompt cache expires in {{time}}', {
          time: `${cacheRemainingMin}m`
        })
  const timestampText = cacheLabel ?? shortTime
  return {
    timestampText,
    toneClass: cacheAge ? CACHE_AGE_TONE_CLASS[cacheAge.tone] : null,
    cacheTooltip
  }
}
