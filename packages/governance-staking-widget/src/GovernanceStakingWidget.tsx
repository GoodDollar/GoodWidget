import React, { useMemo, useState } from 'react'
import { GoodWidgetProvider, WalletControls, useWallet } from '@goodwidget/core'
import type { EIP1193Provider } from '@goodwidget/core'
import {
  Alert,
  Badge,
  BadgeText,
  Button,
  ButtonText,
  Card,
  Heading,
  Spinner,
  Text,
  TokenAmount,
  WalletChip,
  WidgetVersion,
  XStack,
  YStack,
  getChainDisplayName,
} from '@goodwidget/ui'
import { version } from '../package.json'
import { AmountForm, type ReviewRow } from './AmountForm.tsx'
import { PositionCard } from './PositionCard.tsx'
import { SecondaryButton } from './SecondaryButton.tsx'
import { TransactionNotice } from './TransactionNotice.tsx'
import { useGovernanceStakingAdapter } from './adapter.ts'
import { DEPOSIT_RELEASE, GOODDOLLAR_DECIMALS, GOVERNANCE_STAKING_ADDRESSES } from './contracts.ts'
import { formatTokenAmount, groupThousands, shortenAddress } from './format.ts'
import { FUSE_CHAIN_ID } from './network.ts'
import type {
  GovernanceStakingWidgetAdapterResult,
  GovernanceStakingWidgetProps,
} from './widgetRuntimeContract.ts'

type GovernanceStakingInnerProps = Omit<
  GovernanceStakingWidgetProps,
  'provider' | 'config' | 'defaultTheme' | 'themeOverrides'
>

function useAdapter({
  adapterFactory,
  depositsEnabled = false,
  rpcUrl,
  onTransactionSuccess,
  onTransactionError,
}: GovernanceStakingInnerProps): GovernanceStakingWidgetAdapterResult {
  const liveAdapter = useGovernanceStakingAdapter({
    depositsEnabled,
    rpcUrl,
    onTransactionSuccess,
    onTransactionError,
  })
  return useMemo(
    () => (adapterFactory ? adapterFactory({ depositsEnabled }) : liveAdapter),
    [adapterFactory, depositsEnabled, liveAdapter],
  )
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <YStack gap="$2">
      <Text variant="label">{title}</Text>
      <Text secondary>{body}</Text>
    </YStack>
  )
}

