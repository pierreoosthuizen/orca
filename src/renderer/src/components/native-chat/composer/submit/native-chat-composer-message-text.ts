import { withHandoffCloseLines } from '../../../../../../shared/handoff-cards/handoff-card-ignore'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import { readNativeChatReplyTarget } from '../reply/native-chat-reply-target'
import { addressNativeChatReply } from './native-chat-structured-composer-reply'
import type { NativeChatStructuredComposerTransport } from './native-chat-structured-composer-transport'

/** What goes onto a typed message: the reply quote before it, owed handoff closed lines after it. */
export function nativeChatComposerMessageText({
  agent,
  draftScopeKey,
  text,
  command,
  pickedModeSkill,
  hasAttachments,
  transport
}: {
  agent: AgentType
  draftScopeKey: string
  text: string
  /** A listed command goes without closed lines, and unquoted unless a group addresses it. */
  command: boolean
  /** A picked mode skill goes as typed. */
  pickedModeSkill: boolean
  hasAttachments: boolean
  transport: NativeChatStructuredComposerTransport
}): { text: string; reply: ReturnType<typeof readNativeChatReplyTarget> } | { error: string } {
  const quoted = addressNativeChatReply(transport, {
    text,
    target: pickedModeSkill ? null : readNativeChatReplyTarget(draftScopeKey),
    command,
    hasAttachments,
    agent
  })
  if ('error' in quoted || command || pickedModeSkill) {
    return quoted
  }
  const owed = transport.handoffCloseLines?.()
  return owed ? { ...quoted, text: withHandoffCloseLines(quoted.text, owed) } : quoted
}
