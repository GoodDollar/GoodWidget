import { useCallback, useEffect, useRef, useState } from 'react'
import { formatUnits } from 'viem'
import type {
  ReserveHistoryItem,
  ReserveHistoryView,
  ReserveSwapWidgetAdapterState,
  ReserveWidgetEnvironment,
} from './widgetRuntimeContract'
import { CELO_CHAIN_ID, HISTORY_LOOKBACK_DAYS, IDLE_HISTORY_VIEW, XDC_CHAIN_ID } from './constants'
import {
  addCoverage,
  buildHistoryCacheKey,
  findContiguousCoverageFloor,
  getBrowserStorage,
  loadHistoryCache,
  withIndexedSwap,
  saveHistoryCache,
  type CachedSwap,
  type HistoryCache,
} from './historyCache'
import {
  BLOCK_TIME_SECONDS,
  createSwapLogFetcher,
  discardCachedHistoryClients,
  getHistoryPublicClient,
  queryRecentCeloSwap,
  resolveSwapTimestamps,
} from './historyClient'
import { CONFIRMATION_DEPTH_BLOCKS, scanSwapHistory } from './historyScan'
import { mapReserveError } from './errors'
import {
  getStableSymbol,
  RESERVE_CHAINS,
  reserveXdcRpcUrl,
  type ReserveRefs,
} from './useReserveBootstrap'

// ---------------------------------------------------------------------------
// Activity-tab sub-hook.
//
//   - Shows what is cached immediately, then scans the newest week first and back-fills older
//     weeks up to the 30-day lookback.
//   - Persists swaps and the scanned block ranges (including empty ones) in localStorage, so a
//     reopened tab only reads blocks that were not checked before.
//   - Cached swaps older than the lookback stay listed as long as they are cached.
// ---------------------------------------------------------------------------

const MILLISECONDS_PER_SECOND = 1000

// Statuses in which the SDK (and so the swap token addresses) is not available yet.
const STATUSES_WITHOUT_SDK: ReserveSwapWidgetAdapterState['status'][] = [
  'no_provider',
  'unsupported_chain',
  'sdk_initializing',
]

interface HistoryViewInputs {
  cache: HistoryCache
  chainId: number
  headBlock: number
  gdDecimals: number
  stableDecimals: number
  stableSymbol: string
}

// Converts cached swaps into display items, newest first.
function buildHistoryItems(inputs: HistoryViewInputs): ReserveHistoryItem[] {
  const { cache, chainId, gdDecimals, stableDecimals, stableSymbol } = inputs
  return cache.swaps.map((swap) => {
    const isBuy = swap.direction === 'buy'
    return {
      hash: swap.hash,
      logIndex: swap.logIndex,
      chainId,
      direction: swap.direction,
      amountIn: formatUnits(BigInt(swap.amountInRaw), isBuy ? stableDecimals : gdDecimals),
      amountOut: formatUnits(BigInt(swap.amountOutRaw), isBuy ? gdDecimals : stableDecimals),
      tokenInSymbol: isBuy ? stableSymbol : 'G$',
      tokenOutSymbol: isBuy ? 'G$' : stableSymbol,
      timestamp: swap.timestamp,
    }
  })
}

// Estimates the wall-clock time of the oldest contiguous scanned block (epoch ms).
function estimateScannedBackToMs(inputs: HistoryViewInputs): number | null {
  const { cache, chainId, headBlock } = inputs
  const lastConfirmedBlock = headBlock - CONFIRMATION_DEPTH_BLOCKS
  const scannedFloorBlock = findContiguousCoverageFloor(cache.coverage, lastConfirmedBlock)
  if (scannedFloorBlock === null) return null
  const secondsBehindHead = (headBlock - scannedFloorBlock) * BLOCK_TIME_SECONDS[chainId]
  return Date.now() - secondsBehindHead * MILLISECONDS_PER_SECOND
}

