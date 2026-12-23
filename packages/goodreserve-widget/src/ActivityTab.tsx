import {
  Anchor,
  Badge,
  BadgeText,
  Button,
  ButtonText,
  Card,
  Heading,
  Icon,
  Spinner,
  Text,
  XStack,
  YStack,
} from '@goodwidget/ui'
import type { ReserveHistoryItem, ReserveHistoryView } from './widgetRuntimeContract'
import { formatTokenAmount } from './amount'
import { explorerTxUrl } from './explorer'

interface ActivityTabProps {
  history: ReserveHistoryView
  hasWallet: boolean
  pendingSwap?: { hash: string; chainId: number }
  onRefresh: () => void
}

// One swap: direction badge, amounts, time and an explorer link.
function ActivityRow({ item }: { item: ReserveHistoryItem }) {
  const timeLabel =
    item.timestamp === null ? 'Time unavailable' : new Date(item.timestamp * 1000).toLocaleString()
  return (
    <Card
      testID="GoodReserveWidget-history-row"
      padding="$3"
      gap="$2"
      backgroundColor="$backgroundSurface"
    >
      <XStack justifyContent="space-between" alignItems="center">
        <Text fontWeight="600">
          {formatTokenAmount(item.amountIn)} {item.tokenInSymbol} →{' '}
          {formatTokenAmount(item.amountOut)} {item.tokenOutSymbol}
        </Text>
        <Badge type={item.direction === 'buy' ? 'success' : 'info'}>
          <BadgeText>{item.direction === 'buy' ? 'Buy' : 'Sell'}</BadgeText>
        </Badge>
      </XStack>
      <XStack justifyContent="space-between" alignItems="center">
        <Text secondary fontSize={12}>
          {timeLabel}
        </Text>
        <Anchor
          href={explorerTxUrl(item.chainId, item.hash)}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Text fontSize={12} color="$primary">
            View on explorer ↗
          </Text>
        </Anchor>
      </XStack>
    </Card>
  )
}

// Scan progress line: what is being loaded and how far back swaps were checked.
function ScanProgress({ history }: { history: ReserveHistoryView }) {
  const checkedBackTo =
    history.scannedBackToMs === null ? null : new Date(history.scannedBackToMs).toLocaleDateString()
  if (history.status === 'loading') {
    return (
      <XStack testID="GoodReserveWidget-history-progress" gap="$2" alignItems="center">
        <Spinner size="sm" />
        <Text secondary fontSize={12}>
          Loading the latest week…
        </Text>
      </XStack>
    )
  }
  if (history.status === 'backfilling') {
    return (
      <XStack testID="GoodReserveWidget-history-progress" gap="$2" alignItems="center">
        <Spinner size="sm" />
        <Text secondary fontSize={12}>
          {checkedBackTo
            ? `Checked back to ${checkedBackTo}. Loading older swaps…`
            : 'Loading older swaps…'}
        </Text>
      </XStack>
    )
  }
  if (history.status === 'ready' && checkedBackTo) {
    return (
      <Text testID="GoodReserveWidget-history-progress" secondary fontSize={12}>
        {`Checked back to ${checkedBackTo}.`}
      </Text>
    )
  }
  return null
}

// Activity tab: the connected wallet's reserve swaps for the last 30 days (plus any older swaps
// that are still cached on this device), newest first.
export function ActivityTab({ history, hasWallet, pendingSwap, onRefresh }: ActivityTabProps) {
  const showPending = pendingSwap && !history.items.some((item) => item.hash === pendingSwap.hash)
  const isScanning = history.status === 'loading' || history.status === 'backfilling'

  if (!hasWallet) {
    return (
      <Card testID="GoodReserveWidget-history-no-wallet" padding="$6" alignItems="center">
        <Text secondary center>
          Connect your wallet to see your swap activity.
        </Text>
      </Card>
    )
  }

  return (
    <YStack testID="GoodReserveWidget-history" gap="$2" paddingVertical="$2">
      <XStack justifyContent="space-between" alignItems="center">
        <Heading level={4}>Swap activity</Heading>
        <Button
          testID="GoodReserveWidget-history-refresh"
          size="sm"
          variant="ghost"
          iconSize="sm"
          disabled={isScanning}
          onPress={onRefresh}
          aria-label="Refresh activity"
        >
          <Icon name="refresh" size="sm" color="muted" />
        </Button>
      </XStack>

      <Text testID="GoodReserveWidget-history-lookback" secondary fontSize={12}>
        {`Scans an estimated block range for the last ${history.lookbackDays} days. Older swaps appear only if still cached on this device.`}
      </Text>

      <ScanProgress history={history} />

      {history.error && (
        <YStack gap="$2">
          <Text testID="GoodReserveWidget-history-error" color="$warning" fontSize={12}>
            {history.error}
          </Text>
          <Button size="sm" variant="secondary" onPress={onRefresh} disabled={isScanning}>
            <ButtonText>Retry</ButtonText>
          </Button>
        </YStack>
      )}

      {showPending && (
        <Card testID="GoodReserveWidget-history-pending" padding="$3" gap="$2">
          <Text fontWeight="600">Swap pending</Text>
          <Anchor
            href={explorerTxUrl(pendingSwap.chainId, pendingSwap.hash)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Text fontSize={12} color="$primary">
              View on explorer ↗
            </Text>
          </Anchor>
        </Card>
      )}

      {history.status === 'ready' &&
        history.items.length === 0 &&
        !history.error &&
        !showPending && (
          <Card testID="GoodReserveWidget-history-empty" padding="$6" alignItems="center">
            <Text secondary center>
              {`No swaps found in the last ${history.lookbackDays} days (estimated).`}
            </Text>
          </Card>
        )}

      <YStack gap="$2">
        {history.items.map((item) => (
          <ActivityRow key={`${item.hash}:${item.logIndex ?? 0}`} item={item} />
        ))}
      </YStack>
    </YStack>
  )
}
