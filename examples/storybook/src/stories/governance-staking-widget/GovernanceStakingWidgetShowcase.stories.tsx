import type { Meta, StoryObj } from '@storybook/react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import {
  getInjectedEip1193Provider,
  isInjectedProviderUsable,
} from '../../fixtures/injectedEip1193'

interface ShowcaseArgs {
  defaultTheme: 'light' | 'dark'
  depositsEnabled: boolean
}

function InjectedWalletShowcase({ defaultTheme, depositsEnabled }: ShowcaseArgs) {
  const provider = getInjectedEip1193Provider()

  if (!isInjectedProviderUsable(provider)) {
    return (
      <div
        data-testid="GovernanceStakingWidget-no-wallet"
        style={{ width: 'min(420px, calc(100vw - 32px))' }}
      >
        <strong>No injected wallet found</strong>
        <p>Enable an EIP-1193 wallet in this browser, then refresh Storybook.</p>
      </div>
    )
  }

  return (
    <div style={{ width: 'min(420px, calc(100vw - 32px))' }}>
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
  parameters: { layout: 'centered' },
  argTypes: {
    defaultTheme: { control: 'radio', options: ['dark', 'light'] },
    depositsEnabled: { control: 'boolean' },
  },
  args: { defaultTheme: 'dark', depositsEnabled: false },
}

export default meta

export const InjectedWallet: StoryObj<ShowcaseArgs> = {}
