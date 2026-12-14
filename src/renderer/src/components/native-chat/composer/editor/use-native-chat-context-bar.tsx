import React from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { NativeChatContextUsageRing } from '../../usage/NativeChatContextUsageRing'
import { useNativeChatDockJoinedCard } from '../../pane/dock/native-chat-dock-joined-card'

const isBarMode = (s: { nativeChatContextIndicator?: string } | null): boolean =>
  (s?.nativeChatContextIndicator ?? 'ring') === 'bar'

type Usage = React.ComponentProps<typeof NativeChatContextUsageRing>['usage']

/**
 * Where the composer sits: docked in the chat column or free (launch popover, queue edit), the card
 * joined above it, and the context usage as the composer's ring or, in bar mode, a full-width bar.
 */
export function useComposerDock<T extends Usage | null | undefined>(
  launch: boolean,
  editSession: unknown,
  usage: T
): {
  docked: boolean
  joinedCard: React.ReactNode
  ringUsage: T | null
  bar: React.JSX.Element | null
} {
  const barMode = useAppStoreKey('settings', isBarMode)
  const joined = useNativeChatDockJoinedCard('composer')
  const docked = !launch && !editSession
  const joinedCard = docked ? joined : null
  if (!barMode || !docked) {
    return { docked, joinedCard, ringUsage: usage, bar: null }
  }
  const bar = usage ? <NativeChatContextUsageRing usage={usage} variant="bar" /> : null
  return { docked, joinedCard, ringUsage: null, bar }
}
