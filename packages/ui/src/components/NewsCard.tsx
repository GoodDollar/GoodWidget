import React, { useEffect, useState } from 'react'
import { Image } from 'tamagui'
import { Anchor } from './Anchor'
import { Card } from './Card'
import { Icon } from './Icon'
import { SkeletonBlock } from './Skeleton'
import { Text } from './Text'
import { Badge } from '../components-test/Badge'
import { XStack, YStack } from '../components-test/Stacks'

export const NEWS_CARD_LINK_LABEL = 'Read full article'
const IMAGE_ASPECT_RATIO = 16 / 9
const CLAMP_LINES = 3

export interface NewsCardProps {
  title: string
  summary?: string
  imageUrl?: string
  /** Publication label shown in the badge. No badge is rendered when empty. */
  publicationLabel?: string
  /** Already-formatted date text. Omitted when empty. */
  dateLabel?: string
  /** Absolute http(s) article URL. Without it the card renders without the link row. */
  href?: string
  linkLabel?: string
  /** Fires on every press of the article link, before it opens. */
  onLinkPress?: () => void
  testID?: string
}

function NewsCardImage({ imageUrl, testID }: { imageUrl?: string; testID?: string }) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [imageUrl])

  const showImage = Boolean(imageUrl) && !failed

  return (
    <YStack
      alignSelf="stretch"
      aspectRatio={IMAGE_ASPECT_RATIO}
      alignItems="center"
      justifyContent="center"
      overflow="hidden"
      backgroundColor={showImage ? '$infoMuted' : '$backgroundRaised'}
      testID={testID ? `${testID}-image` : undefined}
    >
      {showImage ? (
        <Image
          source={{ uri: imageUrl as string, width: 480, height: 270 }}
          alt=""
          width="100%"
          height="100%"
          objectFit="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Icon
          name="image"
          size="lg"
          color="muted"
          testID={testID ? `${testID}-image-fallback` : undefined}
        />
      )}
    </YStack>
  )
}

/**
 * Presentational news card: image (or fallback), clamped headline and summary,
 * optional publication badge, date and an external "Read full article" link.
 * Holds no data logic; the host feeds it already-normalized values.
 */
export function NewsCard({
  title,
  summary,
  imageUrl,
  publicationLabel,
  dateLabel,
  href,
  linkLabel = NEWS_CARD_LINK_LABEL,
  onLinkPress,
  testID = 'NewsCard',
}: NewsCardProps) {
  const hasMeta = Boolean(publicationLabel) || Boolean(dateLabel)
  return (
    <Card
      outlined
      padding="$0"
      gap="$0"
      overflow="hidden"
      alignItems="flex-start"
      width="100%"
      testID={testID}
    >
      <NewsCardImage imageUrl={imageUrl} testID={testID} />
      <YStack alignSelf="stretch" alignItems="flex-start" gap="$3" padding="$4">
        <Text
          fontSize="$4"
          lineHeight="$4"
          fontWeight="600"
          tone="default"
          numberOfLines={CLAMP_LINES}
          testID={`${testID}-title`}
        >
          {title}
        </Text>
        {summary ? (
          <Text
            fontSize="$2"
            lineHeight="$2"
            tone="secondary"
            numberOfLines={CLAMP_LINES}
            testID={`${testID}-summary`}
          >
            {summary}
          </Text>
        ) : null}
        {hasMeta ? (
          <XStack alignSelf="stretch" alignItems="center" gap="$2" flexWrap="wrap">
            {publicationLabel ? (
              <Badge type="info" testID={`${testID}-badge`}>
                <Text fontSize="$1" lineHeight="$1" fontWeight="500" tone="default">
                  {publicationLabel}
                </Text>
              </Badge>
            ) : null}
            {dateLabel ? (
              <Text fontSize="$1" lineHeight="$1" tone="secondary" testID={`${testID}-date`}>
                {dateLabel}
              </Text>
            ) : null}
          </XStack>
        ) : null}
        {href ? (
          <Anchor
            href={href}
            target="_blank"
            onPress={onLinkPress}
            style={{ textDecoration: 'none' }}
          >
            <XStack alignItems="center" gap="$2" testID={`${testID}-link`}>
              <Text fontSize="$2" lineHeight="$2" fontWeight="500" tone="default">
                {linkLabel}
              </Text>
              <Icon name="external-link" size="xs" color="text" />
            </XStack>
          </Anchor>
        ) : null}
      </YStack>
    </Card>
  )
}

export function NewsCardSkeleton({ testID = 'NewsCardSkeleton' }: { testID?: string }) {
  return (
    <Card
      outlined
      padding="$0"
      gap="$0"
      overflow="hidden"
      alignItems="flex-start"
      width="100%"
      testID={testID}
    >
      <YStack
        alignSelf="stretch"
        aspectRatio={IMAGE_ASPECT_RATIO}
        backgroundColor="$backgroundRaised"
      />
      <YStack alignSelf="stretch" alignItems="flex-start" gap="$3" padding="$4">
        <YStack alignSelf="stretch" gap="$2">
          <SkeletonBlock height={18} />
          <SkeletonBlock height={18} width={220} />
        </YStack>
        <YStack alignSelf="stretch" gap="$2">
          <SkeletonBlock height={14} />
          <SkeletonBlock height={14} />
          <SkeletonBlock height={14} width={160} />
        </YStack>
        <XStack alignSelf="stretch" alignItems="center" gap="$2">
          <SkeletonBlock height={23} width={88} borderRadius="$6" />
          <SkeletonBlock height={14} width={112} />
        </XStack>
        <SkeletonBlock height={16} width={140} />
      </YStack>
    </Card>
  )
}
