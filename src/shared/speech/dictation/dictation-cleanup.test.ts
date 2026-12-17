import { describe, expect, it } from 'vitest'
import { normalizeSourceControlAiSettings } from '../../source-control/ai/settings/source-control-ai-settings'
import {
  dictationCleanupUsesCustomCommand,
  resolveDictationCleanupAgent,
  sanitizeDictationCleanupOutput
} from './dictation-cleanup'

function settingsWith(
  dictationCleanup: { agentId?: 'claude' | 'custom' | null } | undefined,
  customAgentCommand = 'ollama run llama3.1 {prompt}'
) {
  return {
    defaultTuiAgent: 'claude' as const,
    sourceControlAi: {
      ...normalizeSourceControlAiSettings(undefined),
      agentId: 'custom' as const,
      customAgentCommand,
      ...(dictationCleanup ? { actions: { dictationCleanup } } : {})
    }
  }
}

describe('dictationCleanupUsesCustomCommand', () => {
  it('follows the global Custom command when cleanup has no agent of its own', () => {
    expect(dictationCleanupUsesCustomCommand(settingsWith(undefined))).toBe(true)
    expect(resolveDictationCleanupAgent(settingsWith(undefined))).toBe('custom')
  })

  it('stays on Custom command while the command is still empty', () => {
    const settings = settingsWith({ agentId: 'custom' }, '')
    expect(dictationCleanupUsesCustomCommand(settings)).toBe(true)
    expect(resolveDictationCleanupAgent(settings)).toBeNull()
  })

  it('treats an explicit default agent as not the Custom command, like the resolver', () => {
    const settings = settingsWith({ agentId: null })
    expect(dictationCleanupUsesCustomCommand(settings)).toBe(false)
    expect(resolveDictationCleanupAgent(settings)).toBe('claude')
  })

  it('is false when cleanup picks a TUI agent', () => {
    expect(dictationCleanupUsesCustomCommand(settingsWith({ agentId: 'claude' }))).toBe(false)
  })
})

describe('sanitizeDictationCleanupOutput', () => {
  it('drops a fence around the whole reply, inside or outside the dictation tags', () => {
    expect(sanitizeDictationCleanupOutput('```\nFix the login bug.\n```')).toBe(
      'Fix the login bug.'
    )
    expect(sanitizeDictationCleanupOutput('```text\r\nLine one.\r\nLine two.\r\n```\n')).toBe(
      'Line one.\nLine two.'
    )
    expect(sanitizeDictationCleanupOutput('<dictation>\n```\nFix it.\n```\n</dictation>')).toBe(
      'Fix it.'
    )
    expect(sanitizeDictationCleanupOutput('```\n<dictation>\nFix it.\n</dictation>\n```')).toBe(
      'Fix it.'
    )
  })

  it('keeps fences that are part of the dictated text', () => {
    const mixed = 'Run this:\n```\npnpm test\n```'
    expect(sanitizeDictationCleanupOutput(mixed)).toBe(mixed)
    const two = '```\na\n```\nthen\n```\nb\n```'
    expect(sanitizeDictationCleanupOutput(two)).toBe(two)
  })
})
