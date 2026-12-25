/**
 * SolidAdPanel — reusable Solid New Year ad (panel, card art and stats, CTA and fine print).
 *
 * Component only: it is not mounted in any widget. Display rules, analytics and mounting
 * belong to GoodWallet. Story fixtures are deterministic; the callback story counts calls.
 */
import React, { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Theme } from '@tamagui/core'
import { SolidAdPanel, Text, YStack } from '@goodwidget/ui'
import { withDefaultPreset } from '../helpers/withDefaultPreset'

const meta: Meta<typeof SolidAdPanel> = {
  title: 'Design System/Primitives/SolidAdPanel',
  component: SolidAdPanel,
  tags: ['autodocs', 'showcase'],
  parameters: { layout: 'padded', stretchWrapper: true },
  decorators: [withDefaultPreset],
}
export default meta
type Story = StoryObj<typeof SolidAdPanel>

/** Dark theme, 480 wide (the default widget frame). */
export const Dark: Story = {
  render: () => <SolidAdPanel onClose={() => undefined} onCtaClick={() => undefined} />,
}

/** Light theme. The panel keeps its brand colours; the CTA and fine print follow the theme. */
export const Light: Story = {
  render: () => (
    <Theme name="light">
      <YStack
        backgroundColor="$background"
        padding="$4"
        alignSelf="stretch"
        data-testid="SolidAdPanel-light-surface"
      >
        <SolidAdPanel onClose={() => undefined} onCtaClick={() => undefined} />
      </YStack>
    </Theme>
  ),
}

/** QA fixture: counts onCtaClick and onClose calls so the host contract is observable. */
export const CallbackCounter: Story = {
  render: () => {
    const [ctaClicks, setCtaClicks] = useState(0)
    const [closeClicks, setCloseClicks] = useState(0)
    return (
      <YStack gap="$3" alignSelf="stretch">
        <SolidAdPanel
          onCtaClick={() => setCtaClicks((n) => n + 1)}
          onClose={() => setCloseClicks((n) => n + 1)}
        />
        <Text data-testid="SolidAdPanel-cta-count">{`onCtaClick calls: ${ctaClicks}`}</Text>
        <Text data-testid="SolidAdPanel-close-count">{`onClose calls: ${closeClicks}`}</Text>
      </YStack>
    )
  },
}
