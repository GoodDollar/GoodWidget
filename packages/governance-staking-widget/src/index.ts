export { governanceStakingIntegration } from './integration.ts'
export type { GovernanceStakingIntegration } from './integration.ts'

export { GovernanceStakingWidget } from './GovernanceStakingWidget.tsx'
export { useGovernanceStakingAdapter } from './adapter.ts'
export type { UseGovernanceStakingAdapterOptions } from './adapter.ts'

export type {
  GovernanceStakingErrorDetail,
  GovernanceStakingPosition,
  GovernanceStakingStatus,
  GovernanceStakingSuccessDetail,
  GovernanceStakingTransaction,
  GovernanceStakingTransactionKind,
  GovernanceStakingTransactionPhase,
  GovernanceStakingWidgetActions,
  GovernanceStakingWidgetAdapterFactory,
  GovernanceStakingWidgetAdapterFactoryInput,
  GovernanceStakingWidgetAdapterResult,
  GovernanceStakingWidgetProps,
  GovernanceStakingWidgetState,
} from './widgetRuntimeContract.ts'

export { GOVERNANCE_STAKING_ADDRESSES } from './contracts.ts'
export type { GovernanceStakingRelease } from './contracts.ts'
export { FUSE_CHAIN_ID } from './network.ts'
