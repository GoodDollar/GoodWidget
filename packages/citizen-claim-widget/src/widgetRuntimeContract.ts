import type {
  GoodWidgetConfig,
  GoodWidgetThemeOverrides,
  NextTaskContent,
  NextTaskDismissReason,
} from '@goodwidget/ui'
import type { NewsfeedAdapter, NewsfeedConfig, NewsItemClickPayload } from '@goodwidget/newsfeed'
import type { Account, Chain, PublicClient, Transport, WalletClient } from 'viem'

export type CitizenClaimWidgetEnvironment = 'production' | 'staging' | 'development'

export type CitizenClaimWidgetStatus =
  | 'loading'
  | 'connecting'
  | 'not_connected'
  /** Wallet is connected but its active chain isn't one citizen-sdk supports. */
  | 'unsupported_chain'
  | 'not_whitelisted'
  | 'eligible'
  | 'already_claimed'
  | 'claiming'
  | 'success'
  | 'error'

export type CitizenClaimWidgetPrimaryAction =
  | 'connect'
  | 'verify'
  | 'claim'
  | 'refresh'
  | 'switch_chain'
  | 'none'

export type CitizenClaimTab = 'claim' | 'invite-rewards' | 'news-feed'

export interface CitizenClaimWidgetSuccessDetail {
  address: string
  chainId: number
  transactionHash?: string
}

export interface CitizenClaimWidgetErrorDetail {
  address: string | null
  chainId: number | null
  message: string
}

export interface CitizenClaimWidgetAdapterState {
  status: CitizenClaimWidgetStatus
  address: string | null
  chainId: number | null
  /** Claimable amount formatted for display (e.g. "193.84"). Null when not applicable. */
  amount: string | null
  token: 'G$'
  primaryAction: CitizenClaimWidgetPrimaryAction
  primaryLabel: string
  error: string | null
  /** When already_claimed, the date when the next claim becomes available. */
  nextClaimTime?: Date | null
  /**
   * Per-chain claimables for the connected wallet.
   * Mirrors GoodWalletV2's "ready to claim per chain" behavior for UBI.
   */
  claimablesByChain: Array<{
    chainId: number
    amount: string
  }>
  dailyStats: {
    dailyNumberOfClaimers: number
    dailyClaimedAmount: number
  }
}

export interface CitizenClaimWidgetAdapterActions {
  connect: () => Promise<void>
  refresh: () => Promise<void>
  startVerification: () => Promise<void>
  /**
   * `onTransactionSubmitted` fires once the wallet has signed and broadcast
   * the transaction, ahead of on-chain confirmation — lets callers move a
   * "sign in your wallet" toast to a "waiting for confirmation" state.
   */
  claim: (onTransactionSubmitted?: (chainId: number) => void) => Promise<unknown>
  claimOnChain: (
    chainId: number,
    onTransactionSubmitted?: (chainId: number) => void,
  ) => Promise<unknown>
  claimAll: (
    chainIds: number[],
    onTransactionSubmitted?: (chainId: number) => void,
  ) => Promise<CitizenClaimWidgetChainClaimResult[]>
  switchChain?: (chainId: number) => Promise<void>
}

export interface CitizenClaimWidgetAdapterResult {
  state: CitizenClaimWidgetAdapterState
  actions: CitizenClaimWidgetAdapterActions
}

export interface CitizenClaimWidgetClientFactoryInput {
  provider: unknown
  address: string
  chainId: number
}

export type CitizenClaimWidgetWalletClient = WalletClient<
  Transport,
  Chain | undefined,
  Account | undefined
>

export interface CitizenClaimWidgetClientBundle {
  /** Public client bound to the same chain as `walletClient`. */
  publicClient?: PublicClient
  /** @deprecated Use `publicClient`; retained for compatibility with early integrations. */
  readClient?: PublicClient
  /** Wallet client with the account/signing capability for this chain. */
  walletClient: CitizenClaimWidgetWalletClient
}

export type CitizenClaimWidgetClientFactory = (
  input: CitizenClaimWidgetClientFactoryInput,
) => CitizenClaimWidgetClientBundle | Promise<CitizenClaimWidgetClientBundle>

export type CitizenClaimWidgetClientsByChain = Partial<
  Record<number, CitizenClaimWidgetClientBundle>
>

/**
 * Explicit execution mode for wallet-owned custodial claiming.
 *
 * The widget uses one client pair per chain, creates the custodial SDK instances,
 * and submits eligible claims independently in parallel.
 */
export interface CitizenClaimWidgetCustodialExecution {
  mode: 'custodial'
  clientsByChain: CitizenClaimWidgetClientsByChain
}

