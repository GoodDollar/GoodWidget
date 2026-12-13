import React from 'react'
import { Alert, Anchor, Button, ButtonText, XStack, YStack } from '@goodwidget/ui'
import { groupThousands } from './format.ts'
import { explorerTransactionUrl } from './safety.ts'
import type {
  GovernanceStakingTransaction,
  GovernanceStakingTransactionKind,
} from './widgetRuntimeContract.ts'

const SUBJECTS: Record<GovernanceStakingTransactionKind, (amount: string | null) => string> = {
  withdraw: (amount) => `Withdraw ${amount} G$`,
  claim: () => 'Claim GOOD rewards',
  approve: (amount) => `Approve ${amount} G$`,
  deposit: (amount) => `Stake ${amount} G$`,
}

const SUCCESS_MESSAGES: Record<
  GovernanceStakingTransactionKind,
  (amount: string | null) => string
> = {
  withdraw: (amount) => `${amount} G$ is back in your wallet.`,
  claim: () => 'Your GOOD rewards are in your wallet.',
  approve: (amount) => `${amount} G$ approved. Confirm the stake in your wallet next.`,
  deposit: (amount) => `${amount} G$ is now staked.`,
}

interface TransactionNoticeProps {
  transaction: GovernanceStakingTransaction
  onDismiss: () => void
}

export function TransactionNotice({ transaction, onDismiss }: TransactionNoticeProps) {
  const { kind, amount, phase, hash, error, isDelayed } = transaction
  const displayAmount = amount === null ? null : groupThousands(amount)
  const subject = SUBJECTS[kind](displayAmount)
  const explorerUrl = explorerTransactionUrl(hash)
  const isSettled = phase === 'success' || phase === 'error'

  return (
    <YStack gap="$2" data-testid={`gsw-transaction-${phase}`}>
      {phase === 'awaiting-signature' && (
        <Alert type="info" title={subject} message="Confirm the request in your wallet." />
      )}
      {phase === 'confirming' && (
        <Alert
          type={isDelayed ? 'warning' : 'info'}
          title={subject}
          message={
            isDelayed
              ? 'Fuse is taking longer than usual. Actions stay locked until this transaction confirms.'
              : 'Waiting for Fuse to confirm the transaction.'
          }
        />
      )}
      {phase === 'success' && (
        <Alert
          type="success"
          title={`${subject}: done`}
          message={SUCCESS_MESSAGES[kind](displayAmount)}
        />
      )}
      {phase === 'error' && (
        <Alert type="error" title={`${subject}: not completed`} message={error ?? ''} />
      )}
      {(explorerUrl || isSettled) && (
        <XStack justifyContent="space-between" alignItems="center" gap="$3" paddingHorizontal="$1">
          {explorerUrl ? (
            <Anchor href={explorerUrl}>View transaction on Fuse Explorer</Anchor>
          ) : (
            <XStack />
          )}
          {isSettled && (
            <Button variant="text" onPress={onDismiss}>
              <ButtonText color="$primary">Dismiss</ButtonText>
            </Button>
          )}
        </XStack>
      )}
    </YStack>
  )
}
