import type { UsageCopyTranslate } from './usage-copy-translate'

export type FormatRetryTime = (retryAtMs: number) => string

/** Not "Limited": only the usage lookup was refused, not the plan's quota. */
export function getUsageCheckDelayedLabel(
  retryAtMs: number | undefined,
  t: UsageCopyTranslate,
  formatRetryTime?: FormatRetryTime
): string {
  return formatRetryTime && retryAtMs !== undefined && retryAtMs > Date.now()
    ? t('accounts.claude.usageCheckDelayedUntil', 'Usage check delayed, retrying {{time}}', {
        time: formatRetryTime(retryAtMs)
      })
    : t('accounts.claude.usageCheckDelayed', 'Usage check delayed')
}
