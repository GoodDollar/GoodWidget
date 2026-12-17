import {
  NewsCard,
  NewsCardSkeleton,
  NewsStateEmpty,
  NewsStateUnavailable,
  YStack,
} from '@goodwidget/ui'

import { formatPublishedDate } from './normalize.ts'
import { invokeHostCallbackSafely } from './safeUrl.ts'
import { isNewsfeedAdapter } from './source.ts'
import type { NewsItemClickPayload, NewsfeedSource } from './types.ts'
import { useNewsfeed } from './useNewsfeed.ts'

const SKELETON_COUNT = 3

export type NewsfeedProps = {
  source: NewsfeedSource
  onItemClick?: (payload: NewsItemClickPayload) => void
  testID?: string
}

export function Newsfeed({ source, onItemClick, testID = 'Newsfeed' }: NewsfeedProps) {
  const { status, items, retry } = useNewsfeed(source)
  const publicationLabel = isNewsfeedAdapter(source)
    ? undefined
    : source.publicationLabel?.trim() || undefined

  if (status === 'loading') {
    return (
      <YStack gap="$4" width="100%" testID={`${testID}-loading`} aria-busy={true}>
        {Array.from({ length: SKELETON_COUNT }, (_, index) => (
          <NewsCardSkeleton key={index} testID={`NewsCardSkeleton-${index}`} />
        ))}
      </YStack>
    )
  }

  if (status === 'error') return <NewsStateUnavailable onRetry={retry} />
  if (status === 'empty') return <NewsStateEmpty />

  return (
    <YStack gap="$4" width="100%" testID={`${testID}-list`}>
      {items.map((item, index) => (
        <NewsCard
          key={item.id}
          testID={`NewsCard-${index}`}
          title={item.title}
          summary={item.summary}
          imageUrl={item.imageUrl}
          publicationLabel={publicationLabel}
          dateLabel={formatPublishedDate(item.publishedAt)}
          href={item.link}
          onLinkPress={
            item.link
              ? () => {
                  const url = item.link as string
                  invokeHostCallbackSafely('onItemClick', onItemClick, { id: item.id, url })
                }
              : undefined
          }
        />
      ))}
    </YStack>
  )
}
