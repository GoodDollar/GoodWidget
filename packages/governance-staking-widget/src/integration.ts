export const governanceStakingIntegration = {
  id: 'governance-staking',
  capabilitySource: 'governanceStakingCapabilities',
  uses: ['withdraw', 'claim', 'approve', 'deposit'],
  chains: [122],
  states: ['disconnected', 'loading', 'empty', 'ready', 'error'],
  events: ['transaction-success', 'transaction-error'],
} as const

export type GovernanceStakingIntegration = typeof governanceStakingIntegration
