import { useMemo } from 'react'
import type { NativeChatStructuredComposerTransport } from '../composer/submit/native-chat-structured-composer-transport'

/** The message box's transport: its messages end with the closed lines still owed. */
export function useHandoffComposerTransport(
  transport: NativeChatStructuredComposerTransport,
  closeLines: () => string[] | null
): NativeChatStructuredComposerTransport {
  return useMemo(() => ({ ...transport, handoffCloseLines: closeLines }), [transport, closeLines])
}
