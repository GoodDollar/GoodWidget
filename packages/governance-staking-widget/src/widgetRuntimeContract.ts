import type { GoodWidgetConfig, GoodWidgetThemeOverrides, IconName } from '@goodwidget/ui'
import type { RawLog } from './history.ts'

export interface GovPosition {
  /** G$ staked in the current governance staking contract, base units (2 decimals). */
  staked: bigint
  /** GOOD claimable from the current contract, base units (18 decimals). */
  claimable: bigint
  /** G$ in the wallet, base units. */
  available: bigint
  /** G$ allowance granted to the staking contract (used by the hidden stake flow). */
  allowance: bigint
}

export interface GovPositionRead extends GovPosition {
  /** Block the numbers were read at; a read older than a receipt's block is never shown. */
  blockNumber: bigint
}

export interface GovReceipt {
  status: 'success' | 'reverted'
  blockNumber: bigint
  logs: RawLog[]
  /** Hash of the transaction that mined; differs from the one waited on when it was replaced. */
  hash: string
  /** Set when the wallet replaced the transaction: sped up, cancelled, or swapped for another. */
  replacement?: 'repriced' | 'cancelled' | 'replaced'
}

export interface GovTxContext {
  account: string
  provider: unknown
}

export interface GovStakingService {
  readPosition(account: string): Promise<GovPositionRead>
  /** One staker-filtered log read from the fixed lower bound to the latest block. */
  readHistory(account: string): Promise<RawLog[]>
  /** Block timestamps (seconds), keyed by block number string; only for rows on screen. */
  /** Timestamps for the blocks that could be read; a block that fails is left out, not thrown. */
  readBlockTimestamps(blockNumbers: bigint[]): Promise<Record<string, number>>
  /** Resolves only with a receipt. A timeout or RPC error rejects, and the caller keeps waiting. */
  waitForReceipt(hash: string): Promise<GovReceipt>
  withdraw(context: GovTxContext, amount: bigint): Promise<string>
  claim(context: GovTxContext): Promise<string>
  approve(context: GovTxContext, amount: bigint): Promise<string>
  stake(context: GovTxContext, amount: bigint): Promise<string>
}

export interface GovernanceStakingWidgetProps {
  provider?: unknown
  connectOverride?: () => Promise<void>
  /** Embedded in GoodWallet: no Connect button, wallet chip or disconnected state. */
  embedded?: boolean
  disconnectOverride?: () => Promise<void>
  disconnectLabel?: string
  disconnectIcon?: IconName
  addressOverride?: string | null
  chainIdOverride?: number | null
  switchChainOverride?: (chainId: number) => Promise<void>
  availableChainIdsOverride?: number[] | null
  /** Turns on the Stake flow (approve, then stake). Off by default; Withdraw and Claim only. */
  depositsEnabled?: boolean
  themeOverrides?: GoodWidgetThemeOverrides
  config?: GoodWidgetConfig
  defaultTheme?: 'light' | 'dark'
  /** Replaces the Fuse reads and writes; used by fixtures and tests. */
  service?: GovStakingService
  /** Reads and receipts use this RPC alone instead of the public Fuse RPC, e.g. a local fork. */
  rpcUrl?: string
  testId?: string
}
