export { governanceStakingIntegration } from './integration'
export type { GovernanceStakingIntegration } from './integration'

export type {
  GovernanceStakingWidgetProps,
  GovStakingService,
  GovPosition,
  GovPositionRead,
  GovReceipt,
  GovTxContext,
} from './widgetRuntimeContract'

export {
  GOVERNANCE_STAKING_ADDRESS,
  G_DOLLAR_ADDRESS,
  GOOD_TOKEN_ADDRESS,
  FUSE_CHAIN_ID,
  HISTORY_LOWER_BOUND_BLOCK,
} from './constants'
export { createGovStakingService, ProductionGovStakingService } from './chainClient'

export { GovernanceStakingWidget } from './GovernanceStakingWidget'
