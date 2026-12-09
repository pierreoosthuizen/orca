import { InboxHolderMark } from '@/components/peer-inbox/InboxHolderMark'
import { useInboxHolderPeers } from '@/runtime/peer-inbox/peer-inbox-holders-store'

const NO_SESSIONS: readonly string[] = []

/** Inbox mark for a chat tab whose chat holds a registered peer's inbox. */
export function SortableTabInboxHolderMark({
  sessionId
}: {
  sessionId: string
}): React.JSX.Element | null {
  const peers = useInboxHolderPeers(sessionId ? [sessionId] : NO_SESSIONS)
  return <InboxHolderMark peers={peers} className="ml-1" />
}
