import { cn } from '@/lib/class-names'

/** The bar turns amber, then red, as the window fills. */
const BAR_WARNING_PERCENTAGE = 50
const BAR_DANGER_PERCENTAGE = 80

function barFillTone(percentage: number): string {
  if (percentage >= BAR_DANGER_PERCENTAGE) {
    return 'bg-destructive'
  }
  return percentage >= BAR_WARNING_PERCENTAGE ? 'bg-status-warning' : 'bg-status-success'
}

/** Track and readout drawn inside the context usage trigger when the bar indicator is chosen. */
export function NativeChatContextUsageBarTrack({
  filled,
  percentage,
  tokens,
  estimated
}: {
  filled: number
  percentage: number
  tokens: { used: string; window: string } | null
  estimated: boolean
}): React.JSX.Element {
  const prefix = estimated ? '~' : ''
  const readout = tokens
    ? `${prefix}${tokens.used} / ${tokens.window} · ${percentage}%`
    : `${prefix}${percentage}%`
  return (
    <>
      <span className="relative h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-muted-foreground/20">
        <span
          className={cn(
            'absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none',
            barFillTone(percentage)
          )}
          style={{ width: `${filled}%` }}
        />
      </span>
      <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{readout}</span>
    </>
  )
}
