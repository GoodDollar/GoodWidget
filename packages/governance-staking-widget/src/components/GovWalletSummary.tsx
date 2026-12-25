import React from 'react'
import { YStack } from '@goodwidget/ui'
import { formatG } from '../format.ts'
import { AmountRow } from './shared'

export function GovWalletSummary({
  available,
  staked,
}: {
  available: bigint
  staked: bigint | null
}) {
  return (
    <YStack
      alignSelf="stretch"
      gap="$3"
      padding="$4"
      backgroundColor="$background"
      borderColor="$borderColor"
      borderWidth={1}
      borderRadius="$3"
      data-testid="gov-summary"
    >
      <AmountRow
        label="Available G$"
        amount={formatG(available)}
        token="G$"
        testId="gov-available"
      />
      {staked !== null ? (
        <>
          <YStack alignSelf="stretch" height={1} backgroundColor="$borderColor" />
          <AmountRow
            label="Total staked G$"
            amount={formatG(staked)}
            token="G$"
            testId="gov-total-staked"
          />
        </>
      ) : null}
    </YStack>
  )
}
