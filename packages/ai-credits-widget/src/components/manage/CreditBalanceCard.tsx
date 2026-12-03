import { Card, Spinner, Text, TrendingUp, XStack } from '@goodwidget/ui'
import { StatValue } from './StatValue'

/** On-chain balance already formatted for display, each amount without its `US$` symbol. */
export interface CreditBalanceDisplay {
  total: string
  available: string
  locked: string
}

/** One "label ... amount" line under the headline total. */
function BalanceBreakdownRow({
  label,
  amount,
  testId,
}: {
  label: string
  amount: string
  testId: string
}) {
  return (
    <XStack justifyContent="space-between" alignItems="baseline" data-testid={testId}>
      <Text fontSize="$1" tone="soft">
        {label}
      </Text>
      <StatValue value={amount} unit="US$" unitPosition="prefix" />
    </XStack>
  )
}

/**
 * Headline balance: full width, with the monthly credit as a pill underneath
 * rather than its own cell, so the number you check most has the whole row.
 * The total is the on-chain available plus channel-locked balance; a spinner
 * stands in while it loads or when the on-chain read failed. The spinner sits in a
 * wrapper because it does not forward test ids.
 */
export function CreditBalanceCard({
  balance,
  monthlyCredit,
}: {
  balance: CreditBalanceDisplay | null
  /** Already carries its `US$` symbol — the pill sets it inline, not alongside. */
  monthlyCredit: string | null
}) {
  return (
    <Card raised borderWidth={0} width="100%" gap="$2">
      <Text fontSize="$1" tone="soft">
        Credit balance
      </Text>
      {balance !== null ? (
        <>
          <StatValue
            value={balance.total}
            unit="US$"
            unitPosition="prefix"
            fontSize="$8"
            unitFontSize="$5"
          />
          <BalanceBreakdownRow
            label="Available"
            amount={balance.available}
            testId="balance-available"
          />
          <BalanceBreakdownRow
            label="Locked in channels"
            amount={balance.locked}
            testId="balance-locked"
          />
        </>
      ) : (
        <XStack data-testid="balance-loading">
          <Spinner size="sm" />
        </XStack>
      )}
      {monthlyCredit ? (
        <XStack
          alignSelf="flex-start"
          alignItems="center"
          gap="$1"
          paddingHorizontal="$2"
          paddingVertical="$1"
          borderRadius="$full"
          backgroundColor="$infoMuted"
        >
          <TrendingUp size={14} color="$primary" />
          <Text fontSize="$1" fontWeight="700" color="$primary">
            {/* `<US$0.01` is already an approximation; a `~` on top reads as noise. */}
            {monthlyCredit.startsWith('<') ? monthlyCredit : `~${monthlyCredit}`} / month
          </Text>
        </XStack>
      ) : null}
    </Card>
  )
}
