import React, { useState } from 'react'
import {
  Button,
  ButtonText,
  Drawer,
  Heading,
  Icon,
  Input,
  Text,
  XStack,
  YStack,
} from '@goodwidget/ui'
import type {
  ReserveSwapWidgetAdapterActions,
  ReserveSwapWidgetAdapterState,
} from './widgetRuntimeContract'
import { SLIPPAGE_PRESETS, sanitizeSlippageInput, validateCustomSlippage } from './slippage'

// Slippage selection as a bottom-sheet Drawer: presets plus a validated custom percent.
// A valid custom value is applied on "Done": the adapter then re-quotes, which refreshes
// the minimum received. Applying while typing would re-quote mid-edit and close the sheet.
export function SlippageDrawer({
  state,
  actions,
}: {
  state: ReserveSwapWidgetAdapterState
  actions: ReserveSwapWidgetAdapterActions
}) {
  const [customInput, setCustomInput] = useState('')
  const customValidation = validateCustomSlippage(customInput)
  const presetIsSelected = SLIPPAGE_PRESETS.includes(state.slippagePercent)
  const customIsPending = customInput !== ''

  // Commits a valid custom value, otherwise just closes the sheet (setSlippagePercent
  // already closes it when the value changes).
  const close = () => {
    setCustomInput('')
    actions.closeSlippage()
  }

  const handleDonePress = () => {
    setCustomInput('')
    if (customValidation.value !== null && customValidation.value !== state.slippagePercent) {
      actions.setSlippagePercent(customValidation.value)
      return
    }
    actions.closeSlippage()
  }

  const handlePresetPress = (preset: number) => {
    setCustomInput('')
    actions.setSlippagePercent(preset)
  }

  return (
    <Drawer
      open={state.status === 'slippage_selection'}
      onClose={close}
      height="half"
      hideCloseButton
    >
      <YStack testID="GoodReserveWidget-slippage-sheet" gap="$4" width="100%">
        <XStack justifyContent="space-between" alignItems="center">
          <Heading level={4} color="$textColor">
            Slippage Tolerance
          </Heading>
          <XStack cursor="pointer" testID="GoodReserveWidget-slippage-close" onPress={close}>
            <Icon name="x" size="sm" color="muted" />
          </XStack>
        </XStack>
        <XStack gap="$2" flexWrap="wrap">
          {SLIPPAGE_PRESETS.map((preset) => (
            <Button
              key={preset}
              flex={1}
              variant={
                state.slippagePercent === preset && !customIsPending ? 'primary' : 'secondary'
              }
              onPress={() => handlePresetPress(preset)}
            >
              <ButtonText>{preset}%</ButtonText>
            </Button>
          ))}
        </XStack>

        <YStack gap="$1">
          <XStack gap="$2" alignItems="center">
            <Text fontSize={12} fontWeight="600" color="$secondaryColor" flexShrink={0}>
              Custom
            </Text>
            <Input
              testID="GoodReserveWidget-slippage-custom"
              flex={1}
              aria-label="Custom slippage tolerance in percent"
              aria-invalid={customValidation.error !== null}
              inputMode="decimal"
              placeholder={presetIsSelected ? 'e.g. 0.75' : String(state.slippagePercent)}
              value={customInput}
              // Web: the @goodwidget/ui Input is a Tamagui `tag:'input'` Stack, so wire
              // the native onChange (see the amount field in ReserveSwapView).
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                setCustomInput(sanitizeSlippageInput(event.target.value))
              }
              style={{ textAlign: 'right' }}
            />
            <Text fontSize={16} fontWeight="600" color="$textColor">
              %
            </Text>
          </XStack>
          {customValidation.error && (
            <Text
              testID="GoodReserveWidget-slippage-error"
              role="alert"
              fontSize={12}
              color="$error"
            >
              {customValidation.error}
            </Text>
          )}
          {customValidation.warning && (
            <Text
              testID="GoodReserveWidget-slippage-warning"
              role="status"
              fontSize={12}
              color="$warning"
            >
              {customValidation.warning}
            </Text>
          )}
          {!customValidation.error && !customValidation.warning && (
            <Text fontSize={12} color="$secondaryColor">
              Custom value: up to 2 decimals. Risky values show a warning.
            </Text>
          )}
        </YStack>

        <Button
          testID="GoodReserveWidget-slippage-done"
          fullWidth
          height={54}
          borderRadius="$full"
          disabled={customValidation.error !== null}
          onPress={handleDonePress}
        >
          <ButtonText>Done</ButtonText>
        </Button>
      </YStack>
    </Drawer>
  )
}
