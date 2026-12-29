import React, { useState } from 'react'
import { Button, ButtonText, Input, Text, XStack, YStack } from '@goodwidget/ui'
import { SecondaryButton } from './SecondaryButton.tsx'
import { GOODDOLLAR_DECIMALS } from './contracts.ts'
import {
  formatTokenAmount,
  groupThousands,
  parseTokenAmount,
  validateAmountInput,
  type AmountValidationError,
} from './format.ts'

const MAX_INPUT_LENGTH = 32

const VALIDATION_MESSAGES: Record<Exclude<AmountValidationError, 'empty'>, string> = {
  invalid: 'Enter a G$ amount with up to 2 decimal places.',
  zero: 'Enter an amount greater than 0.',
  'exceeds-available': 'This is more than the available amount.',
}

export interface ReviewRow {
  label: string
  value: string
}

interface AmountFormProps {
  availableRaw: bigint
  availableLabel: string
  submitLabel: string
  disabled?: boolean
  review: (amountRaw: bigint) => ReviewRow[]
  onSubmit: (amountRaw: bigint) => void
  onCancel: () => void
}

export function AmountForm({
  availableRaw,
  availableLabel,
  submitLabel,
  disabled,
  review,
  onSubmit,
  onCancel,
}: AmountFormProps) {
  const [value, setValue] = useState('')
  const [reviewAmountRaw, setReviewAmountRaw] = useState<bigint | null>(null)
  const validationError = validateAmountInput(value, GOODDOLLAR_DECIMALS, availableRaw)
  const message =
    validationError && validationError !== 'empty' ? VALIDATION_MESSAGES[validationError] : null
  const available = formatTokenAmount(availableRaw, GOODDOLLAR_DECIMALS)

  const startReview = () => {
    const amountRaw = parseTokenAmount(value, GOODDOLLAR_DECIMALS)
    if (validationError || amountRaw === null) return
    setReviewAmountRaw(amountRaw)
  }

  if (reviewAmountRaw !== null) {
    return (
      <YStack gap="$3" data-testid="gsw-review">
        <YStack gap="$2">
          {review(reviewAmountRaw).map((row) => (
            <XStack key={row.label} justifyContent="space-between" alignItems="center" gap="$3">
              <Text secondary flexShrink={0}>
                {row.label}
              </Text>
              <Text textAlign="right" flexShrink={1}>
                {row.value}
              </Text>
            </XStack>
          ))}
        </YStack>
        <XStack gap="$3">
          <SecondaryButton label="Back" flex={1} onPress={() => setReviewAmountRaw(null)} />
          <Button flex={1} disabled={disabled} onPress={() => onSubmit(reviewAmountRaw)}>
            <ButtonText>{submitLabel}</ButtonText>
          </Button>
        </XStack>
      </YStack>
    )
  }

  return (
    <YStack gap="$3">
      <Input
        label="Amount in G$"
        aria-label="Amount in G$"
        value={value}
        placeholder="0.00"
        inputMode="decimal"
        autoComplete="off"
        maxLength={MAX_INPUT_LENGTH}
        errorMessage={message ?? undefined}
        onChangeText={(next) => setValue(next.slice(0, MAX_INPUT_LENGTH))}
      />
      <XStack justifyContent="space-between" alignItems="center" gap="$3">
        <Text secondary>
          {availableLabel}: {groupThousands(available)} G$
        </Text>
        <Button variant="text" onPress={() => setValue(available)}>
          <ButtonText color="$primary">Use max</ButtonText>
        </Button>
      </XStack>
      <XStack gap="$3">
        <SecondaryButton label="Cancel" flex={1} onPress={onCancel} />
        <Button flex={1} disabled={disabled || validationError !== null} onPress={startReview}>
          <ButtonText>Review</ButtonText>
        </Button>
      </XStack>
    </YStack>
  )
}
