import { InboxHolderMark } from '@/components/peer-inbox/InboxHolderMark'
import { getStructuredAgentSessionTabsByPaneKey } from '@/components/native-chat/session/status/structured-agent-session-tabs'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { useInboxHolderPeers } from '@/runtime/peer-inbox/peer-inbox-holders-store'

const SESSION_ID_SEPARATOR = '|'

/** Title-row inbox mark for a workspace with a chat that holds a registered peer's inbox; renders nothing otherwise. */
export function WorktreeCardInboxHolderBadge({
  worktreeId
}: {
  worktreeId: string
}): React.JSX.Element | null {
  // Primitive selector: a card re-renders only when its own chat list changes.
  const sessionIds = useAppStoreEntry('unifiedTabsByWorktree', worktreeId, (tabs) =>
    [...getStructuredAgentSessionTabsByPaneKey(tabs).values()]
      .map((tab) => tab.entityId)
      .join(SESSION_ID_SEPARATOR)
  )
  const peers = useInboxHolderPeers(sessionIds === '' ? [] : sessionIds.split(SESSION_ID_SEPARATOR))
  return <InboxHolderMark peers={peers} />
}
