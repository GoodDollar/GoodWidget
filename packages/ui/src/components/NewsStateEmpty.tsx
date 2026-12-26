import React from 'react'
import { Card } from './Card'
import { Icon } from './Icon'
import { Text } from './Text'
import { XStack } from '../components-test/Stacks'

export const NEWS_EMPTY_TITLE = 'No news yet'
export const NEWS_EMPTY_BODY = 'There is nothing to show right now. New posts will appear here.'

export function NewsStateEmpty({ testID = 'NewsStateEmpty' }: { testID?: string }) {
  return (
    <Card outlined alignItems="center" gap="$4" padding="$6" width="100%" testID={testID}>
      <XStack
        backgroundColor="$infoMuted"
        borderRadius="$full"
        width={56}
        height={56}
        alignItems="center"
        justifyContent="center"
      >
        <Icon name="news" size="md" color="muted" />
      </XStack>
      <Text fontSize="$4" lineHeight="$4" fontWeight="600" tone="default" center>
        {NEWS_EMPTY_TITLE}
      </Text>
      <Text fontSize="$2" lineHeight="$2" tone="secondary" center>
        {NEWS_EMPTY_BODY}
      </Text>
    </Card>
  )
}
