import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { GoodWidgetProvider, useWallet } from '@goodwidget/core'
import type { EIP1193Provider } from '@goodwidget/core'
import { ToastContainer, WidgetTabs, WidgetVersion, YStack } from '@goodwidget/ui'
import { version } from '../package.json'
import { createGovStakingService } from './chainClient.ts'
import { FUSE_CHAIN_ID } from './constants.ts'
import { mergeHistory } from './history.ts'
import { useGovHistory } from './hooks/useGovHistory'
import { useGovStake } from './hooks/useGovStake'
import { useGovTransactions } from './hooks/useGovTransactions'
import {
  GovAmountStep,
  GovConnect,
  GovEmpty,
  GovHeader,
  GovHistoryTab,
  GovHostWaiting,
  GovLoadingStake,
  GovLoadingSummary,
  GovReadError,
  GovStakeCard,
  GovTxDrawer,
  GovWalletSummary,
  GovWrongNetwork,
} from './components'
import type { GovHeaderMode } from './components'
import { InlineMessage } from './components/shared'
import type { GovStakingService, GovernanceStakingWidgetProps } from './widgetRuntimeContract'

type GovTab = 'staking' | 'history'

interface AmountFlow {
  kind: 'withdraw' | 'stake'
  input: string
}

interface InnerProps {
  service: GovStakingService
  embedded: boolean
  depositsEnabled: boolean
}

function describeError(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : ''
  return message !== '' && message.length < 160 ? message : fallback
}

function GovernanceStakingInner({ service, embedded, depositsEnabled }: InnerProps) {
  const wallet = useWallet()
  const { address, chainId, provider } = wallet
  const connected = address !== null
  const onFuse = chainId === FUSE_CHAIN_ID
  const ready = connected && onFuse

  const [tab, setTab] = useState<GovTab>('staking')
  const [flow, setFlow] = useState<AmountFlow | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [switching, setSwitching] = useState(false)
  const [switchError, setSwitchError] = useState<string | null>(null)

  const stake = useGovStake(service, address, ready)
  const history = useGovHistory(service, ready ? address : null, tab === 'history')
  const transactions = useGovTransactions({
    service,
    account: address,
    chainId,
    provider,
    verifyAccount: wallet.verifyAccount,
    onConfirmed: stake.refreshAfter,
  })

  const { bindInvalidate, forgetConfirmed } = transactions
  useEffect(() => bindInvalidate(history.invalidate), [bindInvalidate, history.invalidate])

  const fetchedHashes = useMemo(() => history.rows.map((row) => row.hash), [history.rows])
  useEffect(() => {
    if (history.status === 'ready') forgetConfirmed(fetchedHashes)
  }, [history.status, fetchedHashes, forgetConfirmed])

  useEffect(() => {
    setFlow(null)
    setTab('staking')
  }, [address, chainId])

  useEffect(() => {
    if (!ready && tab === 'history') setTab('staking')
  }, [ready, tab])

  const { notice, cardError, busy } = transactions
  useEffect(() => {
    if (notice || cardError || busy) setFlow(null)
  }, [notice, cardError, busy])

  const position = stake.position
  const hasStake = position !== null && position.staked > 0n

  const connect = useCallback(async () => {
    setConnecting(true)
    setConnectError(null)
    try {
      await wallet.connect()
    } catch (error) {
      setConnectError(describeError(error, 'We could not connect a wallet. Try again.'))
    } finally {
      setConnecting(false)
    }
  }, [wallet])

  const switchToFuse = useCallback(async () => {
    setSwitching(true)
    setSwitchError(null)
    try {
      await wallet.switchChain(FUSE_CHAIN_ID)
    } catch (error) {
      setSwitchError(
        describeError(error, 'We could not switch networks. Switch to Fuse in your wallet.'),
      )
    } finally {
      setSwitching(false)
    }
  }, [wallet])

  const startWithdraw = () => {
    if (transactions.busy) {
      transactions.openReview({ kind: 'withdraw', amount: null, good: null })
      return
    }
    setFlow({ kind: 'withdraw', input: '' })
  }

  const startStake = () => {
    if (transactions.busy) {
      transactions.openReview({ kind: 'stake', amount: null, good: null })
      return
    }
    setFlow({ kind: 'stake', input: '' })
  }

  const startClaim = () => {
    transactions.openReview({ kind: 'claim', amount: null, good: position?.claimable ?? null })
  }

  const extraRows = useMemo(() => {
    const merged = mergeHistory(history.rows, transactions.placeholders)
    return { rows: merged, extra: merged.length - history.rows.length }
  }, [history.rows, transactions.placeholders])
  const historyRows = history.status === 'ready' ? extraRows.rows : transactions.placeholders

  const headerMode: GovHeaderMode = embedded ? 'embedded' : connected ? 'connected' : 'disconnected'

  const renderStaking = () => {
    if (!connected && embedded) return <GovHostWaiting />
    if (!connected) {
      return (
        <>
          <GovConnect onConnect={connect} busy={connecting} />
          {connectError ? (
            <InlineMessage tone="error" message={connectError} testId="gov-connect-error" />
          ) : null}
        </>
      )
    }
    if (!onFuse)
      return <GovWrongNetwork onSwitch={switchToFuse} busy={switching} error={switchError} />
    if (stake.status === 'idle' || stake.status === 'loading') {
      return (
        <>
          <GovLoadingSummary />
          <GovLoadingStake />
        </>
      )
    }
    if (stake.status === 'error' || position === null) return <GovReadError onRetry={stake.retry} />

    const canStake = depositsEnabled && position.available > 0n
    const amountStep =
      flow?.kind === 'withdraw' && hasStake ? (
        <GovAmountStep
          kind="withdraw"
          max={position.staked}
          value={flow.input}
          onChange={(input) => setFlow({ kind: 'withdraw', input })}
          onBack={() => setFlow(null)}
          onReview={(amount) =>
            transactions.openReview({
              kind: 'withdraw',
              amount,
              good: position.claimable,
              stakedAfter: position.staked - amount,
            })
          }
        />
      ) : flow?.kind === 'stake' && canStake ? (
        <GovAmountStep
          kind="stake"
          max={position.available}
          value={flow.input}
          onChange={(input) => setFlow({ kind: 'stake', input })}
          onBack={() => setFlow(null)}
          onReview={(amount) =>
            transactions.openReview({
              kind: 'stake',
              amount,
              good: null,
              needsApprove: position.allowance < amount,
            })
          }
        />
      ) : null

    return (
      <>
        <GovWalletSummary
          available={position.available}
          staked={hasStake ? position.staked : null}
        />
        {amountStep ??
          (hasStake ? (
            <GovStakeCard
              staked={position.staked}
              claimable={position.claimable}
              notice={notice}
              cardError={cardError}
              depositsEnabled={canStake}
              onWithdraw={startWithdraw}
              onClaim={startClaim}
              onStake={startStake}
              onDismissNotice={transactions.dismissNotice}
              onDismissError={transactions.dismissCardError}
            />
          ) : (
            <>
              {notice ? (
                <InlineMessage
                  tone="success"
                  message={notice.message}
                  hash={notice.hash}
                  testId="gov-notice"
                  onDismiss={transactions.dismissNotice}
                />
              ) : null}
              {cardError ? (
                <InlineMessage
                  tone="error"
                  message={cardError.message}
                  hash={cardError.hash}
                  testId="gov-card-error"
                  onDismiss={transactions.dismissCardError}
                />
              ) : null}
              <GovEmpty onStake={canStake ? startStake : undefined} />
            </>
          ))}
      </>
    )
  }

  const tx = transactions.tx
  return (
    <YStack gap="$4" padding="$4" width="100%" data-testid="gov-root">
      <GovHeader mode={headerMode} chainId={chainId} />
      <WidgetTabs
        tabs={[
          { id: 'staking', label: 'Staking' },
          { id: 'history', label: 'History' },
        ]}
        activeTab={tab}
        onTabChange={(id) => setTab(id === 'history' ? 'history' : 'staking')}
        isTabDisabled={(id) => id === 'history' && !ready}
        withConnectionStatus={false}
      />
      {tab === 'history' && ready ? (
        <GovHistoryTab
          status={history.status}
          rows={historyRows}
          visibleCount={history.visibleCount + (history.status === 'ready' ? extraRows.extra : 0)}
          timestamps={history.timestamps}
          datesLoading={history.datesLoading}
          refreshing={history.refreshing}
          refreshFailed={history.refreshFailed}
          onRefresh={history.refresh}
          onShowMore={history.showMore}
        />
      ) : (
        <YStack gap="$3" alignSelf="stretch" data-testid="gov-staking-tab">
          {renderStaking()}
        </YStack>
      )}
      <GovTxDrawer
        open={transactions.drawerOpen}
        tx={tx}
        stakedAfter={tx?.kind === 'withdraw' ? tx.stakedAfter : null}
        onConfirm={transactions.confirm}
        onClose={transactions.closeDrawer}
      />
    </YStack>
  )
}

