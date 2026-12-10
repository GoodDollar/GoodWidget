import React, { useMemo, useState } from 'react'
import {
  Button,
  ButtonText,
  Card,
  Coins,
  Gift,
  Heading,
  Input,
  Repeat,
  Spinner,
  Text,
  Wallet,
  XStack,
  YStack,
} from '@goodwidget/ui'
import type {
  AiCreditsOnChainBalance,
  AiCreditsWidgetAdapterActions,
  AiCreditsWidgetAdapterState,
} from '../../widgetRuntimeContract'
import { bonusForfeitMicro, quoteTotalUsdMicro, usdDisplayToMicro } from '../../quoteMath'
import {
  formatExactGAmount,
  formatGValue,
  formatUsdMicroAmount,
  formatUsdMicroValue,
  isGValueCompacted,
} from '../../format'
import {
  BUYER_KEY_REQUIRED_CLOSE_TOOLTIP,
  BUYER_KEY_REQUIRED_WITHDRAW_TOOLTIP,
  WITHDRAW_TOOLTIP,
} from '../shared/constants'
import { HoverTooltip, InfoTooltip } from '../shared/tooltips'
import { compactButtonProps } from '../shared/styles'
import { AiCreditsStatusNotice } from '../theme/cards'
import { CreditBalanceCard, type CreditBalanceDisplay } from './CreditBalanceCard'
import { StatValue } from './StatValue'

interface CreditsManagementCardProps {
  state: AiCreditsWidgetAdapterState
  actions: Pick<AiCreditsWidgetAdapterActions, 'closeChannel' | 'withdrawCredits'>
}

/** Lucide glyph a stat cell shows in the chip above its label. */
type StatGlyph = React.ComponentType<{ size?: number; color?: string }>

function StatCell({
  label,
  icon: Glyph,
  children,
}: {
  label: string
  icon?: StatGlyph
  children: React.ReactNode
}) {
  return (
    <Card
      raised
      borderWidth={0}
      flexGrow={1}
      flexBasis={0}
      padding="$3"
      // Two groups, not three siblings: the glyph sits apart, and the label
      // binds tight to the number it names.
      gap="$1"
    >
      {Glyph ? (
        <XStack
          width={28}
          height={28}
          borderRadius="$2"
          backgroundColor="$background"
          alignItems="center"
          justifyContent="center"
        >
          <Glyph size={16} color="$colorSoft" />
        </XStack>
      ) : null}
      <YStack>
        <Text fontSize="$1" tone="soft">
          {label}
        </Text>
        {children}
      </YStack>
    </Card>
  )
}

/** One row of stat cards. Pairs are explicit so widths never depend on wrapping. */
function StatRow({ children }: { children: React.ReactNode }) {
  return (
    <XStack gap="$1" width="100%" alignItems="stretch">
      {children}
    </XStack>
  )
}

/**
 * Wraps a G$ amount's rendering with a hover/focus/press tooltip showing the exact
 * value. Only abbreviated amounts hide digits, so any other amount renders untouched.
 */
