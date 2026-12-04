import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type { AgentRowState } from '../../../../../../shared/agent-status/presentation/agent-row-decay-state'
import type { DashboardAgentRow } from '../../../dashboard/rows/dashboard-agent-row'
import { CompactAgentRow } from './worktree-card-compact-agent-row'

const WORKTREE = 'repo-1::/repos/orca'
const NOW = Date.UTC(2026, 11, 4, 12, 0, 0)
const MIN = 60_000

const noop = (): void => {}

function row(
  id: string,
  label: string,
  opts: {
    agentType?: string
    state?: AgentRowState
    doneAgoMs?: number
    historyDoneAgoMs?: number
    rowSource?: 'live' | 'subagent'
  }
): DashboardAgentRow {
  const state = opts.state ?? 'done'
  const doneAt = opts.doneAgoMs === undefined ? NOW : NOW - opts.doneAgoMs
  const agentType = opts.agentType ?? 'claude'
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the compact row reads only these fields.
  return {
    paneKey: `tab-${id}:chat`,
    entry: {
      state,
      prompt: label,
      updatedAt: doneAt,
      stateStartedAt: doneAt,
      lastAssistantMessage: '',
      stateHistory:
        opts.historyDoneAgoMs === undefined
          ? []
          : [{ state: 'done', startedAt: NOW - opts.historyDoneAgoMs }],
      agentType
    },
    tab: { id: `tab-${id}`, worktreeId: WORKTREE, title: label, customTitle: null },
    agentType,
    rowSource: opts.rowSource ?? 'live',
    state,
    startedAt: 0
  } as unknown as DashboardAgentRow
}

const ROWS: { agent: DashboardAgentRow; focused?: boolean }[] = [
  { agent: row('a', 'Done 5m ago', { doneAgoMs: 5 * MIN }) },
  { agent: row('b', 'Done 25m ago', { doneAgoMs: 25 * MIN }) },
  { agent: row('c', 'Done 42m30s ago', { doneAgoMs: 42.5 * MIN }) },
  { agent: row('d', 'Done 55m ago', { doneAgoMs: 55 * MIN }) },
  { agent: row('e', 'Done 70m ago', { doneAgoMs: 70 * MIN }) },
  { agent: row('f', 'Highlighted, done 42m ago', { doneAgoMs: 42.5 * MIN }), focused: true },
  {
    agent: row('g', 'Waiting, stale done in history', {
      state: 'waiting',
      doneAgoMs: MIN,
      historyDoneAgoMs: 20 * MIN
    })
  },
  { agent: row('h', 'Working Claude', { state: 'working', doneAgoMs: 42.5 * MIN }) },
  { agent: row('i', 'Codex done 42m ago', { agentType: 'codex', doneAgoMs: 42.5 * MIN }) },
  {
    agent: row('j', 'Subagent done 42m ago', { rowSource: 'subagent', doneAgoMs: 42.5 * MIN })
  }
]

function fixture(display: GlobalSettings['promptCacheTimerDisplay'], ttlMs = 3_600_000) {
  return defineFixture({
    width: 320,
    store: {
      settings: {
        ...getDefaultSettings('/home/fixture'),
        promptCacheTimerEnabled: true,
        promptCacheTtlMs: ttlMs,
        promptCacheTimerDisplay: display
      }
    },
    render: () => (
      <div className="space-y-1 bg-sidebar p-2">
        {ROWS.map(({ agent, focused }) => (
          <CompactAgentRow
            key={agent.paneKey}
            agent={agent}
            now={NOW}
            onActivate={noop}
            showModel={false}
            isFocusedPane={focused}
          />
        ))}
      </div>
    )
  })
}

export const countingDown = fixture('age-down')
export const countingUp = fixture('age-up')
export const chip = fixture('chip')
export const countingDownFiveMinuteTtl = fixture('age-down', 300_000)
