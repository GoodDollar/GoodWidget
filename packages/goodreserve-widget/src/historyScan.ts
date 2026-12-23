import {
  addCoverage,
  findUncoveredRanges,
  mergeSwaps,
  type BlockRange,
  type CachedSwap,
  type HistoryCache,
} from './historyCache'

// ---------------------------------------------------------------------------
// Newest-first, resumable history scanner (pure: all chain access is injected).
//
// The lookback window (default 30 days) is cut into week-sized slices that are scanned newest
// first, so the most recent activity shows up before older weeks are back-filled. Inside a
// slice, block ranges are fetched in chunks whose size adapts to what the RPC accepts.
// Every successfully scanned chunk is recorded as coverage, including chunks without swaps, so
// a later run skips them.
// ---------------------------------------------------------------------------
const SECONDS_PER_DAY = 86_400

// Swaps in the newest blocks are listed right away, but those blocks are not recorded as scanned
// (they can still be reorganised), so the next scan reads them again.
export const CONFIRMATION_DEPTH_BLOCKS = 20

// Measured eth_getLogs limits across the public RPCs of both chains range from 1k to 100k
// blocks. Start optimistic and halve on failure, never below the floor.
export const INITIAL_CHUNK_BLOCKS = 100_000
export const MIN_CHUNK_BLOCKS = 1_000

// Two failed attempts in a row at the smallest chunk size mean the RPCs are down: stop and let
// the user retry instead of hammering them.
const MAX_CONSECUTIVE_FAILURES_AT_MIN_CHUNK = 2

const WEEK_DAYS = 7

export function daysToBlocks(days: number, blockTimeSeconds: number): number {
  return Math.floor((days * SECONDS_PER_DAY) / blockTimeSeconds)
}

export interface HistoryScanProgress {
  scannedRange: BlockRange
  cache: HistoryCache
  /** Weeks of the lookback window still unscanned after this step. */
  remainingWeeks: number
  /** True once the newest uncovered week has been scanned. */
  newestWeekDone: boolean
}

export interface HistoryScanDependencies {
  headBlock: number
  blockTimeSeconds: number
  lookbackDays: number
  cache: HistoryCache
  /** Fetches the swaps of one inclusive block range; rejects when every RPC failed. */
  fetchSwaps: (range: BlockRange) => Promise<CachedSwap[]>
  isCancelled: () => boolean
  /** Called after every scanned chunk with the updated cache (to persist and render it). */
  onProgress: (progress: HistoryScanProgress) => void
}

export interface HistoryScanResult {
  cache: HistoryCache
  /** True when a range could not be read; it stays uncovered and is retried on the next scan. */
  incomplete: boolean
  cancelled: boolean
}

// Splits uncovered ranges into week-sized slices ordered newest first.
export function buildWeekSlices(uncoveredRanges: BlockRange[], weekBlocks: number): BlockRange[] {
  const weekSlices: BlockRange[] = []
  for (const range of uncoveredRanges) {
    let sliceToBlock = range.toBlock
    while (sliceToBlock >= range.fromBlock) {
      const sliceFromBlock = Math.max(range.fromBlock, sliceToBlock - weekBlocks + 1)
      weekSlices.push({ fromBlock: sliceFromBlock, toBlock: sliceToBlock })
      sliceToBlock = sliceFromBlock - 1
    }
  }
  return weekSlices.sort((a, b) => b.toBlock - a.toBlock)
}

export async function scanSwapHistory(
  dependencies: HistoryScanDependencies,
): Promise<HistoryScanResult> {
  const { headBlock, blockTimeSeconds, lookbackDays, fetchSwaps, isCancelled, onProgress } =
    dependencies
  let cache = dependencies.cache

  const lookbackWindow: BlockRange = {
    fromBlock: Math.max(0, headBlock - daysToBlocks(lookbackDays, blockTimeSeconds)),
    toBlock: headBlock,
  }
  const lastConfirmedBlock = headBlock - CONFIRMATION_DEPTH_BLOCKS
  const weekBlocks = daysToBlocks(WEEK_DAYS, blockTimeSeconds)
  const weekSlices = buildWeekSlices(
    findUncoveredRanges(cache.coverage, lookbackWindow),
    weekBlocks,
  )

  // The chunk size is learned once and kept for the rest of the scan.
  let chunkBlocks = INITIAL_CHUNK_BLOCKS
  let consecutiveFailuresAtMinChunk = 0

  for (let sliceIndex = 0; sliceIndex < weekSlices.length; sliceIndex++) {
    const weekSlice = weekSlices[sliceIndex]
    let nextToBlock = weekSlice.toBlock

    while (nextToBlock >= weekSlice.fromBlock) {
      if (isCancelled()) return { cache, incomplete: false, cancelled: true }

      const chunkRange: BlockRange = {
        fromBlock: Math.max(weekSlice.fromBlock, nextToBlock - chunkBlocks + 1),
        toBlock: nextToBlock,
      }

      let foundSwaps: CachedSwap[]
      try {
        foundSwaps = await fetchSwaps(chunkRange)
      } catch (error) {
        if (isCancelled()) return { cache, incomplete: false, cancelled: true }
        if (chunkBlocks > MIN_CHUNK_BLOCKS) {
          // Likely a range-size limit: retry the same range with a smaller chunk.
          chunkBlocks = Math.max(MIN_CHUNK_BLOCKS, Math.floor(chunkBlocks / 2))
          continue
        }
        consecutiveFailuresAtMinChunk += 1
        console.error('[GoodReserveWidget] history chunk failed', chunkRange, error)
        if (consecutiveFailuresAtMinChunk >= MAX_CONSECUTIVE_FAILURES_AT_MIN_CHUNK) {
          return { cache, incomplete: true, cancelled: false }
        }
        continue
      }
      consecutiveFailuresAtMinChunk = 0

      // Record the chunk as scanned even when it is empty: that is the "checked, nothing here" cursor.
      const confirmedChunkRange: BlockRange = {
        fromBlock: chunkRange.fromBlock,
        toBlock: Math.min(chunkRange.toBlock, lastConfirmedBlock),
      }
      // The fetch is authoritative for its range: a cached swap that is no longer returned
      // (for example after a chain reorganization) is dropped instead of kept forever.
      const cachedSwapsOutsideChunk = cache.swaps.filter(
        (swap) => swap.blockNumber < chunkRange.fromBlock || swap.blockNumber > chunkRange.toBlock,
      )
      cache = {
        ...cache,
        swaps: mergeSwaps(cachedSwapsOutsideChunk, foundSwaps),
        coverage:
          confirmedChunkRange.fromBlock <= confirmedChunkRange.toBlock
            ? addCoverage(cache.coverage, confirmedChunkRange)
            : cache.coverage,
      }
      nextToBlock = chunkRange.fromBlock - 1
      onProgress({
        scannedRange: chunkRange,
        cache,
        remainingWeeks:
          weekSlices.length - sliceIndex - (nextToBlock < weekSlice.fromBlock ? 1 : 0),
        newestWeekDone: sliceIndex > 0 || nextToBlock < weekSlice.fromBlock,
      })
    }
  }

  return { cache, incomplete: false, cancelled: false }
}
