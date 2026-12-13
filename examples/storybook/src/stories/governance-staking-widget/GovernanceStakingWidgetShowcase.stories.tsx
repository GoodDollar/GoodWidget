import { useMemo } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import {
  getInjectedEip1193Provider,
  isInjectedProviderUsable,
} from '../../fixtures/injectedEip1193'
import { createForkEip1193Provider } from '../../fixtures/forkEip1193'

interface ShowcaseArgs {
  defaultTheme: 'light' | 'dark'
  depositsEnabled: boolean
}

function InjectedWalletShowcase({ defaultTheme, depositsEnabled }: ShowcaseArgs) {
  const provider = getInjectedEip1193Provider()

  if (!isInjectedProviderUsable(provider)) {
    return (
      <div data-testid="GovernanceStakingWidget-no-wallet" style={{ width: 420, maxWidth: '100%' }}>
        <strong>No injected wallet found</strong>
        <p>Enable an EIP-1193 wallet in this browser, then refresh Storybook.</p>
      </div>
    )
  }

  return (
    <div style={{ width: 420, maxWidth: '100%' }}>
      <GovernanceStakingWidget
        provider={provider}
        defaultTheme={defaultTheme}
        depositsEnabled={depositsEnabled}
        rpcUrl={import.meta.env.VITE_FUSE_RPC_URL}
      />
    </div>
  )
}

const meta: Meta<ShowcaseArgs> = {
  title: 'Widgets/GovernanceStakingWidget/Showcase',
  component: InjectedWalletShowcase,
  tags: ['integrator', 'manual', 'showcase'],
  parameters: { layout: 'padded' },
  argTypes: {
    defaultTheme: { control: 'radio', options: ['dark', 'light'] },
    depositsEnabled: { control: 'boolean' },
  },
  args: { defaultTheme: 'dark', depositsEnabled: false },
}

export default meta

export const InjectedWallet: StoryObj<ShowcaseArgs> = {}

const FORK_RPC_URL = 'http://127.0.0.1:8546'
const FORK_STAKERS = {
  current: '0x6458941ddd4eab65716296935090ae62b9796c30',
  retired: '0x105CD8B5595dE4A8AB875ce170dbc9059148F3af',
}

interface LocalForkArgs extends ShowcaseArgs {
  staker: keyof typeof FORK_STAKERS
  rejectTransactions: boolean
}

function LocalForkShowcase({
  defaultTheme,
  depositsEnabled,
  staker,
  rejectTransactions,
}: LocalForkArgs) {
  const provider = useMemo(
    () =>
      createForkEip1193Provider({
        rpcUrl: FORK_RPC_URL,
        account: FORK_STAKERS[staker],
        rejectTransactions,
      }),
    [staker, rejectTransactions],
  )

  return (
    <div style={{ width: 420, maxWidth: '100%' }}>
      <GovernanceStakingWidget
        provider={provider}
        defaultTheme={defaultTheme}
        depositsEnabled={depositsEnabled}
        rpcUrl={FORK_RPC_URL}
      />
    </div>
  )
}

export const LocalFork: StoryObj<LocalForkArgs> = {
  render: (args) => <LocalForkShowcase {...args} />,
  argTypes: {
    staker: { control: 'radio', options: Object.keys(FORK_STAKERS) },
    rejectTransactions: { control: 'boolean' },
  },
  args: { staker: 'current', rejectTransactions: false },
}
