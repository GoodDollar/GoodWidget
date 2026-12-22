export const governanceStakingIntegration = {
  id: 'governance-staking',
  chains: [122],
  states: [
    'disconnected',
    'wrong_network',
    'loading',
    'no_stake',
    'read_error',
    'stake_present',
    'transaction_pending',
    'transaction_confirmed',
    'transaction_failed',
  ],
  events: [],
} as const

export type GovernanceStakingIntegration = typeof governanceStakingIntegration
