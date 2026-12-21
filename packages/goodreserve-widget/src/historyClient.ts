import { mentoBrokerABI } from '@goodsdks/good-reserve'
import { getAbiItem, type Address, type Chain, type PublicClient } from 'viem'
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
