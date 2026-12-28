import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { erc20ABI, GoodReserveSDK } from '@goodsdks/good-reserve'
import {
  createWalletClient,
  custom,
  formatUnits,
  http,
  type Chain,
  type PublicClient,
} from 'viem'
import { createViemFallbackClient } from '@goodwidget/core/viemFallbackClient'
import { celo, xdc } from 'viem/chains'
import type {
  ReserveSwapWidgetAdapterState,
  ReserveWidgetEnvironment,
} from './widgetRuntimeContract'
import {
  CELO_CHAIN_ID,
  DEFAULT_GD_DECIMALS,
  getStableDecimals,
  IDLE_HISTORY_VIEW,
  XDC_CHAIN_ID,
} from './constants'
import { mapReserveError } from './errors'
import { getBrowserStorage } from './historyCache'
import { useReserveNetwork } from './useReserveNetwork'

// Use viem's native chain definitions which include required formatters (especially for Celo)
// The GoodReserve SDK constructor reads publicClient.chain.id and throws when
// it is missing, so the public client must be chain-aware.
export const RESERVE_CHAINS: Record<number, Chain> = {
  [CELO_CHAIN_ID]: celo,
  [XDC_CHAIN_ID]: xdc,
}

const DEFAULT_XDC_RPC_URL = 'https://xdc.public-rpc.com'

let reserveFallbackClient: ReturnType<typeof createViemFallbackClient> | null = null

function createReservePublicClient(chain: Chain, rpcUrl?: string): Promise<PublicClient> {
  reserveFallbackClient ??= createViemFallbackClient(getBrowserStorage() ?? {}, {
    chainIds: [CELO_CHAIN_ID, XDC_CHAIN_ID],
    fetchTimeoutMs: 2_000,
    rank: false,
  })
  const fallbackRpcs = rpcUrl ? [rpcUrl] : [...(chain.rpcUrls.default.http ?? [])]
  const isHttpOverride = rpcUrl?.startsWith('http://') ?? false
  return reserveFallbackClient.createPublicClient({
    chain,
    ...(isHttpOverride ? { transport: http(rpcUrl) } : { fallbackRpcs }),
  })
}

export function reserveXdcRpcUrl(configured?: string) {
  const url = configured?.trim()
  if (url) {
    try {
      const { hostname, protocol } = new URL(url)
      if (
        ['http:', 'https:'].includes(protocol) &&
        hostname.replace(/\.$/, '') !== 'rpc.xdcrpc.com'
      ) {
        return url
      }
    } catch {
      // Ignore malformed host overrides.
    }
  }
  return DEFAULT_XDC_RPC_URL
}

export function getStableSymbol(chainId: number | null): string {
  return chainId === XDC_CHAIN_ID ? 'USDC' : 'USDm'
}

// Maps the raw stable/G$ balances onto the in/out slots for the active direction.
export function balancesForDirection(
  direction: ReserveSwapWidgetAdapterState['direction'],
  stableBalance: string,
  gdBalance: string,
): { tokenInBalance: string; tokenOutBalance: string } {
  return direction === 'buy'
    ? { tokenInBalance: stableBalance, tokenOutBalance: gdBalance }
    : { tokenInBalance: gdBalance, tokenOutBalance: stableBalance }
}

// ---------------------------------------------------------------------------
// Shared mutable refs type — passed between sub-hooks so they share state
// without prop-drilling through React state (which would cause extra renders).
// ---------------------------------------------------------------------------
export interface ReserveRefs {
  sdkRef: React.MutableRefObject<GoodReserveSDK | null>
  publicClientRef: React.MutableRefObject<PublicClient | null>
  walletClientRef: React.MutableRefObject<ReturnType<typeof createWalletClient> | null>
  decimalsRef: React.MutableRefObject<{ stable: number; gd: number }>
  balancesRef: React.MutableRefObject<{ stable: string; gd: string }>
  tokenInBalanceRef: React.MutableRefObject<string>
  directionRef: React.MutableRefObject<ReserveSwapWidgetAdapterState['direction']>
  previousStatusRef: React.MutableRefObject<ReserveSwapWidgetAdapterState['status']>
  statusRef: React.MutableRefObject<ReserveSwapWidgetAdapterState['status']>
  mountedRef: React.MutableRefObject<boolean>
  networkSwitchRef: React.MutableRefObject<symbol | null>
  swapRequestRef: React.MutableRefObject<symbol | null>
  /**
   * Notice to re-display once the next quote lands. The stale-quote path sets
   * this so the "review the new amount" message survives the quote_loading →
   * quote_ready transitions, which otherwise clear `warning`.
   */
  quoteRefreshNoticeRef: React.MutableRefObject<string | null>
  /**
   * Monotonic id of the latest quote request. A quote response is applied only
   * while its id is still current, so a slow response for an earlier input,
   * direction, slippage or network can never overwrite a newer one.
   */
  quoteRequestIdRef: React.MutableRefObject<number>
  /**
   * Set after a failed swap whose allowance was missing, insufficient or unreadable: the next
   * attempt must request a fresh approval even if a later read looks sufficient.
   */
  forceApprovalRef: React.MutableRefObject<boolean>
}