function ExactGAmountHover({ amount, children }: { amount: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const exact = formatExactGAmount(amount)
  if (!isGValueCompacted(amount)) {
    return <>{children}</>
  }

  return (
    <XStack
      position="relative"
      cursor="help"
      alignItems="center"
      tabIndex={0}
      accessibilityLabel={exact}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onPress={() => setOpen((prev) => !prev)}
    >
      {children}
      {open && (
        <YStack
          position="absolute"
          bottom="100%"
          left={0}
          marginBottom="$1"
          backgroundColor="$background"
          borderWidth={1}
          borderColor="$borderColor"
          borderRadius="$2"
          padding="$2"
          zIndex={100}
          pointerEvents="none"
        >
          <Text fontSize="$1" lineHeight="$2" color="$color" whiteSpace="nowrap">
            {exact}
          </Text>
        </YStack>
      )}
    </XStack>
  )
}

function CompactGStatValue({ amount }: { amount: string }) {
  return (
    <ExactGAmountHover amount={amount}>
      <StatValue value={formatGValue(amount)} unit="G$" unitPosition="suffix" />
    </ExactGAmountHover>
  )
}

/** Stat cells render the currency beside the number, so the value stays bare. */
function formatUsdAmount(usdMicro: string): string {
  return formatUsdMicroValue(usdMicro)
}

/**
 * Deposited G$ with, when part of it came from streaming, the streamed share
 * beside it (`38K G$ (37K streamed)`). The parenthesis is hidden for a zero or
 * missing streamed amount. Like the deposited amount, an abbreviated streamed amount
 * reveals its exact value on hover.
 */
function DepositedStatValue({
  depositedG,
  streamedG,
}: {
  depositedG: string
  streamedG: string | null
}) {
  const hasStreamedAmount = streamedG !== null && Number.parseFloat(streamedG) > 0
  return (
    <XStack alignItems="baseline" flexWrap="wrap" columnGap="$1">
      <CompactGStatValue amount={depositedG} />
      {hasStreamedAmount ? (
        <ExactGAmountHover amount={streamedG}>
          <Text fontSize="$1" tone="soft" data-testid="deposited-streamed">
            ({formatGValue(streamedG)} streamed)
          </Text>
        </ExactGAmountHover>
      ) : null}
    </XStack>
  )
}

/**
 * Formats the on-chain balance for the headline card. The total is available plus
 * locked, summed in micro-USD so no precision is lost before formatting.
 */
function formatCreditBalance(onChainBalance: AiCreditsOnChainBalance): CreditBalanceDisplay {
  const totalUsdMicro = BigInt(onChainBalance.availableUsd) + BigInt(onChainBalance.lockedUsd)
  return {
    total: formatUsdAmount(totalUsdMicro.toString()),
    breakdown: {
      available: formatUsdAmount(onChainBalance.availableUsd),
      locked: formatUsdAmount(onChainBalance.lockedUsd),
    },
  }
}

export function CreditsManagementCard({ state, actions }: CreditsManagementCardProps) {
  const [isClosing, setIsClosing] = useState(false)
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  const [channelId, setChannelId] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const {
    onChainBalance,
    signerPubKey,
    totalCreditUsd,
    totalGdDepositedG,
    totalGdStreamedG,
    monthlyStreamG,
    gdUsdPerToken,
    isGoodIdVerified,
    withdrawableUsd,
    remainingCredits,
    totalBonusUsd,
    signerPrvKey,
  } = state

  const monthlyStreamUsdDisplay = useMemo(() => {
    if (!monthlyStreamG || !gdUsdPerToken) return null
    if (Number.parseFloat(monthlyStreamG) <= 0) return null
    const quote = { depositAmountG: '0', streamAmountG: monthlyStreamG }
    const usdMicro = quoteTotalUsdMicro(quote, gdUsdPerToken, isGoodIdVerified, {
      depositBonusPercent: state.depositBonusPercent,
      streamBonusPercent: state.streamBonusPercent,
    })
    if (usdMicro <= 0n) return null
    return formatUsdMicroAmount(usdMicro.toString())
  }, [
    monthlyStreamG,
    gdUsdPerToken,
    isGoodIdVerified,
    state.depositBonusPercent,
    state.streamBonusPercent,
  ])

  // With a signer, a null on-chain balance (loading or failed read) is passed through
  // untouched: the card shows a spinner rather than falling back to the backend's credit
  // total. Without a signer there is nothing to read on-chain, so the backend total shows.
  const onChainCreditBalanceDisplay = onChainBalance ? formatCreditBalance(onChainBalance) : null
  const backendCreditBalanceDisplay: CreditBalanceDisplay | null =
    totalCreditUsd !== null ? { total: formatUsdAmount(totalCreditUsd), breakdown: null } : null
  const creditBalanceDisplay = signerPubKey
    ? onChainCreditBalanceDisplay
    : backendCreditBalanceDisplay

  const withdrawableDisplay = withdrawableUsd !== null ? formatUsdAmount(withdrawableUsd) : null
  const totalBonusDisplay = totalBonusUsd !== null ? formatUsdAmount(totalBonusUsd) : null
  const hasWithdrawableBalance = withdrawableUsd !== null && BigInt(withdrawableUsd) > 0n
  const withdrawalUnlockAt = Number(remainingCredits?.withdrawalUnlockAt ?? '0')
  const withdrawalsLocked =
    Number.isFinite(withdrawalUnlockAt) && withdrawalUnlockAt * 1000 > Date.now()
  const withdrawalUnlockLabel = withdrawalsLocked
    ? new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date(withdrawalUnlockAt * 1000))
    : null
  const bonusForfeitDisplay = useMemo(() => {
    if (!remainingCredits || !withdrawAmount.trim()) return null
    let amountMicro: bigint
    try {
      amountMicro = BigInt(usdDisplayToMicro(withdrawAmount.trim()))
    } catch {
      return null
    }
    const forfeit = bonusForfeitMicro(
      BigInt(remainingCredits.principalUsd),
      BigInt(remainingCredits.lockedBonusUsd ?? remainingCredits.bonusUsd),
      amountMicro,
    )
    return forfeit > 0n ? formatUsdMicroAmount(forfeit.toString()) : null
  }, [remainingCredits, withdrawAmount])
  const canClose = Boolean(signerPrvKey) && Boolean(channelId.trim()) && !isClosing
  const canWithdraw =
    Boolean(signerPrvKey) &&
    hasWithdrawableBalance &&
    !withdrawalsLocked &&
    Boolean(withdrawAmount.trim()) &&
    !isWithdrawing

  return (
    <Card>
      <Heading level={6}>AI Credits</Heading>

      {/* The stat grid keeps its own tighter rhythm than the form sections below. */}
      <YStack gap="$2" width="100%">
        <CreditBalanceCard balance={creditBalanceDisplay} monthlyCredit={monthlyStreamUsdDisplay} />

        <StatRow>
          <StatCell label="Deposited" icon={Coins}>
            <DepositedStatValue
              depositedG={totalGdDepositedG ?? '0.00'}
              streamedG={totalGdStreamedG}
            />
          </StatCell>
          <StatCell label="Monthly Streaming" icon={Repeat}>
            <CompactGStatValue amount={monthlyStreamG ?? '0.00'} />
          </StatCell>
        </StatRow>

        <StatRow>
          <StatCell label="Bonus" icon={Gift}>
            {totalBonusDisplay !== null ? (
              <StatValue value={totalBonusDisplay} unit="US$" unitPosition="prefix" />
            ) : (
              <Spinner size="sm" />
            )}
          </StatCell>
          <StatCell label="Withdrawable" icon={Wallet}>
            {withdrawableDisplay !== null ? (
              <StatValue value={withdrawableDisplay} unit="US$" unitPosition="prefix" />
            ) : (
              <Spinner size="sm" />
            )}
          </StatCell>
        </StatRow>
      </YStack>

      {withdrawalsLocked && (
        <AiCreditsStatusNotice borderColor="$warning" data-testid="withdrawal-lock-notice">
          <Text color="$warning" fontSize="$2" lineHeight="$3">
            Principal withdrawals and unauthorizing credit management are locked for 14 days after
            your latest deposit. Available {withdrawalUnlockLabel}.
          </Text>
        </AiCreditsStatusNotice>
      )}

      <YStack gap="$1" width="100%">
        <XStack gap="$1" alignItems="center">
          <Text fontSize="$1" variant="label">
            Withdraw
          </Text>
          <InfoTooltip message={WITHDRAW_TOOLTIP} />
        </XStack>
        <XStack gap="$2" alignItems="center">
          <YStack flex={1}>
            <Input
              size="sm"
              value={withdrawAmount}
              onChangeText={setWithdrawAmount}
              placeholder={
                hasWithdrawableBalance && withdrawableDisplay
                  ? `Max ${withdrawableDisplay} US$`
                  : 'Amount in US$'
              }
            />
          </YStack>
          <HoverTooltip message={!signerPrvKey ? BUYER_KEY_REQUIRED_WITHDRAW_TOOLTIP : null}>
            <Button
              variant="outline"
              size="sm"
              minWidth="$14"
              flexShrink={0}
              disabled={!canWithdraw}
              {...compactButtonProps}
              onPress={() => {
                setIsWithdrawing(true)
                void Promise.resolve(actions.withdrawCredits(withdrawAmount)).finally(() => {
                  setIsWithdrawing(false)
                  setWithdrawAmount('')
                })
              }}
            >
              <ButtonText>{isWithdrawing ? 'Withdrawing…' : 'Withdraw'}</ButtonText>
            </Button>
          </HoverTooltip>
        </XStack>
        {bonusForfeitDisplay && (
          <AiCreditsStatusNotice borderColor="$warning" data-testid="withdraw-bonus-forfeit">
            <Text color="$warning" fontSize="$2">
              This withdrawal forfeits {bonusForfeitDisplay} of your unused bonus.
            </Text>
          </AiCreditsStatusNotice>
        )}
      </YStack>

      <YStack gap="$1">
        <Text fontSize="$1" variant="label">
          Close Channel
        </Text>
        <XStack gap="$2" alignItems="center">
          <YStack flex={1}>
            <Input
              size="sm"
              value={channelId}
              onChangeText={setChannelId}
              placeholder="0x… (64 hex chars)"
            />
          </YStack>
          <HoverTooltip message={!signerPrvKey ? BUYER_KEY_REQUIRED_CLOSE_TOOLTIP : null}>
            <Button
              variant="outline"
              size="sm"
              minWidth="$14"
              flexShrink={0}
              disabled={!canClose}
              {...compactButtonProps}
              onPress={() => {
                setIsClosing(true)
                void Promise.resolve(actions.closeChannel(channelId)).finally(() => {
                  setIsClosing(false)
                  setChannelId('')
                })
              }}
            >
              <ButtonText>{isClosing ? 'Closing…' : 'Close'}</ButtonText>
            </Button>
          </HoverTooltip>
        </XStack>
      </YStack>
    </Card>
  )
}
