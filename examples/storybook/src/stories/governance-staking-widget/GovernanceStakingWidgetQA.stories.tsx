import type { Meta, StoryObj } from '@storybook/react'
import {
  GovernanceStakingWidget,
  type GovernanceStakingPosition,
  type GovernanceStakingTransaction,
  type GovernanceStakingWidgetState,
} from '@goodwidget/governance-staking-widget'

const ADDRESS = '0x329377cbeeF39f01b0Ea04B80465c9eB47D3ED1'
const TRANSACTION_HASH = `0x${'ab'.repeat(32)}`

const CURRENT_POSITION: GovernanceStakingPosition = {
  release: 'v2',
  contractAddress: '0xB7C3e738224625289C573c54d402E9Be46205546',
  stakedRaw: 250000n,
  staked: '2500',
  pendingRewardsRaw: 408_940_000_000_000_000_000n,
  pendingRewards: '408.94',
  claimedRewardsRaw: 11_552_150_000_000_000_000_000n,
  claimedRewards: '11552.15',
  isDeprecated: false,
}

const RETIRED_POSITION: GovernanceStakingPosition = {
  release: 'v1',
  contractAddress: '0xFAF457Fb4A978Be059506F6CD41f9B30fCa753b0',
  stakedRaw: 120050n,
  staked: '1200.5',
  pendingRewardsRaw: 36_200_000_000_000_000_000n,
  pendingRewards: '36.2',
  claimedRewardsRaw: 0n,
  claimedRewards: '0',
  isDeprecated: true,
}

const READY_STATE: GovernanceStakingWidgetState = {
  status: 'ready',
  address: ADDRESS,
  chainId: 122,
  isWrongNetwork: false,
  networkError: null,
  positions: [CURRENT_POSITION],
  walletBalanceRaw: 50000n,
  walletBalance: '500',
  stakeAllowanceRaw: 0n,
  depositsEnabled: false,
  transaction: null,
  error: null,
}

const WITHDRAWAL: GovernanceStakingTransaction = {
  kind: 'withdraw',
  release: 'v2',
  phase: 'awaiting-signature',
  amount: '625',
  hash: null,
  error: null,
}

const noop = async () => {}

interface FixtureArgs {
  defaultTheme: 'light' | 'dark'
  state: Partial<GovernanceStakingWidgetState>
}

function Fixture({ defaultTheme, state }: FixtureArgs) {
  return (
    <div style={{ width: 'min(420px, calc(100vw - 32px))' }}>
      <GovernanceStakingWidget
        defaultTheme={defaultTheme}
        adapterFactory={() => ({
          state: { ...READY_STATE, ...state },
          actions: {
            connect: noop,
            switchToFuse: noop,
            refresh: noop,
            withdraw: noop,
            claimRewards: noop,
            deposit: noop,
            dismissTransaction: () => {},
          },
        })}
      />
    </div>
  )
}

const meta: Meta<FixtureArgs> = {
  title: 'QA/GovernanceStakingWidget/Runtime Fixtures',
  component: Fixture,
  tags: ['autodocs', 'qa'],
  parameters: { layout: 'centered' },
  argTypes: {
    defaultTheme: { control: 'radio', options: ['dark', 'light'] },
    state: { control: false },
  },
  args: { defaultTheme: 'dark', state: {} },
}

export default meta
type Story = StoryObj<FixtureArgs>

export const Disconnected: Story = {
  args: { state: { status: 'disconnected', address: null, chainId: null, positions: [] } },
}

export const Loading: Story = { args: { state: { status: 'loading', positions: [] } } }

export const Empty: Story = { args: { state: { status: 'empty', positions: [] } } }

export const Ready: Story = {}

export const ReadyLight: Story = { args: { defaultTheme: 'light' } }

export const CurrentAndRetired: Story = {
  args: { state: { positions: [CURRENT_POSITION, RETIRED_POSITION] } },
}

export const WrongNetwork: Story = { args: { state: { chainId: 42220, isWrongNetwork: true } } }

export const WrongNetworkSwitchFailed: Story = {
  args: {
    state: {
      chainId: 42220,
      isWrongNetwork: true,
      networkError:
        'Your wallet could not switch to Fuse. Add the Fuse network in your wallet and try again.',
    },
  },
}

export const AwaitingSignature: Story = { args: { state: { transaction: WITHDRAWAL } } }

export const Confirming: Story = {
  args: { state: { transaction: { ...WITHDRAWAL, phase: 'confirming', hash: TRANSACTION_HASH } } },
}

export const ConfirmingDelayed: Story = {
  args: {
    state: {
      transaction: {
        ...WITHDRAWAL,
        phase: 'confirming',
        hash: TRANSACTION_HASH,
        isDelayed: true,
      },
    },
  },
}

export const WithdrawSuccess: Story = {
  args: { state: { transaction: { ...WITHDRAWAL, phase: 'success', hash: TRANSACTION_HASH } } },
}

export const ClaimSuccess: Story = {
  args: {
    state: {
      transaction: {
        kind: 'claim',
        release: 'v2',
        phase: 'success',
        amount: null,
        hash: TRANSACTION_HASH,
        error: null,
      },
    },
  },
}

export const TransactionRejected: Story = {
  args: {
    state: {
      transaction: {
        ...WITHDRAWAL,
        phase: 'error',
        error: 'You rejected the request in your wallet.',
      },
    },
  },
}

export const LoadError: Story = {
  args: {
    state: {
      status: 'error',
      positions: [],
      error: 'Your staking positions could not be loaded from Fuse.',
    },
  },
}

export const DepositsEnabled: Story = { args: { state: { depositsEnabled: true } } }
