import React from 'react'
import { Button, ButtonText } from './Button'
import { Card } from './Card'
import { Text } from './Text'
import { XStack } from '../components-test/Stacks'

export const NEWS_UNAVAILABLE_TITLE = 'News is unavailable'
export const NEWS_UNAVAILABLE_BODY =
  'We could not load the news. Check your connection and try again.'
export const NEWS_RETRY_LABEL = 'Retry'

export interface NewsStateUnavailableProps {
  onRetry?: () => void
  testID?: string
}

export function NewsStateUnavailable({
  onRetry,
  testID = 'NewsStateUnavailable',
}: NewsStateUnavailableProps) {
  return (
    <Card outlined alignItems="center" gap="$4" padding="$6" width="100%" testID={testID}>
      <XStack
        backgroundColor="$errorMuted"
        borderRadius="$full"
        width={56}
        height={56}
        alignItems="center"
        justifyContent="center"
      >
        <Text fontSize="$5" lineHeight="$5" fontWeight="600" color="$error" aria-hidden>
          !
        </Text>
      </XStack>
      <Text fontSize="$4" lineHeight="$4" fontWeight="600" tone="default" center role="alert">
        {NEWS_UNAVAILABLE_TITLE}
      </Text>
      <Text fontSize="$2" lineHeight="$2" tone="secondary" center>
        {NEWS_UNAVAILABLE_BODY}
      </Text>
      <Button
        variant="primary"
        size="md"
        fullWidth
        height="$10"
        borderRadius="$full"
        onPress={onRetry}
        testID={`${testID}-retry`}
      >
        <ButtonText>{NEWS_RETRY_LABEL}</ButtonText>
      </Button>
    </Card>
  )
}