export function useReserveHistory(
  refs: ReserveRefs,
  state: ReserveSwapWidgetAdapterState,
  applyStatePatch: (patch: Partial<ReserveSwapWidgetAdapterState>) => void,
  mockState: Partial<ReserveSwapWidgetAdapterState> | undefined,
  environment: ReserveWidgetEnvironment,
  xdcRpcUrl: string | undefined,
  rebuildSdk: () => Promise<void>,
) {
  // Bumped by "refresh" to re-run the scan with unchanged inputs.
  const [scanRequestNonce, setScanRequestNonce] = useState(0)
  const scanRunIdRef = useRef(0)

  const refreshHistory = useCallback(() => {
    // A manual retry may follow a scan where every RPC of the cached client failed.
    discardCachedHistoryClients()
    // Without an SDK there is nothing to scan: rebuild it first, then scan again.
    if (!refs.sdkRef.current) {
      void rebuildSdk().then(() => setScanRequestNonce((nonce) => nonce + 1))
      return
    }
    setScanRequestNonce((nonce) => nonce + 1)
  }, [rebuildSdk, refs])

  const { activeTab, address, chainId, status } = state
  const confirmedHash = status === 'swap_success' ? state.txHash : null
  const sdkAvailable = !STATUSES_WITHOUT_SDK.includes(status)
  const shouldScan =
    !mockState && activeTab === 'activity' && sdkAvailable && address !== null && chainId !== null

  useEffect(() => {
    const scanRunId = ++scanRunIdRef.current
    const isCancelled = () => scanRunIdRef.current !== scanRunId || !refs.mountedRef.current
    const sdk = refs.sdkRef.current
    if (shouldScan && !sdk) {
      // The reserve connection failed during start-up (quote_error); say so instead of staying blank.
      applyStatePatch({
        history: {
          ...IDLE_HISTORY_VIEW,
          status: 'error',
          incomplete: true,
          error: 'Could not connect to the reserve. Retry to reconnect and load your swaps.',
        },
      })
    }
    if (!shouldScan || !sdk || !address || chainId === null || !(chainId in RESERVE_CHAINS)) {
      return () => {
        scanRunIdRef.current++
      }
    }

    const cacheKey = buildHistoryCacheKey(chainId, environment, address)
    const storage = getBrowserStorage()
    const routeInfo = sdk.getRouteInfo()
    const brokerAddress = routeInfo.broker
    const viewBase = {
      chainId,
      gdDecimals: refs.decimalsRef.current.gd,
      stableDecimals: refs.decimalsRef.current.stable,
      stableSymbol: getStableSymbol(chainId),
    }

    // Cached swaps are listed straight away while the scan runs.
    const cachedBeforeScan = loadHistoryCache(storage, cacheKey)
    const publishView = (view: Partial<ReserveHistoryView>) => {
      if (!isCancelled()) applyStatePatch({ history: { ...IDLE_HISTORY_VIEW, ...view } })
    }
    publishView({
      status: 'loading',
      items: buildHistoryItems({ ...viewBase, cache: cachedBeforeScan, headBlock: 0 }),
    })

    const indexedAbort = new AbortController()
    const indexedDeadline =
      chainId === CELO_CHAIN_ID && environment === 'production'
        ? setTimeout(() => indexedAbort.abort(), 12_000)
        : undefined
    let candidate: CachedSwap | null = null
    let latestView = { ...IDLE_HISTORY_VIEW, status: 'loading' as ReserveHistoryView['status'] }
    let latestCache = cachedBeforeScan
    // Include unfinalized chunks for this scan only. Never persist their coverage.
    let scanned = cachedBeforeScan.coverage
    let scanDone = false
    const paintHistory = (
      cache: HistoryCache,
      headBlock: number,
      view: Partial<ReserveHistoryView>,
    ) => {
      latestCache = cache
      latestView = { ...IDLE_HISTORY_VIEW, ...view }
      const swaps = withIndexedSwap(cache.swaps, scanned, scanDone ? null : candidate)
      publishView({
        ...latestView,
        items: buildHistoryItems({
          ...viewBase,
          headBlock,
          cache: { ...cache, swaps },
        }),
      })
    }

    const runScan = async () => {
      try {
        if (!brokerAddress) throw new Error('Reserve route is missing the broker address.')
        const route = {
          broker: brokerAddress,
          goodDollar: routeInfo.goodDollar,
          stableToken: routeInfo.stableToken,
          trader: address as `0x${string}`,
        }
        // Start the index call without waiting for Discovery/fallback client setup.
        const widgetClient = refs.publicClientRef.current
        if (chainId === CELO_CHAIN_ID && environment === 'production' && widgetClient) {
          void queryRecentCeloSwap({ ...route, publicClient: widgetClient }, indexedAbort.signal)
            .then((found) => {
              if (!found || scanDone || isCancelled()) return
              candidate = found
              paintHistory(latestCache, 0, latestView)
            })
            .catch(() => undefined)
            .finally(() => clearTimeout(indexedDeadline))
        }
        const integratorRpcUrls =
          chainId === XDC_CHAIN_ID && xdcRpcUrl?.trim() ? [reserveXdcRpcUrl(xdcRpcUrl)] : []
        const publicClient = await getHistoryPublicClient(
          RESERVE_CHAINS[chainId],
          integratorRpcUrls,
        )
        if (isCancelled()) return
        const headBlock = Number(await publicClient.getBlockNumber({ cacheTime: 0 }))
        if (isCancelled()) return
        const fetchSwaps = createSwapLogFetcher({ ...route, publicClient })

        const result = await scanSwapHistory({
          headBlock,
          blockTimeSeconds: BLOCK_TIME_SECONDS[chainId],
          lookbackDays: HISTORY_LOOKBACK_DAYS,
          cache: cachedBeforeScan,
          fetchSwaps,
          isCancelled,
          onProgress: ({ cache, scannedRange, remainingWeeks, newestWeekDone }) => {
            // A superseded scan must not overwrite what a newer scan already stored.
            if (isCancelled()) return
            scanned = addCoverage(scanned, scannedRange)
            saveHistoryCache(storage, cacheKey, cache)
            const inputs = { ...viewBase, cache, headBlock }
            paintHistory(cache, headBlock, {
              status: !newestWeekDone ? 'loading' : remainingWeeks > 0 ? 'backfilling' : 'ready',
              scannedBackToMs: estimateScannedBackToMs(inputs),
            })
          },
        })
        scanDone = !result.incomplete
        if (result.cancelled || isCancelled()) return

        // Retry block times that could not be read earlier (best effort, newest first).
        const swapsMissingTime = result.cache.swaps.filter((swap) => swap.timestamp === null)
        let finalCache = result.cache
        if (swapsMissingTime.length > 0) {
          const resolvedSwaps = await resolveSwapTimestamps(publicClient, swapsMissingTime)
          const resolvedByKey = new Map(
            resolvedSwaps.map((swap) => [`${swap.hash}:${swap.logIndex}`, swap]),
          )
          finalCache = {
            ...result.cache,
            swaps: result.cache.swaps.map(
              (swap) => resolvedByKey.get(`${swap.hash}:${swap.logIndex}`) ?? swap,
            ),
          }
          // The timestamp lookup is slow; skip the write if a newer scan took over meanwhile.
          if (isCancelled()) return
          saveHistoryCache(storage, cacheKey, finalCache)
        }

        const inputs = { ...viewBase, cache: finalCache, headBlock }
        paintHistory(finalCache, headBlock, {
          status: 'ready',
          scannedBackToMs: estimateScannedBackToMs(inputs),
          incomplete: result.incomplete,
          error: result.incomplete
            ? 'Some older blocks could not be read from the available RPCs. Showing what was found; refresh to try again.'
            : null,
        })
      } catch (error) {
        console.error('[GoodReserveWidget] history scan failed', error)
        if (isCancelled()) return
        // Keep whatever is cached on screen; only the status reports the failure.
        paintHistory(loadHistoryCache(storage, cacheKey), 0, {
          status: 'error',
          incomplete: true,
          error: mapReserveError(error, 'Could not load your swap history.'),
        })
      }
    }
    void runScan()

    return () => {
      scanRunIdRef.current++
      indexedAbort.abort()
      clearTimeout(indexedDeadline)
    }
    // Re-read the head when a swap confirms while Activity is already open.
  }, [shouldScan, confirmedHash, address, chainId, environment, scanRequestNonce, xdcRpcUrl])

  return { refreshHistory }
}
