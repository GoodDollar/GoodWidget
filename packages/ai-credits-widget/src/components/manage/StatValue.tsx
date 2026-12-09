import React from 'react'
import { Text, XStack } from '@goodwidget/ui'

function StatValueText({
  children,
  color,
  fontSize = '$2',
}: {
  children: React.ReactNode
  color?: string
  /** `$5` matches Heading level 5, used by the two headline stats. */
  fontSize?: string
}) {
  return (
    <Text fontSize={fontSize} fontWeight="700" color={color}>
      {children}
    </Text>
  )
}

/**
 * A stat's number with its unit alongside, the unit set smaller and softer so
 * the digits stay the thing you read first.
 */
export function StatValue({
  value,
  unit,
  unitPosition,
  fontSize = '$2',
  unitFontSize = '$1',
  color,
}: {
  value: string
  unit: string
  unitPosition: 'prefix' | 'suffix'
  fontSize?: string
  unitFontSize?: string
  color?: string
}) {
  // Dust amounts format as `<0.01`. With a prefixed symbol the marker has to
  // travel with the unit so it reads `<US$0.01`, never `US$<0.01`. A suffixed
  // unit already keeps them adjacent (`<0.01 G$`).
  const hoistMarker = unitPosition === 'prefix' && value.startsWith('<')
  const unitLabel = hoistMarker ? `<${unit}` : unit
  const digits = hoistMarker ? value.slice(1) : value

  const unitText = (
    <Text fontSize={unitFontSize} fontWeight="700" tone="soft">
      {unitLabel}
    </Text>
  )

  return (
    <XStack alignItems="baseline" gap="$1">
      {unitPosition === 'prefix' ? unitText : null}
      <StatValueText fontSize={fontSize} color={color}>
        {digits}
      </StatValueText>
      {unitPosition === 'suffix' ? unitText : null}
    </XStack>
  )
}
