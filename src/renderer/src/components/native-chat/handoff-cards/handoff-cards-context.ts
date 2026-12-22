import { createContext } from 'react'
import type { HandoffCard } from '../../../../../shared/handoff-cards/handoff-card-parse'
import type { HandoffCardClick } from '../../../../../shared/handoff-cards/handoff-card-model'
import type { HandoffReplay } from '../../../../../shared/handoff-cards/handoff-card-replay'
import type { NativeChatFileLinkContext } from '../links/actions/native-chat-file-link-context'

/** A send could only steer into the running turn, another send is out, or the host refuses sends. */
export type HandoffSendHold =
  | { kind: 'working' }
  | { kind: 'busy' }
  | { kind: 'blocked'; reason: string }

export type HandoffCardsValue = {
  replay: HandoffReplay
  /** The card as the transcript left it, with the person's unsent ticks and pick on top. */
  cardFor: (cardId: string) => HandoffCard | undefined
  /** A report for this card is out and has not shown in the transcript yet. */
  pending: (cardId: string) => boolean
  act: (cardId: string, click: HandoffCardClick) => void
  /** The person ignored or closed it: nothing of it is drawn. */
  hidden: (cardId: string) => boolean
  ignore: (cardId: string) => void
  /** Why sends are held right now; null when a card can send. */
  hold: HandoffSendHold | null
  fileLinkContext: NativeChatFileLinkContext | null
}

/** Present only in a structured chat with handoff cards on; absent, fences draw as code. */
export const HandoffCardsContext = createContext<HandoffCardsValue | null>(null)
