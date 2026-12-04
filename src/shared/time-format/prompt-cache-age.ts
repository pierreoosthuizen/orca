export type PromptCacheAgeTone = 'fresh' | 'warm' | 'cold' | 'expired'
export type PromptCacheAgeDirection = 'age-up' | 'age-down'

/** Whole minutes elapsed (age-up) or remaining (age-down), plus a tone scaled to the TTL. */
export function promptCacheAgeDisplay(args: {
  anchorAt: number
  now: number
  ttlMs: number
  direction: PromptCacheAgeDirection
}): { minutes: number; tone: PromptCacheAgeTone } {
  const ttlMin = args.ttlMs / 60_000
  const elapsedMin = Math.max(0, Math.floor((args.now - args.anchorAt) / 60_000))
  const remainingMin = ttlMin - elapsedMin
  const minutes = args.direction === 'age-up' ? elapsedMin : Math.max(0, remainingMin)
  if (remainingMin <= 0) {
    return { minutes, tone: 'expired' }
  }
  if (remainingMin < ttlMin / 6) {
    return { minutes, tone: 'cold' }
  }
  return { minutes, tone: remainingMin < ttlMin / 2 ? 'warm' : 'fresh' }
}
