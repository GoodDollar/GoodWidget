import { Card, Spinner, Text, TrendingUp, XStack } from '@goodwidget/ui'
import { StatValue } from './StatValue'

/** Available/locked split of an on-chain balance, each amount without its `USimport { Card, Spinner, Text, TrendingUp, XStack } from '@goodwidget/ui'
import { StatValue } from './StatValue'

 symbol. */
export interface CreditBalanceBreakdown {
  available: string
  locked: string
}

/** Balance already formatted for display, without the `USimport { Card, Spinner, Text, TrendingUp, XStack } from '@goodwidget/ui'
import { StatValue } from './StatValue'

 symbol. */
export interface CreditBalanceDisplay {
  total: string
  /** Null when there is no on-chain read to split, i.e. only the backend total is known. */
  breakdown: CreditBalanceBreakdown | null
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
 * With a signer the total is the on-chain available plus channel-locked balance, shown
 * with its split; a spinner stands in while it loads or when the on-chain read failed.
 * Without a signer there is no on-chain read, so only the backend total is shown. The spinner sits in a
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
          {balance.breakdown !== null ? (
            <>
              <BalanceBreakdownRow
                label="Available"
                amount={balance.breakdown.available}
                testId="balance-available"
              />
              <BalanceBreakdownRow
                label="Locked in channels"
                amount={balance.breakdown.locked}
                testId="balance-locked"
              />
            </>
          ) : null}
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