export interface CitizenClaimWidgetChainClaimResult {
  chainId: number
  status: 'fulfilled' | 'rejected'
  receipt?: unknown
  error?: unknown
}

export interface CitizenClaimWidgetProps {
  provider?: unknown
  environment?: CitizenClaimWidgetEnvironment
  /**
   * Fallback chain id shown only until the live wallet chain resolves via
   * `provider`/`chainIdOverride`, or while disconnected. Once a live chain is
   * known it always takes precedence over this value.
   */
  chainId?: number
  clientFactory?: CitizenClaimWidgetClientFactory
  claimExecution?: CitizenClaimWidgetCustodialExecution
  onClaimSuccess?: (detail: CitizenClaimWidgetSuccessDetail) => void
  onClaimError?: (detail: CitizenClaimWidgetErrorDetail) => void
  /**
   * Opt-in "next task" recommendation shown in a bottom sheet after a successful claim.
   * When null or undefined, no modal is shown.
   *
   * Fields on `NextTaskContent`:
   * - `title` (required): Title inside the recommendation card
   * - `description` (required): Description inside the recommendation card
   * - `ctaLabel` (required): Primary CTA button or link label
   * - `ctaTarget` (required): Target URL (http/https) or host navigation target
   * - `imageUrl` (optional): 96x96 thumbnail; omitted renders compact card
   * - `contentId` (optional): Opaque analytics correlation ID surfaced on shown
   * - `headline` (optional): Sheet header headline (defaults to "One good next step")
   * - `supportingCopy` (optional): Subtitle copy under the headline
   * - `recommendedLabel` (optional): Badge text inside recommendation card (defaults to "RECOMMENDED")
   * - `skipLabel` (optional): Dismiss action text (defaults to "Skip for now")
   * - `statusLabel` (optional): Top status badge label. Precedence: `content.statusLabel` overrides the `statusLabel` prop. When neither is provided, no status pill is rendered.
   */
  nextTaskContent?: NextTaskContent | null
  /**
   * When passed, the host owns CTA navigation (the CTA renders as a Button); when absent the
   * CTA is an Anchor to `nextTaskContent.ctaTarget`. Errors it throws or rejects with are
   * shown as an error toast.
   */
  nextTaskResolveNavigation?: (ctaTarget: string) => void | Promise<void>
  onNextTaskShown?: (payload: { contentId?: string }) => void
  onNextTaskClicked?: (payload: { ctaTarget: string }) => void
  onNextTaskDismissed?: (payload: { reason: NextTaskDismissReason }) => void
  /**
   * Enables the News tab. Pass a feed config (`feedUrl`, optional `tag`, `context`, `pageSize`,
   * `publicationLabel`) or a custom adapter. Off by default: when omitted, or when the value is
   * invalid (an invalid non-empty value logs one warning), the News tab is not shown and
   * `initialTab: 'news-feed'` falls back to 'claim'.
   */
  newsFeed?: NewsfeedConfig | NewsfeedAdapter
  /** Fired when the user opens a news article. The article opens in a new tab. */
  onNewsItemClicked?: (payload: NewsItemClickPayload) => void
  /**
   * Integrator-owned live address (e.g. from a wallet-connection SDK's own
   * reactive account hook). See `GoodWidgetProviderProps.addressOverride`.
   */
  addressOverride?: string | null
  /**
   * Integrator-owned live chain id, mirroring `addressOverride`. See
   * `GoodWidgetProviderProps.chainIdOverride`.
   */
  chainIdOverride?: number | null
  /**
   * Integrator-owned connect fallback (e.g. opening a wallet-connect modal
   * instead of requesting the injected provider directly). See
   * `GoodWidgetProviderProps.connectOverride`.
   */
  connectOverride?: () => Promise<void>
  /**
   * Integrator-owned chain-switch fallback. See
   * `GoodWidgetProviderProps.switchChainOverride`.
   */
  switchChainOverride?: (chainId: number) => Promise<void>
  /**
   * Chain ids the passed-down provider can currently execute on. See
   * `GoodWidgetProviderProps.availableChainIdsOverride`. Claim execution is
   * scoped to this set; balance/entitlement reads are unaffected.
   */
  availableChainIdsOverride?: number[] | null
  // ---- Theming (optional, passed through to GoodWidgetProvider) ----
  /** Token and theme overrides applied at the widget boundary. */
  themeOverrides?: GoodWidgetThemeOverrides
  /** Full Tamagui config override; prefer themeOverrides for typical integrators. */
  config?: GoodWidgetConfig
  /** Starting color scheme. Defaults to 'light'. */
  defaultTheme?: 'light' | 'dark'
  /** Tab shown on first render. Defaults to 'claim' when omitted. */
  initialTab?: CitizenClaimTab
}
