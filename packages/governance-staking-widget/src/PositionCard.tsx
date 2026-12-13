import React, { useState } from 'react'
import {
  Button,
  ButtonText,
  Card,
  Separator,
  Text,
  TokenAmount,
  XStack,
  YStack,
} from '@goodwidget/ui'
import { AmountForm } from './AmountForm.tsx'
import { GOODDOLLAR_DECIMALS } from './contracts.ts'
import { groupThousands } from './format.ts'
import type { GovernanceStakingPosition } from './widgetRuntimeContract.ts'

interface PositionCardProps {
  position: GovernanceStakingPosition
  actionsDisabled: boolean
  onWithdraw: (amountRaw: bigint) => void
  onClaim: () => void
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
              This contract is retired and no longer pays GOOD. Withdraw your G$ to move it out.
            </Text>
          )}
        </YStack>

        {!position.isDeprecated && (
          <>
            <Separator />
            <XStack justifyContent="space-between" gap="$3">
              <YStack gap="$1" flex={1}>
                <Text secondary>Ready to claim</Text>
                <TokenAmount token="GOOD" amount={position.pendingRewards} size="md" />
              </YStack>
              <YStack gap="$1" flex={1}>
                <Text secondary>Claimed so far</Text>
                <TokenAmount
                  token="GOOD"
                  amount={position.claimedRewards}
                  size="md"
                  variant="secondary"
                />
              </YStack>
            </XStack>
          </>
        )}

        {isWithdrawing ? (
          <AmountForm
            availableRaw={position.stakedRaw}
            availableLabel="Staked"
            submitLabel="Withdraw"
            disabled={actionsDisabled}
            onCancel={() => setIsWithdrawing(false)}
            onSubmit={(amountRaw) => {
              setIsWithdrawing(false)
              onWithdraw(amountRaw)
            }}
          />
        ) : (
          <XStack gap="$3">
            <Button
              variant="secondary"
              flex={1}
              disabled={actionsDisabled || !hasStake}
              onPress={() => setIsWithdrawing(true)}
            >
              <ButtonText color="$primary">Withdraw G$</ButtonText>
            </Button>
            {!position.isDeprecated && (
              <Button flex={1} disabled={actionsDisabled || !hasRewards} onPress={onClaim}>
                <ButtonText>Claim GOOD</ButtonText>
              </Button>
            )}
          </XStack>
        )}
      </YStack>
    </Card>
  )
}
