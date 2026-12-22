import React from 'react'
import { Button, Input, Text, XStack, YStack } from '@goodwidget/ui'
import { amountErrorMessage, formatG, parseGAmount, toInputString } from '../format.ts'
import { ActionButton, SecondaryLabel } from './shared'

export type AmountStepKind = 'withdraw' | 'stake'

const COPY = {
  withdraw: {
    title: 'Withdraw G$',
    subtitle: (max: bigint) => `From Current stake · ${formatG(max)} G$ staked`,
    label: 'Amount to withdraw (G$)',
    review: 'Review withdrawal',
    partial: (rest: bigint) => `Partial withdrawal: ${formatG(rest)} G$ stays staked`,
    full: 'Full withdrawal: your whole G$ stake is withdrawn',
    empty: 'Enter the amount to withdraw',
  },
  stake: {
    title: 'Stake G$',
    subtitle: (max: bigint) => `From your wallet · ${formatG(max)} G$ available`,
    label: 'Amount to stake (G$)',
    review: 'Review stake',
    partial: (rest: bigint) => `${formatG(rest)} G$ stays in your wallet`,
    full: 'All of your available G$ will be staked',
    empty: 'Enter the amount to stake',
  },
} as const

export function GovAmountStep({
  kind,
  max,
  value,
  onChange,
  onBack,
  onReview,
}: {
  kind: AmountStepKind
  max: bigint
  value: string
  onChange: (value: string) => void
  onBack: () => void
  onReview: (amount: bigint) => void
}) {
  const copy = COPY[kind]
  const parsed = parseGAmount(value, max)
  const touched = value.trim() !== ''
  const showError = touched && !parsed.ok
  const helper = parsed.ok
    ? parsed.amount === max
      ? copy.full
      : copy.partial(max - parsed.amount)
    : showError
      ? amountErrorMessage(parsed.code)
      : copy.empty

  return (
    <YStack
      alignSelf="stretch"
      gap="$3"
      padding="$4"
      backgroundColor="$background"
      borderColor="$borderColor"
      borderWidth={1}
      borderRadius="$3"
      data-testid="gov-amount-step"
    >
      <YStack gap="$1">
        <Text fontSize="$4" fontWeight="600">
          {copy.title}
        </Text>
        <Text fontSize="$1" tone="secondary">
          {copy.subtitle(max)}
        </Text>
      </YStack>
      <YStack gap="$1">
        <Input
          label={copy.label}
          value={value}
          onChangeText={onChange}
          inputMode="decimal"
          placeholder="0.00"
          error={showError}
          autoComplete="off"
          aria-label={copy.label}
          data-testid="gov-amount-input"
        />
        <Text
          fontSize="$1"
          color={showError ? '$error' : '$placeholderColor'}
          data-testid="gov-amount-helper"
          role={showError ? 'alert' : undefined}
        >
          {helper}
        </Text>
      </YStack>
      <XStack alignSelf="stretch" alignItems="center" justifyContent="space-between" gap="$2">
        <Text fontSize="$2" tone="secondary" data-testid="gov-amount-max-label">
          {`Up to ${formatG(max)} G$`}
        </Text>
        <Button
          variant="outline"
          size="sm"
          onPress={() => onChange(toInputString(max))}
          data-testid="gov-amount-max"
        >
          <SecondaryLabel>Max</SecondaryLabel>
        </Button>
      </XStack>
      <XStack alignSelf="stretch" gap="$2">
        <ActionButton
          label="Back"
          variant="secondary"
          onPress={onBack}
          testId="gov-amount-back"
          flex={1}
        />
        <ActionButton
          label={copy.review}
          onPress={() => {
            if (parsed.ok) onReview(parsed.amount)
          }}
          disabled={!parsed.ok}
          testId="gov-amount-review"
          flex={1}
        />
      </XStack>
    </YStack>
  )
}
