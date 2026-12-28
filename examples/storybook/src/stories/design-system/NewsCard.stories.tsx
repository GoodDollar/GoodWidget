/**
 * NewsCard — presentational news item card (image, headline, summary, badge, date, article link).
 */
import React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { NewsCard, NewsCardSkeleton, YStack } from '@goodwidget/ui'
import { NEWS_IMAGE_URL } from '../../fixtures/newsImage'
import { withDefaultPreset } from '../helpers/withDefaultPreset'

const LONG_TITLE =
  'A very long headline that keeps going well past the width of the card so that the clamp has to cut it off with an ellipsis after the third line of text is reached on a narrow screen'
const LONG_SUMMARY = 'A long plain-text summary that also runs past the clamp. '.repeat(8).trim()

const meta: Meta<typeof NewsCard> = {
  title: 'Design System/Primitives/NewsCard',
  component: NewsCard,
  tags: ['autodocs', 'showcase'],
  parameters: { layout: 'padded' },
  decorators: [withDefaultPreset],
  argTypes: {
    title: { control: 'text' },
    summary: { control: 'text' },
    imageUrl: { control: 'text' },
    publicationLabel: { control: 'text' },
    dateLabel: { control: 'text' },
    href: { control: 'text' },
  },
}
export default meta
type Story = StoryObj<typeof NewsCard>

const baseArgs = {
  title: 'Example headline for a news item',
  summary:
    'A short plain-text summary of the article. It is clamped to three lines in the card, with an ellipsis when the text is longer than that.',
  imageUrl: NEWS_IMAGE_URL,
  publicationLabel: 'Publication',
  dateLabel: 'December 10, 2026',
  href: 'https://example.com/articles/1',
}

const Frame = ({
  width,
  testId,
  children,
}: {
  width: number
  testId: string
  children: React.ReactNode
}) => (
  <YStack width={width} data-testid={testId}>
    {children}
  </YStack>
)

export const Default: Story = {
  args: baseArgs,
  render: (args) => (
    <Frame width={480} testId="NewsCard-default">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const Mobile: Story = {
  args: baseArgs,
  render: (args) => (
    <Frame width={375} testId="NewsCard-mobile">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const LongText: Story = {
  args: { ...baseArgs, title: LONG_TITLE, summary: LONG_SUMMARY },
  render: (args) => (
    <Frame width={375} testId="NewsCard-long-text">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const MissingImage: Story = {
  args: { ...baseArgs, imageUrl: undefined },
  render: (args) => (
    <Frame width={480} testId="NewsCard-missing-image">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const BrokenImage: Story = {
  args: { ...baseArgs, imageUrl: 'data:image/png;base64,broken' },
  render: (args) => (
    <Frame width={480} testId="NewsCard-broken-image">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const NoPublicationLabel: Story = {
  args: { ...baseArgs, publicationLabel: undefined },
  render: (args) => (
    <Frame width={480} testId="NewsCard-no-badge">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const NoLink: Story = {
  args: { ...baseArgs, href: undefined },
  render: (args) => (
    <Frame width={480} testId="NewsCard-no-link">
      <NewsCard {...args} />
    </Frame>
  ),
}

export const Loading: Story = {
  render: () => (
    <Frame width={480} testId="NewsCardSkeleton-default">
      <NewsCardSkeleton />
    </Frame>
  ),
}
