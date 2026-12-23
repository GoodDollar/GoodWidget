import type { ReserveSwapDirection } from './widgetRuntimeContract'

// ---------------------------------------------------------------------------
// Local swap-history cache.
//
// Persists two things per (chain, environment, wallet):
//   - the swaps found so far, and
//   - "coverage": block ranges that were already scanned, including ranges in which nothing
//     was found. Coverage is the cursor that stops an empty week from being scanned again.
// ---------------------------------------------------------------------------

// Bump when the stored shape changes so old payloads are ignored instead of misread.
const HISTORY_CACHE_VERSION = 2

// Upper bound of stored swaps; the oldest are dropped first so localStorage stays small.
export const MAX_CACHED_SWAPS = 500

/** Inclusive block range. */
export interface BlockRange {
  fromBlock: number
  toBlock: number
}

/** One decoded Swap event, stored with raw (base unit) amounts. */
export interface CachedSwap {
  hash: string
  logIndex: number
  blockNumber: number
  /** Block timestamp in epoch seconds; null when it could not be resolved yet. */
  timestamp: number | null
  direction: ReserveSwapDirection
  amountInRaw: string
  amountOutRaw: string
}

export interface HistoryCache {
  version: typeof HISTORY_CACHE_VERSION
  swaps: CachedSwap[]
  /** Sorted, non-overlapping, non-adjacent block ranges that were already scanned. */
  coverage: BlockRange[]
}

/** Minimal Storage shape so tests can pass an in-memory fake. */
export interface HistoryStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function createEmptyHistoryCache(): HistoryCache {
  return { version: HISTORY_CACHE_VERSION, swaps: [], coverage: [] }
}

// Returns localStorage, or null when it is unavailable (SSR, privacy modes that throw on access).
export function getBrowserStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
  } catch {
    // Access itself throws in some privacy modes.
  }
  return null
}

export function buildHistoryCacheKey(
  chainId: number,
  environment: string,
  address: string,
): string {
  return `goodwidget:goodreserve:history:v${HISTORY_CACHE_VERSION}:${chainId}:${environment}:${address.toLowerCase()}`
}

// Reads the cache; anything missing, corrupt or from another version yields an empty cache.
export function loadHistoryCache(storage: HistoryStorage | null, key: string): HistoryCache {
  if (!storage) return createEmptyHistoryCache()
  try {
    const raw = storage.getItem(key)
    if (!raw) return createEmptyHistoryCache()
    const parsed = JSON.parse(raw) as Partial<HistoryCache>
    if (
      parsed.version !== HISTORY_CACHE_VERSION ||
      !Array.isArray(parsed.swaps) ||
      !Array.isArray(parsed.coverage)
    ) {
      return createEmptyHistoryCache()
    }
    return { version: HISTORY_CACHE_VERSION, swaps: parsed.swaps, coverage: parsed.coverage }
  } catch {
    return createEmptyHistoryCache()
  }
}

// Writes the cache; quota or privacy errors are ignored because the cache is only an optimisation.
export function saveHistoryCache(
  storage: HistoryStorage | null,
  key: string,
  cache: HistoryCache,
): void {
  if (!storage) return
  try {
    // Keep the full scan in memory. A block containing an evicted event must be read again.
    const firstDropped = cache.swaps[MAX_CACHED_SWAPS]
    const stored = firstDropped
      ? {
          ...cache,
          swaps: cache.swaps.slice(0, MAX_CACHED_SWAPS),
          coverage: cache.coverage
            .filter((range) => range.toBlock > firstDropped.blockNumber)
            .map((range) => ({
              ...range,
              fromBlock: Math.max(range.fromBlock, firstDropped.blockNumber + 1),
            })),
        }
      : cache
    storage.setItem(key, JSON.stringify(stored))
  } catch {
    // Storage full or blocked: history still works, it is simply rescanned next time.
  }
}

// Adds a scanned range and merges overlapping or touching ranges.
export function addCoverage(coverage: BlockRange[], added: BlockRange): BlockRange[] {
  const sortedRanges = [...coverage, added].sort((a, b) => a.fromBlock - b.fromBlock)
  const mergedRanges: BlockRange[] = []
  for (const range of sortedRanges) {
    const lastRange = mergedRanges[mergedRanges.length - 1]
    if (lastRange && range.fromBlock <= lastRange.toBlock + 1) {
      lastRange.toBlock = Math.max(lastRange.toBlock, range.toBlock)
    } else {
      mergedRanges.push({ ...range })
    }
  }
  return mergedRanges
}

// Returns the parts of `window` that are not covered yet, oldest first.
export function findUncoveredRanges(coverage: BlockRange[], window: BlockRange): BlockRange[] {
  const uncoveredRanges: BlockRange[] = []
  let nextUncoveredBlock = window.fromBlock
  for (const range of coverage) {
    if (range.toBlock < nextUncoveredBlock) continue
    if (range.fromBlock > window.toBlock) break
    if (range.fromBlock > nextUncoveredBlock) {
      uncoveredRanges.push({ fromBlock: nextUncoveredBlock, toBlock: range.fromBlock - 1 })
    }
    nextUncoveredBlock = Math.max(nextUncoveredBlock, range.toBlock + 1)
  }
  if (nextUncoveredBlock <= window.toBlock) {
    uncoveredRanges.push({ fromBlock: nextUncoveredBlock, toBlock: window.toBlock })
  }
  return uncoveredRanges
}

// Lowest block of the scanned stretch that starts at `topBlock` and has no gaps; null if the
// newest blocks are not scanned yet. This is what "checked back to ..." in the UI is based on.
export function findContiguousCoverageFloor(
  coverage: BlockRange[],
  topBlock: number,
): number | null {
  const topRange = coverage.find(
    (range) => range.fromBlock <= topBlock && range.toBlock >= topBlock,
  )
  return topRange ? topRange.fromBlock : null
}

// Adds newly found swaps, drops duplicates and sorts newest first.
export function mergeSwaps(existing: CachedSwap[], found: CachedSwap[]): CachedSwap[] {
  const swapsByKey = new Map<string, CachedSwap>()
  for (const swap of [...existing, ...found]) {
    swapsByKey.set(`${swap.hash}:${swap.logIndex}`, swap)
  }
  return [...swapsByKey.values()].sort(
    (a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex,
  )
}

// Index results are provisional. Even an empty RPC result supersedes one in a scanned block.
export function withIndexedSwap(
  swaps: CachedSwap[],
  scanned: BlockRange[],
  candidate: CachedSwap | null,
) {
  if (
    !candidate ||
    findContiguousCoverageFloor(scanned, candidate.blockNumber) !== null ||
    swaps.some((swap) => swap.hash === candidate.hash && swap.logIndex === candidate.logIndex)
  )
    return swaps
  return mergeSwaps(swaps, [candidate])
}
