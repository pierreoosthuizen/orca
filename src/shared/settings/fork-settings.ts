import type { NativeChatContextIndicatorSettings } from './native-chat-context-indicator-settings'
import type { PromptCacheTimerSettings } from './prompt-cache-timer-settings'

/** Settings that exist only in this fork, kept out of upstream's settings types to ease merges. */
export type ForkSettings = PromptCacheTimerSettings & NativeChatContextIndicatorSettings
