import React, { useState } from 'react'
import { Button, ButtonText, Text, TokenInput, XStack, YStack } from '@goodwidget/ui'
import { GOODDOLLAR_DECIMALS } from './contracts.ts'
import {
  formatTokenAmount,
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

interface AmountFormProps {
  availableRaw: bigint
  submitLabel: string
  disabled?: boolean
  onSubmit: (amountRaw: bigint) => void
  onCancel: () => void
}

export function AmountForm({
  availableRaw,
  submitLabel,
  disabled,
  onSubmit,
  onCancel,
}: AmountFormProps) {
  const [value, setValue] = useState('')
  const validationError = validateAmountInput(value, GOODDOLLAR_DECIMALS, availableRaw)
  const message =
    validationError && validationError !== 'empty' ? VALIDATION_MESSAGES[validationError] : null
  const available = formatTokenAmount(availableRaw, GOODDOLLAR_DECIMALS)

  const submit = () => {
    const amountRaw = parseTokenAmount(value, GOODDOLLAR_DECIMALS)
    if (validationError || amountRaw === null) return
    onSubmit(amountRaw)
  }

  return (
    <YStack gap="$3">
      <TokenInput
        value={value}
        onChangeText={(next) => setValue(next.slice(0, MAX_INPUT_LENGTH))}
        token="G$"
        balance={available}
        onMax={() => setValue(available)}
      />
      {message && (
        <Text color="$error" variant="label" role="alert">
          {message}
        </Text>
      )}
      <XStack gap="$3">
        <Button variant="secondary" flex={1} onPress={onCancel}>
          <ButtonText color="$primary">Cancel</ButtonText>
        </Button>
        <Button flex={1} disabled={disabled || validationError !== null} onPress={submit}>
          <ButtonText>{submitLabel}</ButtonText>
        </Button>
      </XStack>
    </YStack>
  )
}
