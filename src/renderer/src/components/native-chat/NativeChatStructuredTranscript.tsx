import type { ComponentProps } from 'react'
import type { useNativeChatStructuredSessionController } from './use-native-chat-structured-session-controller'
import { NativeChatOrcaStopContext } from './messages/notices/native-chat-orca-stop-context'
import { NativeChatSubagentTranscripts } from './subagents/NativeChatSubagentTranscripts'
import { NativeChatRowActionsProvider } from './messages/actions/NativeChatRowActionsProvider'
import { NativeChatHostSetupContext } from '@/components/native-chat/host-access/native-chat-host-setup'
import { NativeChatWorkerChipSlot } from './tools/tasks/dock/worker-chip-slot'
import {
  NativeChatWorkerApprovalTimeline,
  nativeChatWorkerApprovalParty
} from './worker-approvals/NativeChatWorkerApprovals'
import { BotChatSwitchScopeContext } from '../bots/bot-chat-switch'
import { HandoffCardsContext } from './handoff-cards/handoff-cards-context'
import type { HandoffCardsValue } from './handoff-cards/handoff-cards-context'

type Transcripts = ComponentProps<typeof NativeChatSubagentTranscripts>
type RowActions = ComponentProps<typeof NativeChatRowActionsProvider>

/** The ready transcript of a structured chat, with the contexts its rows read. */
export function NativeChatStructuredTranscript({
  handoff,
  pane,
  chat,
  forks,
  orcaStop,
  setup,
  switchScope,
  target,
  resetCount,
  listRef,
  controller,
  ...transcript
}: {
  handoff: HandoffCardsValue | null
  pane: RowActions['pane'] & Parameters<typeof nativeChatWorkerApprovalParty>[0]
  chat: RowActions['chat']
  forks: RowActions['forks']
  orcaStop: ComponentProps<typeof NativeChatOrcaStopContext.Provider>['value']
  setup: ComponentProps<typeof NativeChatHostSetupContext.Provider>['value']
  switchScope: ComponentProps<typeof BotChatSwitchScopeContext.Provider>['value']
  target: ComponentProps<typeof NativeChatWorkerApprovalTimeline>['target']
  resetCount: number
  listRef: Transcripts['ref']
  controller: ReturnType<typeof useNativeChatStructuredSessionController>['controller']
} & Pick<
  Transcripts,
  | 'find'
  | 'paneKey'
  | 'session'
  | 'isVisible'
  | 'awaitingInput'
  | 'stopping'
  | 'runtimeContext'
  | 'deliveryNotices'
  | 'turnBot'
  | 'botHome'
  | 'transport'
>): React.JSX.Element {
  return (
    <HandoffCardsContext value={handoff}>
      <NativeChatRowActionsProvider pane={pane} chat={chat} forks={forks}>
        <NativeChatOrcaStopContext.Provider value={orcaStop}>
          <NativeChatHostSetupContext.Provider value={setup}>
            <BotChatSwitchScopeContext.Provider value={switchScope}>
              <NativeChatWorkerApprovalTimeline
                party={nativeChatWorkerApprovalParty(pane)}
                target={target}
              >
                {(timedRows) => (
                  <NativeChatSubagentTranscripts
                    find={transcript.find}
                    // A rewind or a /clear replaces the conversation; switching chats reuses the list.
                    key={resetCount}
                    paneKey={transcript.paneKey}
                    ref={listRef}
                    session={transcript.session}
                    journalItems={controller.journalItems}
                    journalSubmissions={controller.submissions}
                    journalLatestTurn={controller.latestTurn}
                    journalHostWork={controller.hostWork}
                    subagentRoster={controller.subagentRoster}
                    railOutline={controller.railOutline}
                    isVisible={transcript.isVisible}
                    isWorking={controller.isWorking}
                    expandSignal={false}
                    workingStartedAt={controller.workingStartedAt}
                    settledTurns={controller.settledTurns}
                    awaitingInput={transcript.awaitingInput}
                    turnActivity={controller.turnActivity}
                    stopping={transcript.stopping}
                    structuredAttachments
                    runtimeContext={transcript.runtimeContext}
                    deliveryNotices={transcript.deliveryNotices}
                    {...{
                      turnBot: transcript.turnBot,
                      botHome: transcript.botHome,
                      timedRows,
                      transport: transcript.transport
                    }}
                    workerChip={<NativeChatWorkerChipSlot />}
                  />
                )}
              </NativeChatWorkerApprovalTimeline>
            </BotChatSwitchScopeContext.Provider>
          </NativeChatHostSetupContext.Provider>
        </NativeChatOrcaStopContext.Provider>
      </NativeChatRowActionsProvider>
    </HandoffCardsContext>
  )
}
