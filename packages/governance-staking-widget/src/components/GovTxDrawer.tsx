import React from 'react'
import { Button, ButtonText, Drawer, Spinner, Stepper, Text, XStack, YStack } from '@goodwidget/ui'
import type { StepperStepItem } from '@goodwidget/ui'
import { formatG, formatGood } from '../format.ts'
import { isBusyPhase } from '../hooks/useGovTransactions'
import type { GovTx } from '../hooks/useGovTransactions'
import { ExplorerLink, InlineMessage, SecondaryLabel, TextRow } from './shared'

const TITLES = { withdraw: 'Withdraw G$', claim: 'Claim GOOD', stake: 'Stake G$' } as const

function busyLabel(tx: GovTx): string {
  if (tx.phase === 'awaiting_wallet') return 'Confirm in your wallet...'
  if (tx.kind === 'withdraw') return 'Withdrawing...'
  if (tx.kind === 'claim') return 'Claiming...'
  return tx.step === 'approve' ? 'Approving...' : 'Staking...'
}

function stakeSteps(tx: GovTx): StepperStepItem[] {
  const atStake = tx.step === 'stake' || !tx.needsApprove
  const failed = tx.phase === 'failed'
  const idle = tx.phase === 'review' || tx.phase === 'rejected'
  return [
    {
      id: 'approve',
      title: 'Approve G$',
      description: 'Let the staking contract move this amount of G$.',
      status: atStake ? 'completed' : failed ? 'failed' : idle ? 'ready' : 'active',
    },
    {
      id: 'stake',
      title: 'Stake G$',
      description: 'Stake the approved amount on Fuse.',
      status: atStake ? (failed ? 'failed' : idle ? 'ready' : 'active') : 'pending',
    },
  ]
}

export function GovTxDrawer({
  open,
  tx,
  stakedAfter,
  onConfirm,
  onClose,
}: {
  open: boolean
  tx: GovTx | null
  stakedAfter: bigint | null
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Drawer open={open && tx !== null} onClose={onClose} height="fit">
      {tx ? (
        <DrawerBody
          open={open}
          tx={tx}
          stakedAfter={stakedAfter}
          onConfirm={onConfirm}
          onClose={onClose}
        />
      ) : null}
    </Drawer>
  )
}

function DrawerBody({
  open,
  tx,
  stakedAfter,
  onConfirm,
  onClose,
}: {
  open: boolean
  tx: GovTx
  stakedAfter: bigint | null
  onConfirm: () => void
  onClose: () => void
}) {
  const busy = isBusyPhase(tx.phase)
  const subtitle =
    tx.phase === 'confirming'
      ? tx.slow
        ? 'This is taking longer than usual. It is still pending on Fuse; this updates once it is confirmed.'
        : 'Submitted. Waiting for confirmation on Fuse.'
      : busy
        ? 'Approve the request in your wallet. Nothing is sent until you confirm.'
        : 'Review the details, then confirm in your wallet.'
  const amountText =
    tx.kind === 'claim' ? `${formatGood(tx.good ?? 0n)} GOOD` : `${formatG(tx.amount ?? 0n)} G$`

  return (
    <YStack
      gap="$4"
      alignSelf="stretch"
      paddingTop="$2"
      data-testid="gov-drawer"
      data-phase={tx.phase}
      data-open={open}
    >
      <YStack gap="$1" paddingRight="$8">
        <Text fontSize="$5" fontWeight="600" data-testid="gov-drawer-title">
          {TITLES[tx.kind]}
        </Text>
        <Text fontSize="$2" tone="secondary" data-testid="gov-drawer-subtitle">
          {subtitle}
        </Text>
      </YStack>

      <YStack gap="$2" alignSelf="stretch">
        <TextRow label="Position" value={tx.kind === 'stake' ? 'Current stake' : 'Current stake'} />
        <TextRow label="Amount" value={amountText} testId="gov-drawer-amount" />
        {tx.kind === 'withdraw' && tx.good !== null && tx.good > 0n ? (
          <TextRow
            label="Also pays out"
            value={`${formatGood(tx.good)} GOOD`}
            testId="gov-drawer-payout"
          />
        ) : null}
        {tx.kind === 'withdraw' && stakedAfter !== null ? (
          <TextRow
            label="After"
            value={`${formatG(stakedAfter)} G$ stays staked`}
            testId="gov-drawer-after"
          />
        ) : null}
      </YStack>

      {tx.kind === 'stake' ? <Stepper steps={stakeSteps(tx)} /> : null}

      {tx.phase === 'rejected' ? (
        <InlineMessage tone="warning" message={tx.error ?? ''} testId="gov-drawer-rejected" />
      ) : null}
      {tx.phase === 'failed' ? (
        <InlineMessage
          tone="error"
          message={tx.error ?? ''}
          hash={tx.hash}
          testId="gov-drawer-failed"
        />
      ) : null}
      {busy && tx.hash ? <ExplorerLink hash={tx.hash} fontSize="$2" /> : null}

      <XStack alignSelf="stretch" gap="$2">
        {!busy ? (
          <Button
            variant="secondary"
            size="md"
            flex={1}
            onPress={onClose}
            data-testid="gov-drawer-cancel"
          >
            <SecondaryLabel>Cancel</SecondaryLabel>
          </Button>
        ) : null}
        <Button
          variant="primary"
          size="md"
          flex={1}
          disabled={busy}
          onPress={onConfirm}
          data-testid="gov-drawer-confirm"
          aria-busy={busy}
        >
          <XStack alignItems="center" gap="$2">
            {busy ? <Spinner size="sm" /> : null}
            <ButtonText>
              {busy ? busyLabel(tx) : tx.phase === 'failed' ? 'Try again' : 'Confirm'}
            </ButtonText>
          </XStack>
        </Button>
      </XStack>
    </YStack>
  )
}