// Creates all shared refs for the adapter.
export function useReserveRefs(
  initialStatus: ReserveSwapWidgetAdapterState['status'],
  initialBalance: string,
  initialDirection: ReserveSwapWidgetAdapterState['direction'],
): ReserveRefs {
  const sdkRef = useRef<GoodReserveSDK | null>(null)
  const publicClientRef = useRef<PublicClient | null>(null)
  const walletClientRef = useRef<ReturnType<typeof createWalletClient> | null>(null)
  const decimalsRef = useRef({ stable: getStableDecimals(null), gd: DEFAULT_GD_DECIMALS })
  const balancesRef = useRef({ stable: '0.00', gd: '0.00' })
  const tokenInBalanceRef = useRef(initialBalance)
  const directionRef = useRef(initialDirection)
  const previousStatusRef = useRef<ReserveSwapWidgetAdapterState['status']>(initialStatus)
  const statusRef = useRef<ReserveSwapWidgetAdapterState['status']>(initialStatus)
  const mountedRef = useRef(true)
  const networkSwitchRef = useRef<symbol | null>(null)
  const swapRequestRef = useRef<symbol | null>(null)
  const quoteRefreshNoticeRef = useRef<string | null>(null)
  const quoteRequestIdRef = useRef(0)
  const forceApprovalRef = useRef(false)

  return useMemo(
    () => ({
      sdkRef,
      publicClientRef,
      walletClientRef,
      decimalsRef,
      balancesRef,
      tokenInBalanceRef,
      directionRef,
      previousStatusRef,
      statusRef,
      mountedRef,
      networkSwitchRef,
      swapRequestRef,
      quoteRefreshNoticeRef,
      quoteRequestIdRef,
      forceApprovalRef,
    }),
    [],
  )
}

// Syncs key state slices into refs so effects can read them without adding
// them to effect dependency arrays (which would cause undesired re-runs).
export function useReserveRefSync(refs: ReserveRefs, state: ReserveSwapWidgetAdapterState): void {
  useLayoutEffect(() => {
    refs.statusRef.current = state.status
  }, [refs.statusRef, state.status])
  useLayoutEffect(() => {
    refs.tokenInBalanceRef.current = state.tokenInBalance
  }, [refs.tokenInBalanceRef, state.tokenInBalance])
  useLayoutEffect(() => {
    refs.directionRef.current = state.direction
  }, [refs.directionRef, state.direction])
  useEffect(() => {
    refs.mountedRef.current = true
    return () => {
      refs.mountedRef.current = false
    }
  }, [refs.mountedRef])
}

