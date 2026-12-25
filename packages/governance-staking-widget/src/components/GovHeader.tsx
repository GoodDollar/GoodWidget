import React from 'react'
import { ChainBadge, Text, XStack, YStack } from '@goodwidget/ui'
import { WalletControls } from '@goodwidget/core'
import { FUSE_CHAIN_ID } from '../constants.ts'

export type GovHeaderMode = 'connected' | 'disconnected' | 'embedded'

export function GovHeader({
  mode,
  chainId,
  onDisconnected,
}: {
  mode: GovHeaderMode
  chainId?: number | null
  onDisconnected?: () => void
}) {
  return (
    <YStack gap="$2" alignSelf="stretch" data-testid="gov-header">
      <Text fontSize="$5" fontWeight="600">
        Your G$ stake
      </Text>
      {mode === 'connected' ? (
        <XStack alignSelf="stretch" alignItems="center" gap="$2" flexWrap="wrap">
          <ChainBadge chainId={chainId ?? FUSE_CHAIN_ID} />
          <WalletControls size="sm" onDisconnected={onDisconnected} />
          <Text fontSize="$1" tone="secondary" data-testid="gov-wallet-state">
            Connected
          </Text>
        </XStack>
      ) : null}
      {mode === 'disconnected' ? (
        <Text fontSize="$1" tone="secondary" data-testid="gov-wallet-state">
          Wallet not connected
        </Text>
      ) : null}
    </YStack>
  )
}
