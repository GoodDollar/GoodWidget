import React from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import {
  FIXTURE_ACCOUNT,
  GovernanceStakingFixture,
  fixtureHistoryLogs,
} from '../helpers/governanceStakingWidgetStories'

const meta: Meta<typeof GovernanceStakingWidget> = {
  title: 'QA/GovernanceStakingWidget/Runtime Fixtures',
  component: GovernanceStakingWidget,
  tags: ['qa'],
  parameters: {
    layout: 'padded',
    goodWidgetProvider: { disableProvider: true, useShell: false },
  },
}

export default meta
type Story = StoryObj<typeof meta>

export const Disconnected: Story = {
  render: () => <GovernanceStakingFixture connected={false} />,
}

export const WrongNetwork: Story = {
  render: () => <GovernanceStakingFixture chainId={1} />,
}

export const Loading: Story = {
  render: () => <GovernanceStakingFixture service={{ positionMode: 'loading' }} />,
}

export const ReadError: Story = {
  render: () => <GovernanceStakingFixture service={{ positionMode: 'error' }} />,
}

export const NoStake: Story = {
  render: () => <GovernanceStakingFixture service={{ position: { staked: 0n, claimable: 0n } }} />,
}

export const StakePresent: Story = {
  render: () => <GovernanceStakingFixture />,
}

export const StakePresentLight: Story = {
  render: () => <GovernanceStakingFixture defaultTheme="light" />,
}

export const NoClaimable: Story = {
  render: () => <GovernanceStakingFixture service={{ position: { claimable: 0n } }} />,
}

export const Embedded: Story = {
  render: () => <GovernanceStakingFixture embedded />,
}

export const EmbeddedNoWallet: Story = {
  render: () => <GovernanceStakingFixture embedded connected={false} />,
}

export const DepositsEnabled: Story = {
  render: () => <GovernanceStakingFixture depositsEnabled />,
}

export const DepositsEnabledNoStake: Story = {
  render: () => (
    <GovernanceStakingFixture
      depositsEnabled
      service={{ position: { staked: 0n, claimable: 0n } }}
    />
  ),
}

/** Wallet prompts and receipts stay pending until released through `window.__govMock`. */
export const ManualTransactions: Story = {
  render: () => <GovernanceStakingFixture service={{ txMode: 'manual' }} />,
}

export const ManualTransactionsLight: Story = {
  render: () => <GovernanceStakingFixture defaultTheme="light" service={{ txMode: 'manual' }} />,
}

export const ManualTransactionsDepositsEnabled: Story = {
  render: () => <GovernanceStakingFixture depositsEnabled service={{ txMode: 'manual' }} />,
}

/** The wallet already approved enough G$, so staking sends only the stake transaction. */
export const ManualTransactionsDepositsEnabledApproved: Story = {
  render: () => (
    <GovernanceStakingFixture
      depositsEnabled
      service={{ txMode: 'manual', position: { allowance: 1_000_000n } }}
    />
  ),
}

export const HistoryLoadError: Story = {
  render: () => <GovernanceStakingFixture service={{ historyMode: 'error' }} />,
}

export const HistoryEmpty: Story = {
  render: () => <GovernanceStakingFixture service={{ historyLogs: [] }} />,
}

export const HistoryLong: Story = {
  render: () => (
    <GovernanceStakingFixture service={{ historyLogs: fixtureHistoryLogs(FIXTURE_ACCOUNT, 25) }} />
  ),
}
