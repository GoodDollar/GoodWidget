import React from 'react'
import { Text as TamaguiText, XStack, YStack } from 'tamagui'

const SOLID_GREEN = '#95F27F'

// The "Card cost*" asterisk footnote text is still a placeholder; only the figures are confirmed (Core plan).
const STATS = [
  { value: '3%', label: 'Cashback' },
  { value: '$0', label: 'Card cost*' },
] as const

export interface SolidCardStatsProps {
  testId?: string
}

/** Two-stat row on a dark green tint with a green hairline. Keeps literal brand colours in both themes. */
export function SolidCardStats({ testId = 'SolidCardStats' }: SolidCardStatsProps) {
  return (
    <XStack
      data-testid={testId}
      width="100%"
      maxWidth={416}
      alignItems="center"
      gap="$4"
      padding="$4"
      borderRadius="$4"
      borderWidth={1}
      borderColor="rgba(149, 242, 127, 0.3)"
      backgroundColor="rgba(149, 242, 127, 0.08)"
    >
      {STATS.map((stat) => (
        <YStack key={stat.label} flex={1} alignItems="center">
          <TamaguiText
            fontFamily="$body"
            fontSize={40}
            lineHeight={48}
            fontWeight="600"
            color={SOLID_GREEN}
          >
            {stat.value}
          </TamaguiText>
          <TamaguiText
            fontFamily="$body"
            fontSize="$3"
            fontWeight="500"
            color="rgba(255, 255, 255, 0.8)"
          >
            {stat.label}
          </TamaguiText>
        </YStack>
      ))}
    </XStack>
  )
}
