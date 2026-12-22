import { withHandoffCloseLines } from '../../../../../../shared/handoff-cards/handoff-card-ignore'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import { readNativeChatReplyTarget } from '../reply/native-chat-reply-target'
import { withNativeChatReplyContext } from '../reply/native-chat-reply-quote'
import type { NativeChatStructuredComposerTransport } from './native-chat-structured-composer-transport'

/** What goes onto a typed message: the reply quote before it, owed handoff closed lines after it. */
export function nativeChatComposerMessageText({
  agent,
  draftScopeKey,
  text,
  isMessage,
  transport
}: {
  agent: AgentType
  draftScopeKey: string
  text: string
  /** False for a command or a picked mode skill, which go as typed. */
  isMessage: boolean
  transport: NativeChatStructuredComposerTransport
}): { text: string; reply: ReturnType<typeof readNativeChatReplyTarget> } | { error: string } {
  if (!isMessage) {
    return { text, reply: null }
  }
  const reply = readNativeChatReplyTarget(draftScopeKey)
  let message = text
  if (reply) {
    const body = transport.addressReply?.(text, reply.groupBotId) ?? { text }
    if ('error' in body) {
      return body
    }
    message = withNativeChatReplyContext(body.text, reply, formatAgentTypeLabel(agent))
  }
  const owed = transport.handoffCloseLines?.()
  return { text: owed ? withHandoffCloseLines(message, owed) : message, reply }
}
