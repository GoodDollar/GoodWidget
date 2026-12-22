import { mentoBrokerABI } from '@goodsdks/good-reserve'
import { getAbiItem, parseEventLogs, type Address, type Chain, type PublicClient } from 'viem'
import { createViemFallbackClient } from '@goodwidget/core/viemFallbackClient'
import { getBrowserStorage, type BlockRange, type CachedSwap } from './historyCache'
import { CELO_CHAIN_ID, XDC_CHAIN_ID } from './constants'

// ---------------------------------------------------------------------------
// Chain access for the Activity tab.
//
// History reads go through the shared viem fallback client: it tries the integrator RPC first,
// then the chain's defaults, then the cached Chainlist RPCs, and moves on to the next endpoint
// whenever a request fails. A request error that reaches the caller therefore means every
// available RPC failed for it.
// ---------------------------------------------------------------------------

// Seconds per block; used to convert days into block ranges.
export const BLOCK_TIME_SECONDS: Record<number, number> = {
  [CELO_CHAIN_ID]: 1,
  [XDC_CHAIN_ID]: 2,
}

// XDC RPCs verified to serve multi-week eth_getLogs ranges. The default xdc.public-rpc.com
// rejects every range query, so these lead the fallback order for history.
const XDC_LOG_RPC_URLS = ['https://rpc1.xinfin.network', 'https://erpc.xinfin.network']

// getAbiItem keeps the literal event type, so decoded logs have typed `args`.
const swapEvent = getAbiItem({ abi: mentoBrokerABI, name: 'Swap' })

// One resolver per page: it shares the cached Chainlist list between chains and refreshes.
let fallbackClient: ReturnType<typeof createViemFallbackClient> | null = null
const publicClientsByKey = new Map<string, Promise<PublicClient>>()

// Returns a fallback-backed public client for the chain, created once per RPC configuration.
export function getHistoryPublicClient(
  chain: Chain,
  integratorRpcUrls: string[],
): Promise<PublicClient> {
  fallbackClient ??= createViemFallbackClient(getBrowserStorage() ?? {}, {
    chainIds: [CELO_CHAIN_ID, XDC_CHAIN_ID],
    // Ranking would start a permanent background ping against every RPC on the host page.
    rank: false,
  })
  const fallbackRpcs = [
    ...integratorRpcUrls,
    ...(chain.id === XDC_CHAIN_ID ? XDC_LOG_RPC_URLS : []),
  ]
  const clientKey = `${chain.id}:${fallbackRpcs.join(',')}`
  let publicClientPromise = publicClientsByKey.get(clientKey)
  if (!publicClientPromise) {
    publicClientPromise = fallbackClient.createPublicClient({ chain, fallbackRpcs })
    // Do not cache a failed creation, so the next attempt can try again.
    publicClientPromise.catch(() => publicClientsByKey.delete(clientKey))
    publicClientsByKey.set(clientKey, publicClientPromise)
  }
  return publicClientPromise
}

// Drops the cached clients so the next scan builds its transport from the RPC endpoints known
// now, e.g. when Retry follows a scan in which every endpoint of the old client failed.
export function discardCachedHistoryClients(): void {
  publicClientsByKey.clear()
}

export interface SwapLogFetcherConfig {
  publicClient: PublicClient
  broker: Address
  goodDollar: Address
  stableToken: Address
  trader: Address
}

// Builds the range fetcher used by the scanner: reads the wallet's Swap events on the broker,
// keeps only G$ <-> stable swaps, and resolves their block timestamps.
export function createSwapLogFetcher(config: SwapLogFetcherConfig) {
  const { publicClient, broker, goodDollar, stableToken, trader } = config
  const goodDollarLower = goodDollar.toLowerCase()
  const stableTokenLower = stableToken.toLowerCase()

  return async (range: BlockRange): Promise<CachedSwap[]> => {
    // trader and tokenIn are indexed, so the RPC filters them; tokenOut is checked below.
    const logs = await publicClient.getLogs({
      address: broker,
      event: swapEvent,
      args: { trader, tokenIn: [goodDollar, stableToken] },
      fromBlock: BigInt(range.fromBlock),
      toBlock: BigInt(range.toBlock),
    })

    const foundSwaps: CachedSwap[] = []
    for (const log of logs) {
      const { tokenIn, tokenOut, amountIn, amountOut } = log.args
      if (
        log.transactionHash === null ||
        log.logIndex === null ||
        log.blockNumber === null ||
        !tokenIn ||
        !tokenOut ||
        amountIn === undefined ||
        amountOut === undefined
      ) {
        continue
      }
      const isSell =
        tokenIn.toLowerCase() === goodDollarLower && tokenOut.toLowerCase() === stableTokenLower
      const isBuy =
        tokenIn.toLowerCase() === stableTokenLower && tokenOut.toLowerCase() === goodDollarLower
      // The broker also serves other exchanges; only G$ <-> stable swaps belong in this history.
      if (!isSell && !isBuy) continue
      foundSwaps.push({
        hash: log.transactionHash,
        logIndex: log.logIndex,
        blockNumber: Number(log.blockNumber),
        timestamp: null,
        direction: isSell ? 'sell' : 'buy',
        amountInRaw: amountIn.toString(),
        amountOutRaw: amountOut.toString(),
      })
    }
    return resolveSwapTimestamps(publicClient, foundSwaps)
  }
}

