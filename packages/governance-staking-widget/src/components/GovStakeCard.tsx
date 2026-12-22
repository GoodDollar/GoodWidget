import React from 'react'
import { Badge, BadgeText, Text, XStack, YStack } from '@goodwidget/ui'
import { formatG, formatGood } from '../format.ts'
import type { GovCardError, GovNotice } from '../hooks/useGovTransactions'
import { ActionButton, AmountRow, InlineMessage } from './shared'

export function GovStakeCard({
  staked,
  claimable,
  notice,
  cardError,
  depositsEnabled,
  onWithdraw,
  onClaim,
  onStake,
  onDismissNotice,
  onDismissError,
}: {
  staked: bigint
  claimable: bigint
  notice: GovNotice | null
  cardError: GovCardError | null
  depositsEnabled: boolean
  onWithdraw: () => void
  onClaim: () => void
  onStake: () => void
  onDismissNotice: () => void
  onDismissError: () => void
}) {
  const canClaim = claimable > 0n
  return (
    <YStack
      alignSelf="stretch"
      gap="$3"
      padding="$4"
      backgroundColor="$background"
      borderColor="$borderColor"
      borderWidth={1}
      borderRadius="$3"
      data-testid="gov-stake-card"
    >
      <XStack alignSelf="stretch" alignItems="center" gap="$2">
        <YStack flex={1} gap="$1">
          <Text fontSize="$4" fontWeight="600">
            Current stake
          </Text>
          <Text fontSize="$1" tone="secondary">
            Fuse · current contract
          </Text>
        </YStack>
        <Badge type="success">
          <BadgeText>Current</BadgeText>
        </Badge>
      </XStack>
      <YStack alignSelf="stretch" gap="$2">
        <AmountRow label="Staked G$" amount={formatG(staked)} token="G$" testId="gov-staked" />
        <AmountRow
          label="Claimable GOOD"
          amount={formatGood(claimable)}
          token="GOOD"
          testId="gov-claimable"
        />
      </YStack>
      {!canClaim ? (
        <Text fontSize="$1" tone="secondary" data-testid="gov-no-claim-note">
          No GOOD to claim yet. Claim GOOD appears here once there is a claimable balance.
        </Text>
      ) : null}
      {notice ? (
        <InlineMessage
          tone="success"
          message={notice.message}
          hash={notice.hash}
          testId="gov-notice"
          onDismiss={onDismissNotice}
        />
      ) : null}
      {cardError ? (
        <InlineMessage
          tone="error"
          message={cardError.message}
          hash={cardError.hash}
          testId="gov-card-error"
          onDismiss={onDismissError}
        />
      ) : null}
      <XStack alignSelf="stretch" gap="$2" flexWrap="wrap">
        <ActionButton
          label="Withdraw"
          variant="secondary"
          onPress={onWithdraw}
          testId="gov-withdraw-open"
        />
        {canClaim ? (
          <ActionButton label="Claim GOOD" onPress={onClaim} testId="gov-claim-open" />
        ) : null}
        {depositsEnabled ? (
          <ActionButton
            label="Stake more"
            variant="secondary"
            onPress={onStake}
            testId="gov-stake-open"
          />
        ) : null}
      </XStack>
    </YStack>
  )
}
