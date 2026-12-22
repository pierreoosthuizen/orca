import React, { useCallback, useContext } from 'react'
import { NativeChatCodeBlock } from '../markdown/code/NativeChatCodeBlock'
import { NativeChatMarkdownCodeBlockContext } from '../markdown/native-chat-markdown-code-block-context'
import { handoffReviewAction } from '../../../../../shared/handoff-cards/handoff-card-shell'
import type { HandoffCard } from '../../../../../shared/handoff-cards/handoff-card-parse'
import { createNativeChatFileHref } from '../../../../../shared/native-chat/file-access/native-chat-href-routing'
import { getLocalPathOpenOwnerForRoute } from '@/lib/files/os-open/local-path-open-guard'
import { revealInFileManager } from '@/lib/files/os-open/reveal-in-file-manager'
import { getConnectionIdFromState } from '@/lib/workspace/ownership/connection-owner-resolution'
import { useAppStore } from '@/store'
import { statUserOpenedPath } from '@/lib/files/access/user-opened-local-path'
import { getTerminalFileContext } from '@/components/terminal-pane/host-files/terminal-file-path-mapping'
import {
  useNativeChatFileLinkExists,
  useNativeChatFileLinkWindowsHost
} from '../links/actions/use-native-chat-file-link-existence'
import {
  useNativeChatFileOpen,
  useNativeChatLinkClick
} from '../links/actions/native-chat-link-click-context'
import type { NativeChatFileLinkContext } from '../links/actions/native-chat-file-link-context'
import { HandoffCardsContext, type HandoffCardsValue } from './handoff-cards-context'
import {
  NativeChatHandoffCard,
  NativeChatHandoffClosedLine,
  NativeChatHandoffPointerLine,
  type HandoffReviewTarget
} from './NativeChatHandoffCard'

type CodeBlockProps = React.ComponentProps<typeof NativeChatCodeBlock>

/** A drop-in `renderCodeBlock`: a closed ```handoff fence becomes its card; anything else is code. */
export function NativeChatHandoffCodeBlock(props: CodeBlockProps): React.JSX.Element {
  return props.language === 'handoff' ? (
    <HandoffFence {...props} />
  ) : (
    <NativeChatCodeBlock {...props} />
  )
}

function HandoffFence(props: CodeBlockProps): React.JSX.Element | null {
  const cards = useContext(HandoffCardsContext)
  const { rowKey, growing } = useContext(NativeChatMarkdownCodeBlockContext)
  const closed = !growing || props.fenceClosed === true
  const role =
    cards && rowKey !== undefined && closed
      ? cards.replay.roleOf(rowKey, props.sourceLine, codeText(props.children))
      : undefined
  if (!cards || !role) {
    return <NativeChatCodeBlock {...props} />
  }
  if (role.role === 'closed') {
    const shown = role.cardIds.filter((id) => !cards.hidden(id))
    return shown.length > 0 ? <NativeChatHandoffClosedLine cardId={shown.join(', ')} /> : null
  }
  if (cards.hidden(role.cardId)) {
    return null
  }
  if (role.role === 'pointer') {
    return <NativeChatHandoffPointerLine cardId={role.cardId} />
  }
  const card = cards.cardFor(role.cardId)
  return card ? <InteractiveCard card={card} cards={cards} /> : <NativeChatCodeBlock {...props} />
}

function InteractiveCard({
  card,
  cards
}: {
  card: HandoffCard
  cards: HandoffCardsValue
}): React.JSX.Element {
  const reviewTarget = useHandoffReviewTargets(cards.fileLinkContext)
  const windowsHost = useNativeChatFileLinkWindowsHost()
  const linkClick = useNativeChatLinkClick()
  const onOpenLink = useCallback(
    (url: string, event: React.MouseEvent<HTMLElement>) => {
      if (/^https?:\/\//i.test(url)) {
        linkClick?.(event, url)
      }
    },
    [linkClick]
  )
  return (
    <NativeChatHandoffCard
      card={card}
      pending={cards.pending(card.id)}
      hold={cards.hold}
      windowsHost={windowsHost}
      onAct={(click) => cards.act(card.id, click)}
      onIgnore={() => cards.ignore(card.id)}
      reviewTarget={reviewTarget}
      onOpenLink={onOpenLink}
    />
  )
}

/** Open or Show only for paths the chat's existence check found; Show only where reveal is local. */
function useHandoffReviewTargets(
  context: NativeChatFileLinkContext | null
): (path: string) => HandoffReviewTarget | null {
  const exists = useNativeChatFileLinkExists(true, false)
  const opener = useNativeChatFileOpen()
  return (path) => {
    const pathText = path.trim()
    if (
      !exists ||
      !opener ||
      !context ||
      !exists({
        pathText,
        line: null,
        column: null,
        startIndex: 0,
        endIndex: pathText.length,
        displayText: pathText
      })
    ) {
      return null
    }
    const href = createNativeChatFileHref(pathText, 'literal')
    const absolutePath = opener.resolvePath(href)
    // Classified as resolved, as the mod does, so a bare `.gitignore` reads as a dotfile.
    const action = handoffReviewAction(absolutePath ?? pathText)
    const connectionId = getConnectionIdFromState(useAppStore.getState(), context.worktreeId)
    // The file manager only shows this computer's files.
    const local = !context.runtimeEnvironmentId && !connectionId
    const show = (folder: string): void =>
      local
        ? void revealInFileManager(folder, getLocalPathOpenOwnerForRoute({}))
        : useAppStore.getState().revealInExplorer(context.worktreeId, folder)
    if (action === 'show') {
      return absolutePath && local ? { action, run: () => show(absolutePath) } : null
    }
    const open = async (): Promise<void> => {
      const fileContext = getTerminalFileContext(
        context.worktreeId,
        context.worktreePath,
        context.runtimeEnvironmentId
      )
      if (absolutePath && fileContext.sourceHostResolved) {
        try {
          // AC-11: a folder is shown, never handed to the OS to open.
          if ((await statUserOpenedPath(fileContext, absolutePath)).isDirectory) {
            show(absolutePath)
            return
          }
        } catch {
          // The opener reports a missing or unreachable path itself.
        }
      }
      opener.open(href, {
        destination: action === 'text' ? 'editor' : opener.destinationFor(href)
      })
    }
    return { action, run: () => void open() }
  }
}

function codeText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(codeText).join('')
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return codeText(node.props.children)
  }
  return ''
}
