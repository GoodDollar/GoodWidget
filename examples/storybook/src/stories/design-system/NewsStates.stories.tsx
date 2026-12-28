/**
 * News feed empty and unavailable states (presentational).
 */
import React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { NewsStateEmpty, NewsStateUnavailable, YStack } from '@goodwidget/ui'
import { withDefaultPreset } from '../helpers/withDefaultPreset'

const meta: Meta = {
  title: 'Design System/Primitives/NewsStates',
  tags: ['autodocs', 'showcase'],
  parameters: { layout: 'padded' },
  decorators: [withDefaultPreset],
}
export default meta
type Story = StoryObj

export const Empty: Story = {
  render: () => (
    <YStack width={480} data-testid="NewsStateEmpty-default">
      <NewsStateEmpty />
    </YStack>
  ),
}

export const Unavailable: Story = {
  render: () => (
    <YStack width={480} data-testid="NewsStateUnavailable-default">
      <NewsStateUnavailable onRetry={() => undefined} />
    </YStack>
  ),
}

export const UnavailableMobile: Story = {
  render: () => (
    <YStack width={375} data-testid="NewsStateUnavailable-mobile">
      <NewsStateUnavailable onRetry={() => undefined} />
    </YStack>
  ),
}
