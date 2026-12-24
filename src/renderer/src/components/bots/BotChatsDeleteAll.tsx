// The Chats tab's "Delete all except Home": one confirmation that lists the chats, then one by one.
import { useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Button } from '@/components/ui/button'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useTranslate } from '@/i18n/use-translate'
import {
  prepareOrcaChatDelete,
  useOrcaChatDeleteHostReason
} from '@/lib/agent-session/chat-deletion/orca-chat-delete'
import type { Bot } from '../../../../shared/bot-types'
import type { BotChatTreeChat } from '../../../../shared/bots/bot-chat-tree'

type ChatLine = { id: string; text: string }

function ChatTitles({ lines }: { lines: ChatLine[] }): React.JSX.Element {
  return (
    <ul className="scrollbar-sleek max-h-48 list-disc overflow-y-auto pl-5 text-sm text-muted-foreground">
      {lines.map(({ id, text }) => (
        <li key={id} className="[overflow-wrap:anywhere]">
          {text}
        </li>
      ))}
    </ul>
  )
}

/** Deletes the chats one by one; returns those that stay, with why. */
async function deleteListedChats(
  listed: readonly ChatLine[],
  run: (sessionId: string) => Promise<string | null>,
  failed: string
): Promise<ChatLine[]> {
  const kept: ChatLine[] = []
  let failedBefore = false
  for (const [index, { id, text }] of listed.entries()) {
    try {
      const refusal = await run(id)
      failedBefore = false
      if (refusal !== null) {
        kept.push({ id, text: `${text}: ${refusal}` })
      }
    } catch {
      // Two in a row: the host stopped answering, so the rest would only time out one by one.
      if (failedBefore) {
        kept.push(...listed.slice(index))
        break
      }
      failedBefore = true
      kept.push({ id, text: `${text}: ${failed}` })
    }
  }
  return kept
}

export function BotChatsDeleteAll({
  bot,
  chats,
  disabled
}: {
  bot: Bot
  /** The chats that go; the live Home is never among them. */
  chats: readonly BotChatTreeChat[]
  disabled: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const confirm = useConfirmationDialog()
  const hostReason = useOrcaChatDeleteHostReason(bot.hostId)
  const [deleting, setDeleting] = useState(false)
  const busy = useRef(false)
  if (chats.length === 0 && !deleting) {
    return null
  }
  const label = t('bots.chats.deleteAll', 'Delete all except Home')

  const deleteAll = async (): Promise<void> => {
    // Only what the prompt lists goes: a chat that starts while it is open stays.
    const listed = chats.map((chat) => ({
      id: chat.chatId,
      text: [chat.title || t('bots.chats.untitled', 'New chat'), chat.person?.name]
        .filter(Boolean)
        .join(' · ')
    }))
    const prepared = await prepareOrcaChatDelete(bot.hostId)
    if (!prepared) {
      return
    }
    const confirmed = await confirm({
      title: t('bots.chats.deleteAllTitle', 'Delete all chats except Home?'),
      description: t(
        'bots.chats.deleteAllDescription',
        "Deletes the chats below and stops any that are running. This can't be undone."
      ),
      details: <ChatTitles lines={listed} />,
      confirmLabel: t('chats.delete.action', 'Delete'),
      confirmVariant: 'destructive'
    })
    if (!confirmed) {
      return
    }
    setDeleting(true)
    const kept = await deleteListedChats(
      listed,
      prepared.run,
      t('chats.delete.failed', "Couldn't delete the chat")
    )
    setDeleting(false)
    if (kept.length > 0) {
      toast.error(t('bots.chats.deleteAllKept', "Some chats couldn't be deleted"), {
        description: <ChatTitles lines={kept} />
      })
    }
  }

  const press = (): void => {
    if (busy.current) {
      return
    }
    busy.current = true
    void deleteAll().finally(() => {
      busy.current = false
    })
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            disabled={disabled || deleting || hostReason !== null}
            onClick={press}
          >
            {deleting ? <LoadingSpinner className="size-3.5" /> : <Trash2 className="size-3.5" />}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{hostReason ?? label}</TooltipContent>
    </Tooltip>
  )
}