// ---------------------------------------------------------------------------
// Bootstrap sub-hook: wallet integration + SDK construction + chain handling.
// ---------------------------------------------------------------------------
export function useReserveBootstrap(
  refs: ReserveRefs,
  applyStatePatch: (patch: Partial<ReserveSwapWidgetAdapterState>) => void,
  mockState: Partial<ReserveSwapWidgetAdapterState> | undefined,
  environment: ReserveWidgetEnvironment,
  /** Re-runs the quote pipeline once a freshly built SDK is ready. */
  requestQuoteRefresh: (notice: string | null) => void,
  xdcRpcUrl?: string,
) {
  const network = useReserveNetwork(refs, environment)
  const { address, chainId, isConnected, provider } = network
  const previousWalletRef = useRef<{
    chainId: typeof chainId
    address: typeof address
    provider: typeof provider
  } | null>(null)
  const bootstrapRequestIdRef = useRef(0)

  // The same environment applies to both chains; the SDK knows which
  // chain/environment pairs have Reserve contracts deployed.
  // Keep the signing provider separate; only the public XDC reads use this URL.
  const rpcUrl = chainId === XDC_CHAIN_ID ? reserveXdcRpcUrl(xdcRpcUrl) : undefined
  const chainSupported =
    chainId !== null && GoodReserveSDK.isChainEnvSupported(chainId, environment)

  const refreshBalances = useCallback(async () => {
    const sdk = refs.sdkRef.current
    const publicClient = refs.publicClientRef.current
    const account = refs.walletClientRef.current?.account
    if (!sdk || !publicClient || !account) return

    const stableToken = sdk.getStableTokenAddress()
    const [stable, gd] = await Promise.all([
      publicClient.readContract({
        address: stableToken,
        abi: erc20ABI,
        functionName: 'balanceOf',
        args: [account.address],
      }) as Promise<bigint>,
      sdk.getGDBalance(account.address),
    ])
    if (!refs.mountedRef.current || refs.sdkRef.current !== sdk) return

    const stableBalance = formatUnits(stable, refs.decimalsRef.current.stable)
    const gdBalance = formatUnits(gd, refs.decimalsRef.current.gd)
    refs.balancesRef.current = { stable: stableBalance, gd: gdBalance }
    applyStatePatch({
      ...balancesForDirection(refs.directionRef.current, stableBalance, gdBalance),
    })
  }, [applyStatePatch, refs])

  const invalidateSdk = useCallback(() => {
    ++bootstrapRequestIdRef.current
    ++refs.quoteRequestIdRef.current
    refs.swapRequestRef.current = null
    refs.sdkRef.current = null
    refs.publicClientRef.current = null
    refs.walletClientRef.current = null
  }, [refs])

  const bootstrapSdk = useCallback(async () => {
    if (!provider || !address || !chainId || !chainSupported) return

    invalidateSdk()
    const requestId = bootstrapRequestIdRef.current
    const isSuperseded = () => requestId !== bootstrapRequestIdRef.current

    // A quote belongs to one chain/SDK pair, including during a manual refresh.
    applyStatePatch({
      status: 'sdk_initializing',
      hasProvider: true,
      error: null,
      quote: null,
      quoteExpiresAt: null,
    })

    try {
      const chain = RESERVE_CHAINS[chainId]
      const publicClient = await createReservePublicClient(chain, rpcUrl)
      if (isSuperseded()) return
      const transport = custom(provider as Parameters<typeof custom>[0])
      const walletClient = createWalletClient({
        account: address as `0x${string}`,
        chain,
        transport,
      })

      // exactApproval: true approves only the swap amount each time.
      const sdk = new GoodReserveSDK(publicClient, walletClient, environment, {
        exactApproval: true,
      })
      const stats = await sdk.getReserveStats()
      if (isSuperseded()) return

      refs.sdkRef.current = sdk
      refs.publicClientRef.current = publicClient
      // Kept so the swap hook can read the signer address for its approval pre-flight.
      refs.walletClientRef.current = walletClient
      refs.decimalsRef.current = {
        // SDK stats are the canonical source; fall back to chain-aware defaults.
        // Celo stable (USDm) = 18, XDC stable (USDC) = 6.
        stable: stats.stableTokenDecimals ?? getStableDecimals(chainId),
        gd: stats.goodDollarDecimals ?? DEFAULT_GD_DECIMALS,
      }

      await refreshBalances()
      if (isSuperseded()) return
      const stableSymbol = getStableSymbol(chainId)
      const dir = refs.directionRef.current
      applyStatePatch({
        status: 'idle',
        tokenInSymbol: dir === 'buy' ? stableSymbol : 'G$',
        tokenOutSymbol: dir === 'buy' ? 'G$' : stableSymbol,
        warning: null,
        error: null,
      })
      // A refresh on the same network can preserve the entered amount.
      requestQuoteRefresh(null)
    } catch (err: unknown) {
      if (isSuperseded()) return
      applyStatePatch({
        status: 'quote_error',
        error: mapReserveError(err, 'Failed to initialize GoodReserve SDK.'),
      })
    }
  }, [
    address,
    applyStatePatch,
    chainId,
    chainSupported,
    rpcUrl,
    environment,
    invalidateSdk,
    provider,
    refs,
    refreshBalances,
    requestQuoteRefresh,
  ])

  // Clear chain-bound state before the new network can render.
  useLayoutEffect(() => {
    if (mockState) return
    const previous = previousWalletRef.current
    const walletChanged =
      previous?.chainId !== chainId ||
      previous?.address !== address ||
      previous?.provider !== provider
    previousWalletRef.current = { chainId, address, provider }
    let chainReset: Partial<ReserveSwapWidgetAdapterState> = {}
    if (walletChanged) {
      const stableSymbol = getStableSymbol(chainId)
      const buy = refs.directionRef.current === 'buy'
      refs.balancesRef.current = { stable: '0.00', gd: '0.00' }
      refs.tokenInBalanceRef.current = '0.00'
      refs.quoteRefreshNoticeRef.current = null
      refs.forceApprovalRef.current = false
      chainReset = {
        inputAmount: '',
        tokenInSymbol: buy ? stableSymbol : 'G$',
        tokenOutSymbol: buy ? 'G$' : stableSymbol,
        txHash: null,
        approvalTxHash: null,
        lastSwapOutput: null,
        tokenInBalance: '0.00',
        tokenOutBalance: '0.00',
        quote: null,
        quoteExpiresAt: null,
        warning: null,
        allowance: null,
        history: IDLE_HISTORY_VIEW,
      }
    }
    if (!provider || !isConnected || !address) {
      applyStatePatch({
        ...chainReset,
        status: 'no_provider',
        hasProvider: Boolean(provider),
        address: null,
        chainId: null,
      })
      return
    }
    applyStatePatch({ ...chainReset, address, chainId, hasProvider: true })
    if (!chainSupported) {
      applyStatePatch({
        status: 'unsupported_chain',
        error: null,
        quote: null,
        quoteExpiresAt: null,
      })
      return
    }
    void bootstrapSdk()
    return invalidateSdk
  }, [
    address,
    applyStatePatch,
    bootstrapSdk,
    chainId,
    chainSupported,
    invalidateSdk,
    isConnected,
    mockState,
    provider,
    refs,
  ])

  return { ...network, refreshBalances, bootstrapSdk }
}
