import type { GoodWidgetConfig, GoodWidgetThemeOverrides } from '@goodwidget/ui'
import type { GoodWidgetProviderProps } from '@goodwidget/core'

export type ReserveSwapDirection = 'buy' | 'sell'

/** Reserve contract deployment set the widget talks to on every supported chain. */
export type ReserveWidgetEnvironment = 'development' | 'production'

export type ReserveSwapWidgetStatus =
  | 'no_provider'
  | 'unsupported_chain'
  | 'sdk_initializing'
  | 'idle'
  | 'amount_editing'
  | 'quote_loading'
  | 'quote_ready'
  | 'quote_error'
  | 'insufficient_balance'
  | 'slippage_selection'
  | 'confirm_dialog'
  /** ERC20 approval transaction awaiting signature / confirmation. */
  | 'approval_pending'
  | 'swap_pending'
  | 'swap_success'
  | 'swap_error'

export interface ReserveSwapQuoteView {
  outputAmount: string
  price: string
  minimumReceived: string
  /** Raw minReturn (base units, BigInt-as-string) submitted on-chain. Matches `minimumReceived`. */
  minReturnRaw?: string
  /** Distance from the pool's pre-trade price; "N/A" when it cannot be derived reliably. */
  priceImpactPercent: string
  /** Exit contribution already included in outputAmount; "Not applicable" on buys. */
  exitContributionPercent: string
}

/** Approved-spend summary for the token being sold, shown before and after a swap attempt. */
export interface ReserveAllowanceView {
  /** Formatted current allowance for the broker; "Unlimited" for max approvals, null if the read failed. */
  current: string | null
  /** Formatted amount the swap needs approved. */
  required: string
  /** Symbol of the approved token (stable on buy, G$ on sell). */
  symbol: string
  status: 'sufficient' | 'insufficient' | 'unknown'
}

export type ReserveWidgetTab = 'swap' | 'activity'

/** One past reserve swap for the connected wallet. */
export interface ReserveHistoryItem {
  hash: string
  logIndex?: number
  chainId: number
  direction: ReserveSwapDirection
  /** Formatted amount sent (token units, not base units). */
  amountIn: string
  /** Formatted amount received (token units, not base units). */
  amountOut: string
  tokenInSymbol: string
  tokenOutSymbol: string
  /** Block timestamp in epoch seconds; null until the block time is resolved. */
  timestamp: number | null
}

export type ReserveHistoryStatus =
  /** Nothing requested yet (Activity tab not opened, or no wallet). */
  | 'idle'
  /** Scanning the newest week; nothing cached to show yet. */
  | 'loading'
  /** Newest week done; older weeks are still being back-filled. */
  | 'backfilling'
  | 'ready'
  | 'error'

export interface ReserveHistoryView {
  status: ReserveHistoryStatus
  items: ReserveHistoryItem[]
  /** Days of history the scanner covers (older entries show only if already cached). */
  lookbackDays: number
  /** Oldest scanned point (epoch ms) of the lookback window, null before the first scan step. */
  scannedBackToMs: number | null
  /** True when some block ranges could not be read and will be retried on refresh. */
  incomplete: boolean
  error: string | null
}

export interface ReserveSwapWidgetAdapterState {
  status: ReserveSwapWidgetStatus
  chainId: number | null
  address: string | null
  hasProvider: boolean
  direction: ReserveSwapDirection
  inputAmount: string
  slippagePercent: number
  tokenInSymbol: string
  tokenOutSymbol: string
  tokenInBalance: string
  tokenOutBalance: string
  quote: ReserveSwapQuoteView | null
  warning: string | null
  error: string | null
  txHash: string | null
  /** Hash of the ERC20 approval transaction, set only while an approval was needed and broadcast. */
  approvalTxHash: string | null
  /** Output amount of the most recent successful swap (preserved after quote is cleared). */
  lastSwapOutput: string | null
  /** Epoch ms after which the current quote is considered stale (null when no quote). */
  quoteExpiresAt: number | null
  /** Latest approved-allowance read for the token in; null until a swap is reviewed. */
  allowance: ReserveAllowanceView | null
  activeTab: ReserveWidgetTab
  history: ReserveHistoryView
}

export interface ReserveSwapWidgetAdapterActions {
  connect: () => Promise<void>
  switchChain: (chainId: number) => Promise<void>
  setDirection: (direction: ReserveSwapDirection) => void
  setInputAmount: (value: string) => void
  setMaxAmount: () => void
  setSlippagePercent: (value: number) => void
  openSlippage: () => void
  closeSlippage: () => void
  openConfirm: () => void
  closeConfirm: () => void
  executeSwap: () => Promise<void>
  refreshExpiredQuote: () => void
  refreshBalances: () => Promise<void>
  setActiveTab: (tab: ReserveWidgetTab) => void
  /** Re-scans history, retrying any block ranges that previously failed. */
  refreshHistory: () => void
  refresh: () => Promise<void>
}

export interface ReserveSwapWidgetAdapterResult {
  state: ReserveSwapWidgetAdapterState
  actions: ReserveSwapWidgetAdapterActions
  /** Wallet confirmation in progress; the active chain is still state.chainId. */
  targetChainId?: number | null
  networkError?: string | null
  environment?: ReserveWidgetEnvironment
  /** Chains the host allows Reserve to use; null or omitted means no restriction. */
  allowedChainIds?: number[] | null
}

export interface ReserveSwapSuccessDetail {
  address: string | null
  chainId: number | null
  transactionHash: string
}

export interface ReserveSwapErrorDetail {
  address: string | null
  chainId: number | null
  message: string
}

export interface ReserveSwapWidgetProps extends Pick<
  GoodWidgetProviderProps,
  'addressOverride' | 'chainIdOverride' | 'connectOverride' | 'switchChainOverride' | 'availableChainIdsOverride'
> {
  provider?: unknown
  /** Hide the title and network header when embedded in a host shell. Defaults to false. */
  hideHeader?: boolean
  config?: GoodWidgetConfig
  themeOverrides?: GoodWidgetThemeOverrides
  /**
   * Default theme for the GoodReserve widget. Defaults to 'dark' which
   * matches the Figma reference. Both light and dark themes are supported;
   * light should be verified to look reasonable when used.
   */
  defaultTheme?: 'light' | 'dark'
  /** Chain proposed by the unsupported-chain CTA. Defaults to Celo (42220). */
  preferredChainId?: number
  /** Hides the intro sentence when the host page already explains the widget. Defaults to false. */
  hideIntro?: boolean
  /**
   * Reserve contract environment used on both Celo and XDC. Defaults to
   * 'production'; 'development' targets the test deployments.
   */
  environment?: ReserveWidgetEnvironment
  /** Optional public XDC RPC URL for reserve reads; does not change the wallet signer. */
  xdcRpcUrl?: string
  onSwapSuccess?: (detail: ReserveSwapSuccessDetail) => void
  onSwapError?: (detail: ReserveSwapErrorDetail) => void
  mockState?: Partial<ReserveSwapWidgetAdapterState>
}
