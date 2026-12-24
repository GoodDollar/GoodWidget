import React from 'react'
import { Badge, BadgeText, Button, Icon, Spinner, Text, XStack, YStack } from '@goodwidget/ui'
import { formatG, formatDate } from '../format.ts'
import { describeRow } from '../history.ts'
import type { HistoryRow } from '../history.ts'
import { ActionButton, ExplorerLink, InlineMessage } from './shared'

function rowText(row: HistoryRow): string {
  if (row.status === 'pending') {
    if (row.kind === 'stake') return `Staking ${formatG(row.amount ?? 0n)} G$`
    if (row.kind === 'withdraw') return `Withdrawing ${formatG(row.amount ?? 0n)} G$`
    return 'Claiming GOOD'
  }
  return describeRow(row)
}

const cardProps = {
  alignSelf: 'stretch',
  backgroundColor: '$background',
  borderColor: '$borderColor',
  borderWidth: 1,
  borderRadius: '$3',
} as const

export function GovHistoryHeader({
  refreshing,
  onRefresh,
}: {
  refreshing: boolean
  onRefresh: () => void
}) {
  return (
    <XStack alignSelf="stretch" alignItems="center" justifyContent="space-between">
      <Text fontSize="$4" fontWeight="600">
        Staking history
      </Text>
      <Button
        variant="ghost"
        iconSize="md"
        onPress={onRefresh}
        disabled={refreshing}
        aria-label="Refresh staking history"
        data-testid="gov-history-refresh"
      >
        <Icon name="refresh" size="sm" />
      </Button>
    </XStack>
  )
}

function GovHistoryRow({
  row,
  timestamp,
  datesLoading,
}: {
  row: HistoryRow
  timestamp: number | undefined
  datesLoading: boolean
}) {
  const pending = row.status === 'pending'
  return (
    <YStack
      {...cardProps}
      padding="$3"
      gap="$1"
      data-testid="gov-history-row"
      data-status={row.status}
    >
      <XStack alignItems="center" justifyContent="space-between" gap="$2">
        <Text fontSize="$2" fontWeight="600" flex={1} data-testid="gov-history-row-text">
          {rowText(row)}
        </Text>
        {pending ? (
          <Badge type="warning">
            <BadgeText>Pending</BadgeText>
          </Badge>
        ) : null}
      </XStack>
      <XStack alignItems="center" justifyContent="space-between" gap="$2">
        <Text fontSize="$1" tone="secondary" data-testid="gov-history-row-date">
          {pending
            ? 'Waiting for confirmation'
            : timestamp !== undefined
              ? formatDate(timestamp)
              : datesLoading
                ? 'Loading date...'
                : 'Date unavailable'}
        </Text>
        <ExplorerLink hash={row.hash} />
      </XStack>
    </YStack>
  )
}

export function GovHistoryTab({
  status,
  rows,
  visibleCount,
  timestamps,
  datesLoading,
  refreshing,
  refreshFailed,
  onRefresh,
  onShowMore,
}: {
  status: 'idle' | 'loading' | 'ready' | 'error'
  rows: HistoryRow[]
  visibleCount: number
  timestamps: Record<string, number>
  datesLoading: boolean
  refreshing: boolean
  refreshFailed: boolean
  onRefresh: () => void
  onShowMore: () => void
}) {
  const shown = rows.slice(0, visibleCount)
  const hasRows = rows.length > 0

  return (
    <YStack alignSelf="stretch" gap="$3" data-testid="gov-history">
      <GovHistoryHeader refreshing={refreshing} onRefresh={onRefresh} />

      {status === 'error' && !hasRows ? (
        <YStack
          {...cardProps}
          padding="$4"
          gap="$3"
          alignItems="center"
          data-testid="gov-history-error"
        >
          <Text fontSize="$2" textAlign="center">
            Your staking history could not be loaded from Fuse.
          </Text>
          <ActionButton
            label="Try again"
            variant="secondary"
            onPress={onRefresh}
            testId="gov-history-retry"
          />
        </YStack>
      ) : null}

      {(status === 'idle' || status === 'loading') && !hasRows ? (
        <YStack
          {...cardProps}
          padding="$6"
          gap="$3"
          alignItems="center"
          data-testid="gov-history-loading"
          aria-busy={true}
        >
          <Spinner size="lg" />
          <Text fontSize="$2" tone="secondary">
            Loading your staking history
          </Text>
        </YStack>
      ) : null}

      {status === 'ready' && !hasRows ? (
        <YStack
          {...cardProps}
          padding="$6"
          gap="$2"
          alignItems="center"
          data-testid="gov-history-empty"
        >
          <Text fontSize="$4" fontWeight="600" textAlign="center">
            No staking activity yet
          </Text>
          <Text fontSize="$2" tone="secondary" textAlign="center">
            Stakes, withdrawals and GOOD claims from this wallet will show here.
          </Text>
          <ActionButton
            label="Refresh"
            variant="secondary"
            onPress={onRefresh}
            testId="gov-history-empty-refresh"
          />
        </YStack>
      ) : null}

      {hasRows ? (
        <YStack alignSelf="stretch" gap="$2">
          {status === 'error' ? (
            <InlineMessage
              tone="error"
              message="Your staking history could not be loaded from Fuse. Use Refresh to try again."
              testId="gov-history-load-error"
            />
          ) : null}
          {refreshFailed ? (
            <InlineMessage
              tone="error"
              message="Your staking history could not be refreshed. Showing what we already had."
              testId="gov-history-refresh-error"
            />
          ) : null}
          {shown.map((row) => (
            <GovHistoryRow
              key={row.hash}
              row={row}
              timestamp={
                row.blockNumber !== null ? timestamps[row.blockNumber.toString()] : undefined
              }
              datesLoading={datesLoading}
            />
          ))}
          {rows.length > visibleCount ? (
            <ActionButton
              label="Show more"
              variant="secondary"
              onPress={onShowMore}
              testId="gov-history-show-more"
              alignSelf="stretch"
            />
          ) : null}
        </YStack>
      ) : null}
    </YStack>
  )
}