export function GovernanceStakingWidget({
  provider,
  connectOverride,
  embedded = false,
  disconnectOverride,
  disconnectLabel,
  disconnectIcon,
  addressOverride,
  chainIdOverride,
  switchChainOverride,
  availableChainIdsOverride,
  depositsEnabled = false,
  themeOverrides,
  config,
  defaultTheme = 'dark',
  service,
  rpcUrl,
  testId,
}: GovernanceStakingWidgetProps) {
  const resolvedService = useMemo(
    () => service ?? createGovStakingService({ rpcUrl }),
    [service, rpcUrl],
  )
  return (
    <GoodWidgetProvider
      provider={provider as EIP1193Provider | undefined}
      connectOverride={connectOverride}
      disconnectOverride={disconnectOverride}
      disconnectLabel={disconnectLabel}
      disconnectIcon={disconnectIcon}
      addressOverride={addressOverride}
      chainIdOverride={chainIdOverride}
      switchChainOverride={switchChainOverride}
      availableChainIdsOverride={availableChainIdsOverride}
      config={config}
      themeOverrides={themeOverrides}
      defaultTheme={defaultTheme}
    >
      <YStack backgroundColor="$background" width="100%" data-testid={testId}>
        <GovernanceStakingInner
          service={resolvedService}
          embedded={embedded}
          depositsEnabled={depositsEnabled}
        />
        <ToastContainer />
        <WidgetVersion name="Governance Staking" version={version} />
      </YStack>
    </GoodWidgetProvider>
  )
}