function GovernanceStakingInner(props: GovernanceStakingInnerProps) {
  const { state, actions } = useAdapter(props)
  const { address: walletAddress } = useWallet()
  const [isDepositing, setIsDepositing] = useState(false)

  const isBusy =
    state.transaction?.phase === 'awaiting-signature' || state.transaction?.phase === 'confirming'
  const actionsDisabled = isBusy || state.isWrongNetwork
  const hasLoaded = state.status === 'ready' || state.status === 'empty'
  const canDeposit = state.depositsEnabled && hasLoaded

  const reviewDeposit = (amountRaw: bigint): ReviewRow[] => [
    {
      label: 'Stake',
      value: `${groupThousands(formatTokenAmount(amountRaw, GOODDOLLAR_DECIMALS), GOODDOLLAR_DECIMALS)} G$`,
    },
    {
      label: 'Into',
      value: `Current staking contract ${shortenAddress(GOVERNANCE_STAKING_ADDRESSES[DEPOSIT_RELEASE])}`,
    },
    {
      label: 'Wallet steps',
      value: state.stakeAllowanceRaw >= amountRaw ? 'Stake' : 'Approve, then stake',
    },
  ]

  return (
    <YStack width="100%" gap="$3" padding="$3" data-testid={`gsw-${state.status}`}>
      <XStack justifyContent="space-between" alignItems="center" gap="$2">
        <XStack alignItems="center" gap="$2" flex={1} minWidth={0} flexWrap="wrap">
          <Heading level={6} fontSize={13} letterSpacing={0} flexShrink={1}>
            GOOD Staking
          </Heading>
          <Badge type="info">
            <BadgeText>{getChainDisplayName(FUSE_CHAIN_ID)}</BadgeText>
          </Badge>
        </XStack>
        {walletAddress ? (
          <WalletControls size="sm" />
        ) : (
          state.address && <WalletChip address={state.address} size="sm" />
        )}
      </XStack>

      {state.status === 'disconnected' && (
        <Card width="100%">
          <YStack gap="$4">
            <Message
              title="See your stake and rewards"
              body="Connect your wallet to see the G$ you staked on Fuse and the GOOD it has earned."
            />
            {state.error && (
              <Alert type="error" title="Wallet not connected" message={state.error} />
            )}
            <Button fullWidth onPress={() => void actions.connect()}>
              <ButtonText>Connect wallet</ButtonText>
            </Button>
          </YStack>
        </Card>
      )}

      {state.status === 'loading' && (
        <Card width="100%">
          <XStack gap="$3" alignItems="center">
            <Spinner size="sm" />
            <Text secondary>Loading your staking positions</Text>
          </XStack>
        </Card>
      )}

      {state.status === 'error' && (
        <YStack gap="$3">
          <Alert type="error" title="Positions unavailable" message={state.error ?? ''} />
          <SecondaryButton label="Try again" fullWidth onPress={() => void actions.refresh()} />
        </YStack>
      )}

      {state.isWrongNetwork && state.status !== 'disconnected' && (
        <YStack gap="$3">
          <Alert
            type={state.networkError ? 'error' : 'warning'}
            title="Your wallet is on another network"
            message={state.networkError ?? 'Switch to Fuse to withdraw G$ or claim GOOD.'}
          />
          <Button fullWidth onPress={() => void actions.switchToFuse()}>
            <ButtonText>Switch to Fuse</ButtonText>
          </Button>
        </YStack>
      )}

      {hasLoaded && (
        <XStack
          justifyContent="space-between"
          alignItems="center"
          gap="$3"
          paddingHorizontal="$1"
          data-testid="gsw-wallet-balance"
        >
          <Text secondary>Available in your wallet</Text>
          <TokenAmount
            token="G$"
            amount={state.walletBalance}
            formattedAmount={groupThousands(state.walletBalance, GOODDOLLAR_DECIMALS)}
            size="sm"
          />
        </XStack>
      )}

      {state.transaction && (
        <TransactionNotice transaction={state.transaction} onDismiss={actions.dismissTransaction} />
      )}

      {state.status === 'empty' && (
        <Card width="100%">
          <Message
            title="No governance stake in this wallet"
            body="This wallet has no G$ staked for GOOD on Fuse and no GOOD left to claim."
          />
        </Card>
      )}

      {state.positions.map((position) => (
        <PositionCard
          key={position.release}
          position={position}
          actionsDisabled={actionsDisabled}
          onWithdraw={(amountRaw) => void actions.withdraw(position.release, amountRaw)}
          onClaim={() => void actions.claimRewards(position.release)}
        />
      ))}

      {canDeposit && (
        <Card width="100%" data-testid="gsw-deposit">
          <YStack gap="$3">
            <Message
              title={state.positions.length > 0 ? 'Stake more G$' : 'Stake G$'}
              body="Staked G$ earns GOOD every block. You can withdraw it at any time."
            />
            {isDepositing ? (
              <AmountForm
                availableRaw={state.walletBalanceRaw}
                availableLabel="In your wallet"
                submitLabel="Stake"
                disabled={actionsDisabled}
                review={reviewDeposit}
                onCancel={() => setIsDepositing(false)}
                onSubmit={(amountRaw) => {
                  setIsDepositing(false)
                  void actions.deposit(amountRaw)
                }}
              />
            ) : (
              <SecondaryButton
                label="Stake G$"
                fullWidth
                disabled={actionsDisabled || state.walletBalanceRaw <= 0n}
                onPress={() => setIsDepositing(true)}
              />
            )}
          </YStack>
        </Card>
      )}
    </YStack>
  )
}

export function GovernanceStakingWidget({
  provider,
  config,
  defaultTheme = 'dark',
  themeOverrides,
  ...innerProps
}: GovernanceStakingWidgetProps) {
  return (
    <GoodWidgetProvider
      provider={provider as EIP1193Provider | undefined}
      config={config}
      defaultTheme={defaultTheme}
      themeOverrides={themeOverrides}
    >
      <GovernanceStakingInner {...innerProps} />
      <WidgetVersion name="Governance Staking" version={version} />
    </GoodWidgetProvider>
  )
}
