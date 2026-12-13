import React, { useState } from 'react'
import { Button, ButtonText, Card, Text, TokenAmount, XStack, YStack } from '@goodwidget/ui'
import { AmountForm, type ReviewRow } from './AmountForm.tsx'
import { SecondaryButton } from './SecondaryButton.tsx'
import { GOODDOLLAR_DECIMALS } from './contracts.ts'
import { formatTokenAmount, groupThousands, shortenAddress } from './format.ts'
import type { GovernanceStakingPosition } from './widgetRuntimeContract.ts'

interface PositionCardProps {
  position: GovernanceStakingPosition
  actionsDisabled: boolean
  onWithdraw: (amountRaw: bigint) => void
  onClaim: () => void
}

function formatGoodDollar(amountRaw: bigint): string {
  return `${groupThousands(formatTokenAmount(amountRaw, GOODDOLLAR_DECIMALS), GOODDOLLAR_DECIMALS)} G$`
}

export function PositionCard({
  position,
  actionsDisabled,
  onWithdraw,
  onClaim,
}: PositionCardProps) {
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  const hasStake = position.stakedRaw > 0n
  const hasRewards = position.pendingRewardsRaw > 0n
  const rewardToken = position.isDeprecated ? 'retired GOOD' : 'GOOD'

  const reviewWithdraw = (amountRaw: bigint): ReviewRow[] => [
    { label: 'Withdraw', value: formatGoodDollar(amountRaw) },
    {
      label: 'From',
      value: `${position.isDeprecated ? 'Retired' : 'Current'} staking contract ${shortenAddress(position.contractAddress)}`,
    },
    { label: 'Stake left', value: formatGoodDollar(position.stakedRaw - amountRaw) },
    ...(hasRewards
      ? [{ label: 'Also paid out', value: `${position.pendingRewards} ${rewardToken}` }]
      : []),
  ]

  return (
    <Card width="100%" data-testid={`gsw-position-${position.release}`}>
      <YStack gap="$4">
        <YStack gap="$1">
          <Text variant="label">
            {position.isDeprecated ? 'Staked in the previous contract' : 'Staked for GOOD'}
          </Text>
          <TokenAmount
            token="G$"
            amount={position.staked}
            formattedAmount={groupThousands(position.staked, GOODDOLLAR_DECIMALS)}
            size="xl"
          />
          {position.isDeprecated && (
            <Text secondary>
              This contract is retired. Its rewards are paid in a retired GOOD token, so claiming is
              unavailable here. Withdraw your G$ to move it out.
            </Text>
          )}
        </YStack>

        <YStack gap="$2">
          <XStack justifyContent="space-between" alignItems="center" gap="$3">
            <Text secondary>{position.isDeprecated ? 'Unclaimed' : 'Ready to claim'}</Text>
            <TokenAmount token={rewardToken} amount={position.pendingRewards} size="sm" />
          </XStack>
          <XStack justifyContent="space-between" alignItems="center" gap="$3">
            <Text secondary>Claimed so far</Text>
            <TokenAmount
              token={rewardToken}
              amount={position.claimedRewards}
              size="sm"
              variant="secondary"
            />
          </XStack>
        </YStack>

        {isWithdrawing ? (
          <AmountForm
            availableRaw={position.stakedRaw}
            availableLabel="Staked"
            submitLabel="Withdraw"
            disabled={actionsDisabled}
            review={reviewWithdraw}
            onCancel={() => setIsWithdrawing(false)}
            onSubmit={(amountRaw) => {
              setIsWithdrawing(false)
              onWithdraw(amountRaw)
            }}
          />
        ) : (
          <XStack gap="$3">
            <SecondaryButton
              label="Withdraw G$"
              flex={1}
              disabled={actionsDisabled || !hasStake}
              onPress={() => setIsWithdrawing(true)}
            />
            <Button
              flex={1}
              disabled={position.isDeprecated || actionsDisabled || !hasRewards}
              onPress={onClaim}
            >
              <ButtonText>{position.isDeprecated ? 'Claim unavailable' : 'Claim GOOD'}</ButtonText>
            </Button>
          </XStack>
        )}
      </YStack>
    </Card>
  )
}
