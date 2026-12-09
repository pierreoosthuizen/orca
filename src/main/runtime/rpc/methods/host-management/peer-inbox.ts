// Which Orca chats hold a registered peer's shared inbox, read from this host's lease files.

import { peerInboxLeaseService } from '../../../../peer-inbox-leases/peer-inbox-lease-service'
import { defineStreamingMethod } from '../../core'
import { bindStructuredAgentSessionStream } from '../structured-sessions/subscriptions/structured-agent-session-status-stream'

export const PEER_INBOX_METHODS = [
  // First frame is the current holders; each later frame is the full list after a change.
  defineStreamingMethod({
    name: 'peerInbox.subscribe',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, ctx, emit) => {
      let dispose = (): void => {}
      const frame = ctx.requestId ? `:${ctx.requestId}` : ''
      const stream = bindStructuredAgentSessionStream(
        ctx,
        `peerInbox:${ctx.connectionId ?? 'local'}${frame}`,
        () => dispose()
      )
      if (stream.isClosed()) {
        return
      }
      dispose = peerInboxLeaseService.subscribe((holders) => {
        if (!stream.isClosed()) {
          emit({ holders })
        }
      })
    }
  })
] as const
