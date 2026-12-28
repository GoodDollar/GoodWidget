import React from 'react'
import { YStack } from 'tamagui'
import { Spinner } from '../components-test/Spinner'
import { Button, ButtonText } from './Button'
import { Card } from './Card'
import { Text } from './Text'

export interface ConnectPromptProps {
  onConnect?: () => void
  connecting?: boolean
  title?: string
  description?: string
  connectLabel?: string
  'data-testid'?: string
}

/** Wallet gate shown instead of widget content until a wallet is connected. */
export function ConnectPrompt({
  onConnect, connecting = false, title = 'Connect your wallet to continue.',
  description = 'Connect once and the wallet is shared with every widget. Widgets load after you connect.',
  connectLabel = 'Connect to continue', 'data-testid': testId,
}: ConnectPromptProps) {
  return (
    <YStack gap="$4" width="100%" data-testid={testId}>
      <Card outlined>
        <Text bold>{title}</Text>
        <Text secondary $theme-dark={{ color: '$colorSoft' }}>{description}</Text>
      </Card>
      <Button size="lg" fullWidth disabled={connecting || !onConnect} onPress={onConnect} aria-busy={connecting}>
        {connecting && <Spinner size="sm" />}
        <ButtonText>{connectLabel}</ButtonText>
      </Button>
    </YStack>
  )
}
