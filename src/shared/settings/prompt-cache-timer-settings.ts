export type PromptCacheTimerSettings = {
  /** Countdown after a Claude agent goes idle showing time left before the prompt cache expires. */
  promptCacheTimerEnabled: boolean
  /** Prompt-cache TTL (ms); only 300000 (5 min standard) or 3600000 (1 hr, extended-TTL plans). */
  promptCacheTtlMs: number
  /** Sidebar agent-row display: the separate countdown chip, or the row age coloured by cache time left (counting up or down). */
  promptCacheTimerDisplay: 'chip' | 'age-up' | 'age-down'
}
