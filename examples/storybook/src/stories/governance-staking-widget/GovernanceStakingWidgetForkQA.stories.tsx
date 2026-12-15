import { useMemo } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { GovernanceStakingWidget } from '@goodwidget/governance-staking-widget'
import { createForkEip1193Provider } from '../../fixtures/forkEip1193'

const FORK_RPC_URL = 'http://127.0.0.1:8546'
const FORK_STAKERS = {
  current: '0x6458941ddd4eab65716296935090ae62b9796c30',
  retired: '0x105CD8B5595dE4A8AB875ce170dbc9059148F3af',
}

interface SimulatedStakerArgs {
  defaultTheme: 'light' | 'dark'
  depositsEnabled: boolean
  staker: keyof typeof FORK_STAKERS
  rejectTransactions: boolean
}

function SimulatedStakerFixture({
  defaultTheme,
  depositsEnabled,
  staker,
  rejectTransactions,
}: SimulatedStakerArgs) {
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
    <div style={{ width: 'min(420px, calc(100vw - 32px))' }}>
      <GovernanceStakingWidget
        provider={provider}
        defaultTheme={defaultTheme}
        depositsEnabled={depositsEnabled}
        rpcUrl={FORK_RPC_URL}
      />
    </div>
  )
}

const meta: Meta<SimulatedStakerArgs> = {
  title: 'QA/GovernanceStakingWidget/Fuse Fork',
  component: SimulatedStakerFixture,
  tags: ['qa', 'manual'],
  parameters: { layout: 'centered' },
  argTypes: {
    defaultTheme: { control: 'radio', options: ['dark', 'light'] },
    depositsEnabled: { control: 'boolean' },
    staker: { control: 'radio', options: Object.keys(FORK_STAKERS) },
    rejectTransactions: { control: 'boolean' },
  },
  args: {
    defaultTheme: 'dark',
    depositsEnabled: false,
    staker: 'current',
    rejectTransactions: false,
  },
}

export default meta

export const SimulatedStaker: StoryObj<SimulatedStakerArgs> = {}
