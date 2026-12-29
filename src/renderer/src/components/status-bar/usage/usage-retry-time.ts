import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'

const CLOCK: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }

export function formatUsageRetryTime(retryAtMs: number): string {
  return uiDateTimeFormat(CLOCK).format(retryAtMs)
}