// Fills in block timestamps (one read per unique block). A block that cannot be read keeps a
// null timestamp: the swap is still listed, just without a time.
export async function resolveSwapTimestamps(
  publicClient: PublicClient,
  swaps: CachedSwap[],
): Promise<CachedSwap[]> {
  const blockNumbersToResolve = [
    ...new Set(swaps.filter((swap) => swap.timestamp === null).map((swap) => swap.blockNumber)),
  ]
  if (blockNumbersToResolve.length === 0) return swaps

  const timestampsByBlock = new Map<number, number>()
  await Promise.all(
    blockNumbersToResolve.map(async (blockNumber) => {
      try {
        const block = await publicClient.getBlock({ blockNumber: BigInt(blockNumber) })
        timestampsByBlock.set(blockNumber, Number(block.timestamp))
      } catch (error) {
        console.error('[GoodReserveWidget] block timestamp lookup failed', blockNumber, error)
      }
    }),
  )
  return swaps.map((swap) =>
    swap.timestamp === null
      ? { ...swap, timestamp: timestampsByBlock.get(swap.blockNumber) ?? null }
      : swap,
  )
}

// Only the default Celo production route is represented in this index. The query is a fast
// source of candidates, never evidence that an interval is empty or fully covered.
const CELO_RESERVE_INDEX =
  'https://api.goldsky.com/api/public/project_cmizuamdtfouu01x4csuk5dk1/subgraphs/reserve_celo/1.0/gn'
const CELO_PRODUCTION_PAIR = {
  broker: '0x88de45906d4f5a57315c133620cfa484cb297541',
  goodDollar: '0x62b8b11039fcfe5ab0c56e502b1c372a3d2a9c7a',
  stableToken: '0x765de816845861e75a25fca122bb6898b8b1282a',
}
const RECENT_SWAPS_QUERY = `
query RecentReserveSwaps($trader: Bytes!, $gd: Bytes!, $stable: Bytes!, $since: BigInt!) {
  buys: reservePrices(first: 1, orderBy: timestamp, orderDirection: desc,
    where: {user: $trader, tokenIn: $stable, tokenOut: $gd, timestamp_gte: $since}) {id timestamp}
  sells: reservePrices(first: 1, orderBy: timestamp, orderDirection: desc,
    where: {user: $trader, tokenIn: $gd, tokenOut: $stable, timestamp_gte: $since}) {id timestamp}
  _meta {hasIndexingErrors}
}
`

export async function queryRecentCeloSwap(
  { publicClient, broker, goodDollar, stableToken, trader }: SwapLogFetcherConfig,
  signal: AbortSignal,
): Promise<CachedSwap | null> {
  if (
    broker.toLowerCase() !== CELO_PRODUCTION_PAIR.broker ||
    goodDollar.toLowerCase() !== CELO_PRODUCTION_PAIR.goodDollar ||
    stableToken.toLowerCase() !== CELO_PRODUCTION_PAIR.stableToken
  )
    return null

  const since = Math.floor(Date.now() / 1000) - 7 * 86_400
  const response = await fetch(CELO_RESERVE_INDEX, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: RECENT_SWAPS_QUERY,
      variables: {
        trader: trader.toLowerCase(),
        gd: goodDollar.toLowerCase(),
        stable: stableToken.toLowerCase(),
        since: String(since),
      },
    }),
    signal,
  })
  if (!response.ok) return null
  type Candidate = { id: string; timestamp: string }
  const { data, errors } = (await response.json()) as {
    data?: {
      buys?: Candidate[]
      sells?: Candidate[]
      _meta?: { hasIndexingErrors: boolean }
    }
    errors?: unknown[]
  }
  if (errors?.length || data?._meta?.hasIndexingErrors !== false) return null

  // Verify the index's best candidate against a receipt before rendering any amounts or hash.
  // The normal canonical log scan continues regardless of whether this optional probe succeeds.
  const candidate = [...(data.buys ?? []), ...(data.sells ?? [])].sort(
    (a, b) => Number(b.timestamp) - Number(a.timestamp),
  )[0]
  if (!candidate || !Number.isSafeInteger(Number(candidate.timestamp))) return null
  const match = /^(0x[0-9a-f]{64})-(\d+)$/i.exec(candidate.id)
  if (!match || signal.aborted) return null
  const hash = match[1] as `0x${string}`
  const receipt = await publicClient.getTransactionReceipt({ hash })
  if (receipt.status !== 'success' || signal.aborted) return null
  const log = parseEventLogs({ abi: [swapEvent], logs: receipt.logs }).find(
    (event) =>
      event.logIndex === Number(match[2]) &&
      event.address.toLowerCase() === broker.toLowerCase() &&
      event.args.trader.toLowerCase() === trader.toLowerCase(),
  )
  if (!log) return null
  const { tokenIn, tokenOut, amountIn, amountOut } = log.args
  const isBuy =
    tokenIn.toLowerCase() === stableToken.toLowerCase() &&
    tokenOut.toLowerCase() === goodDollar.toLowerCase()
  const isSell =
    tokenIn.toLowerCase() === goodDollar.toLowerCase() &&
    tokenOut.toLowerCase() === stableToken.toLowerCase()
  if (!isBuy && !isSell) return null
  return {
    hash,
    logIndex: log.logIndex,
    blockNumber: Number(receipt.blockNumber),
    timestamp: Number(candidate.timestamp),
    direction: isBuy ? 'buy' : 'sell',
    amountInRaw: amountIn.toString(),
    amountOutRaw: amountOut.toString(),
  }
}
