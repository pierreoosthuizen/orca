import { expect, it } from 'vitest'
import type { BotChatTreeChat, BotChatTreeWorker } from './bot-chat-tree'
import { botChatsToDelete } from './bot-chat-people'

const ALICE = { accountId: 'alice', name: 'Alice' }

function chat(chatId: string, over: Partial<BotChatTreeChat> = {}): BotChatTreeChat {
  return {
    chatId,
    title: chatId,
    origin: 'side',
    live: 'idle',
    lastActiveAt: 1,
    unread: false,
    closed: false,
    running: [],
    runningTotal: 0,
    finished: [],
    finishedTotal: 0,
    failedTotal: 0,
    ...over
  }
}

const aliceWorker: BotChatTreeWorker = {
  key: 'w',
  title: 'w',
  state: 'done',
  startedAt: 1,
  whose: ALICE
}

const chats = [
  chat('live-home', { origin: 'home' }),
  chat('old-home', { origin: 'home', closed: true }),
  chat('alice-home', { homeOf: 'Alice', person: ALICE }),
  chat('terminal-run', { run: { automationId: 'a', runId: 'r' } }),
  chat('owner-chat', { finished: [aliceWorker], finishedTotal: 1 }),
  chat('alice-chat', { person: ALICE })
]
const ids = (pick: Parameters<typeof botChatsToDelete>[1]) =>
  botChatsToDelete(chats, pick).map((entry) => entry.chatId)

it("keeps every live Home and terminal run, and never takes another person's chat", () => {
  expect(ids({ kind: 'everyone' })).toEqual(['old-home', 'owner-chat', 'alice-chat'])
  expect(ids({ kind: 'owner' })).toEqual(['old-home', 'owner-chat'])
  expect(ids({ kind: 'person', person: ALICE })).toEqual(['alice-chat'])
})
