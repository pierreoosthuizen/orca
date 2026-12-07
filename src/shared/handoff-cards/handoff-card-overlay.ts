import { sameText, type HandoffCard } from './handoff-card-parse'

/** The person's unsent clicks on one card, made on one revision of Claude's card. */
export type HandoffOverlay = {
  revision: string
  steps: { index: number; text: string; isDone: boolean }[]
  pick?: string | null
}

/** Records only what the person changed against Claude's card; undefined when nothing differs. */
export function handoffOverlay(
  claude: HandoffCard,
  edited: HandoffCard,
  revision: string
): HandoffOverlay | undefined {
  const steps = edited.steps.flatMap((step, index) => {
    const base = claude.steps[index]
    return base && base.text === step.text && base.isDone !== step.isDone
      ? [{ index, text: step.text, isDone: step.isDone }]
      : []
  })
  const pick = edited.pick === claude.pick ? undefined : edited.pick
  if (steps.length === 0 && pick === undefined) {
    return undefined
  }
  return pick === undefined ? { revision, steps } : { revision, steps, pick }
}

/**
 * Claude's card with the unsent clicks on top. On the revision they were made on they apply as made;
 * after Claude rewrites the card they carry over as the mod's rewrite does: kept ticks merge with
 * Claude's [x], unticks drop. A pick stays only while it is still an option.
 */
export function withHandoffOverlay(
  claude: HandoffCard,
  overlay: HandoffOverlay | undefined,
  revision: string
): HandoffCard {
  if (!overlay) {
    return claude
  }
  const pick =
    overlay.pick === undefined
      ? claude.pick
      : overlay.pick !== null && claude.options.includes(overlay.pick)
        ? overlay.pick
        : null
  if (overlay.revision === revision) {
    return {
      ...claude,
      pick,
      steps: claude.steps.map((step, index) => {
        const change = overlay.steps.find((c) => c.index === index && c.text === step.text)
        return change ? { ...step, isDone: change.isDone } : step
      })
    }
  }
  const ticked = overlay.steps.filter((c) => c.isDone)
  return {
    ...claude,
    pick,
    steps: claude.steps.map((step) =>
      step.isDone || !ticked.some((c) => sameText(c.text, step.text))
        ? step
        : { ...step, isDone: true }
    )
  }
}
