import type { AgentJournalCursor } from '../journal/agent-session-journal-identity'
import type { AgentJournalMessageItem } from '../journal/agent-session-journal-types'

/** Client echo until host publication; an acknowledged read past recordedCursor supersedes it. */
export type StructuredAgentSessionOptimisticMessage = {
  clientMessageId: string
  body: AgentJournalMessageItem
  /** Null when this client did not make the send and nothing dates it. */
  queuedAt: number | null
  phase?: 'sending' | 'recorded' | 'unconfirmed'
  recordedCursor?: AgentJournalCursor
  /** In-memory placement captured at Send, independent of any acknowledgement. */
  afterSequence?: number
  options?: Readonly<Record<string, string>>
  /** Sent while the chat read Stopping: drawn after the turn being stopped. */
  sentWhileStopping?: true
  /** A steer the host holds until the running turn takes it in. */
  steers?: true
  /** Attachments still going up, or given up on: the host does not have this message. */
  uploadState?: 'uploading' | 'failed'
}
