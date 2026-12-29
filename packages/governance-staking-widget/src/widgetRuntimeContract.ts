import type { GoodWidgetConfig, GoodWidgetThemeOverrides } from '@goodwidget/ui'
import type { GovernanceStakingRelease } from './contracts.ts'

export type GovernanceStakingStatus = 'disconnected' | 'loading' | 'empty' | 'ready' | 'error'

export interface GovernanceStakingPosition {
  release: GovernanceStakingRelease
  contractAddress: string
  stakedRaw: bigint
  staked: string
  pendingRewardsRaw: bigint
  pendingRewards: string
  claimedRewardsRaw: bigint
  claimedRewards: string
  isDeprecated: boolean
}

export type GovernanceStakingTransactionKind = 'withdraw' | 'claim' | 'approve' | 'deposit'

export type GovernanceStakingTransactionPhase =
  | 'awaiting-signature'
  | 'confirming'
  | 'success'
  | 'error'

export interface GovernanceStakingTransaction {
  kind: GovernanceStakingTransactionKind
  release: GovernanceStakingRelease
  phase: GovernanceStakingTransactionPhase
  amount: string | null
  hash: string | null
  error: string | null
  isDelayed?: boolean
}

export interface GovernanceStakingWidgetState {
  status: GovernanceStakingStatus
  address: string | null
  chainId: number | null
  isWrongNetwork: boolean
  networkError: string | null
  positions: GovernanceStakingPosition[]
  walletBalanceRaw: bigint
  walletBalance: string
  stakeAllowanceRaw: bigint
  depositsEnabled: boolean
  transaction: GovernanceStakingTransaction | null
  error: string | null
}

export interface GovernanceStakingWidgetActions {
  connect: () => Promise<void>
  switchToFuse: () => Promise<void>
  refresh: () => Promise<void>
  withdraw: (release: GovernanceStakingRelease, amountRaw: bigint) => Promise<void>
  claimRewards: (release: GovernanceStakingRelease) => Promise<void>
  deposit: (amountRaw: bigint) => Promise<void>
  dismissTransaction: () => void
}

export interface GovernanceStakingWidgetAdapterResult {
  state: GovernanceStakingWidgetState
  actions: GovernanceStakingWidgetActions
}

export interface GovernanceStakingWidgetAdapterFactoryInput {
  depositsEnabled: boolean
}

export type GovernanceStakingWidgetAdapterFactory = (
  input: GovernanceStakingWidgetAdapterFactoryInput,
) => GovernanceStakingWidgetAdapterResult

export interface GovernanceStakingSuccessDetail {
  kind: GovernanceStakingTransactionKind
  release: GovernanceStakingRelease
  address: string
  amount: string | null
  transactionHash: string
}

export interface GovernanceStakingErrorDetail {
  kind: GovernanceStakingTransactionKind
  release: GovernanceStakingRelease
  address: string | null
  reason: string
}

export interface GovernanceStakingWidgetProps {
  provider?: unknown
  config?: GoodWidgetConfig
  defaultTheme?: 'light' | 'dark'
  themeOverrides?: GoodWidgetThemeOverrides
  depositsEnabled?: boolean
  rpcUrl?: string
  onTransactionSuccess?: (detail: GovernanceStakingSuccessDetail) => void
  onTransactionError?: (detail: GovernanceStakingErrorDetail) => void
  adapterFactory?: GovernanceStakingWidgetAdapterFactory
}
