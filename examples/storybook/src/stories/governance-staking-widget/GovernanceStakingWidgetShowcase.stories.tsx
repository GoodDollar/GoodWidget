import React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import { GovernanceStakingFixture } from '../helpers/governanceStakingWidgetStories'

const meta: Meta<typeof GovernanceStakingWidget> = {
  title: 'Widgets/GovernanceStakingWidget/Showcase',
  component: GovernanceStakingWidget,
  tags: ['integrator', 'showcase'],
  parameters: {
    layout: 'padded',
    goodWidgetProvider: { disableProvider: true, useShell: false },
  },
}

export default meta
type Story = StoryObj<typeof meta>

export const Dark: Story = {
  render: () => <GovernanceStakingFixture />,
}

export const Light: Story = {
  render: () => <GovernanceStakingFixture defaultTheme="light" />,
}

export const Embedded: Story = {
  render: () => <GovernanceStakingFixture embedded />,
}

export const WithStakeEnabled: Story = {
  render: () => <GovernanceStakingFixture depositsEnabled />,
}
