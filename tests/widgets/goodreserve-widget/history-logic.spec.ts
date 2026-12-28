/**
 * history-logic.spec.ts — pure coverage for the Activity tab data layer: the local cache
 * (swaps + "already scanned" block ranges) and the newest-week-first scanner. All chain access
 * is a fake, so no browser or network is needed.
 *
 * Running:
 *   pnpm test:demo tests/widgets/goodreserve-widget/history-logic.spec.ts
 */
import { expect, test } from '@playwright/test'
import {
  MAX_CACHED_SWAPS,
  addCoverage,
  buildHistoryCacheKey,
  createEmptyHistoryCache,
  findContiguousCoverageFloor,
  findUncoveredRanges,
  loadHistoryCache,
  mergeSwaps,
  withIndexedSwap,
  saveHistoryCache,
  type BlockRange,
  type CachedSwap,
  type HistoryStorage,
} from '../../../packages/goodreserve-widget/src/historyCache'
import {
  CONFIRMATION_DEPTH_BLOCKS,
  INITIAL_CHUNK_BLOCKS,
  MIN_CHUNK_BLOCKS,
  buildWeekSlices,
  daysToBlocks,
  scanSwapHistory,
} from '../../../packages/goodreserve-widget/src/historyScan'

const CELO_BLOCK_TIME_SECONDS = 1
const HEAD_BLOCK = 10_000_000
const LOOKBACK_DAYS = 30

function createSwap(blockNumber: number, logIndex = 0): CachedSwap {
  return {
    hash: `0x${blockNumber.toString(16).padStart(64, '0')}`,
    logIndex,
    blockNumber,
    timestamp: 1_700_000_000,
    direction: 'buy',
    amountInRaw: '1000000000000000000',
    amountOutRaw: '4000000000000000000',
  }
}

function createMemoryStorage(): HistoryStorage & { entries: Map<string, string> } {
  const entries = new Map<string, string>()
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
  }
}

// Fake RPC: serves swaps placed at fixed blocks, rejects ranges above `maxRangeBlocks`, and
// records every requested range so tests can assert order and what was skipped.
function createFakeChain(swapBlocks: number[], maxRangeBlocks = Number.MAX_SAFE_INTEGER) {
  const requestedRanges: BlockRange[] = []
  return {
    requestedRanges,
    fetchSwaps: async (range: BlockRange): Promise<CachedSwap[]> => {
      if (range.toBlock - range.fromBlock + 1 > maxRangeBlocks) {
        throw new Error('query exceeds max block range')
      }
      requestedRanges.push(range)
      return swapBlocks
        .filter((block) => block >= range.fromBlock && block <= range.toBlock)
        .map((block) => createSwap(block))
    },
  }
}

async function runScan(
  chain: ReturnType<typeof createFakeChain>,
  cache = createEmptyHistoryCache(),
  isCancelled: () => boolean = () => false,
) {
  const progress: { swapCount: number; remainingWeeks: number; newestWeekDone: boolean }[] = []
  const result = await scanSwapHistory({
    headBlock: HEAD_BLOCK,
    blockTimeSeconds: CELO_BLOCK_TIME_SECONDS,
    lookbackDays: LOOKBACK_DAYS,
    cache,
    fetchSwaps: chain.fetchSwaps,
    isCancelled,
    onProgress: (step) =>
      progress.push({
        swapCount: step.cache.swaps.length,
        remainingWeeks: step.remainingWeeks,
        newestWeekDone: step.newestWeekDone,
      }),
  })
  return { result, progress }
}

test.describe('history cache', () => {
  test('coverage merges overlapping and touching ranges', () => {
    let coverage: BlockRange[] = []
    coverage = addCoverage(coverage, { fromBlock: 100, toBlock: 199 })
    coverage = addCoverage(coverage, { fromBlock: 300, toBlock: 399 })
    coverage = addCoverage(coverage, { fromBlock: 200, toBlock: 299 })
    expect(coverage).toEqual([{ fromBlock: 100, toBlock: 399 }])
  })

  test('uncovered ranges are the gaps inside the window', () => {
    const coverage: BlockRange[] = [
      { fromBlock: 120, toBlock: 149 },
      { fromBlock: 170, toBlock: 179 },
    ]
    expect(findUncoveredRanges(coverage, { fromBlock: 100, toBlock: 200 })).toEqual([
      { fromBlock: 100, toBlock: 119 },
      { fromBlock: 150, toBlock: 169 },
      { fromBlock: 180, toBlock: 200 },
    ])
  })

  test('contiguous coverage floor only counts the stretch that includes the newest block', () => {
    const coverage: BlockRange[] = [
      { fromBlock: 10, toBlock: 20 },
      { fromBlock: 50, toBlock: 90 },
    ]
    expect(findContiguousCoverageFloor(coverage, 90)).toBe(50)
    expect(findContiguousCoverageFloor(coverage, 95)).toBeNull()
  })

  test('mergeSwaps dedupes, sorts newest first and caps only persisted history', () => {
    const merged = mergeSwaps([createSwap(5), createSwap(9)], [createSwap(9), createSwap(7)])
    expect(merged.map((swap) => swap.blockNumber)).toEqual([9, 7, 5])

    const manySwaps = Array.from({ length: MAX_CACHED_SWAPS + 10 }, (_, index) => createSwap(index))
    const swaps = mergeSwaps([], manySwaps)
    expect(swaps).toHaveLength(manySwaps.length)
    const storage = createMemoryStorage()
    saveHistoryCache(storage, 'history', {
      ...createEmptyHistoryCache(),
      swaps,
      coverage: [{ fromBlock: 0, toBlock: MAX_CACHED_SWAPS + 9 }],
    })
    const { swaps: capped, coverage } = loadHistoryCache(storage, 'history')
    expect(coverage).toEqual([{ fromBlock: 10, toBlock: MAX_CACHED_SWAPS + 9 }])
    expect(capped).toHaveLength(MAX_CACHED_SWAPS)
    expect(capped[0].blockNumber).toBe(MAX_CACHED_SWAPS + 9)
  })

  test('cache round-trips per wallet and ignores corrupt or foreign-version payloads', () => {
    const storage = createMemoryStorage()
    const key = buildHistoryCacheKey(
      42220,
      'production',
      '0xABCDEF0000000000000000000000000000000001',
    )
    expect(key).toContain('0xabcdef0000000000000000000000000000000001')

    const cache = {
      ...createEmptyHistoryCache(),
      swaps: [createSwap(42)],
      coverage: [{ fromBlock: 1, toBlock: 100 }],
    }
    saveHistoryCache(storage, key, cache)
    expect(loadHistoryCache(storage, key)).toEqual(cache)

    storage.setItem(key, '{not json')
    expect(loadHistoryCache(storage, key)).toEqual(createEmptyHistoryCache())
    storage.setItem(key, JSON.stringify({ ...cache, version: 999 }))
    expect(loadHistoryCache(storage, key)).toEqual(createEmptyHistoryCache())
    expect(loadHistoryCache(null, key)).toEqual(createEmptyHistoryCache())
  })
})

test.describe('swap history scan', () => {
  test('week slices are ordered newest first', () => {
    const slices = buildWeekSlices([{ fromBlock: 0, toBlock: 99 }], 40)
    expect(slices).toEqual([
      { fromBlock: 60, toBlock: 99 },
      { fromBlock: 20, toBlock: 59 },
      { fromBlock: 0, toBlock: 19 },
    ])
  })

  test('scans the most recent week first, then back-fills older weeks', async () => {
    const weekBlocks = daysToBlocks(7, CELO_BLOCK_TIME_SECONDS)
    const newestSwapBlock = HEAD_BLOCK - 1_000
    const olderSwapBlock = HEAD_BLOCK - weekBlocks * 2 - 1_000
    const chain = createFakeChain([newestSwapBlock, olderSwapBlock])

    const { result, progress } = await runScan(chain)

    expect(result.incomplete).toBe(false)
    expect(result.cache.swaps.map((swap) => swap.blockNumber)).toEqual([
      newestSwapBlock,
      olderSwapBlock,
    ])
    // Requests walk strictly from newer to older blocks.
    const requestedToBlocks = chain.requestedRanges.map((range) => range.toBlock)
    expect(requestedToBlocks).toEqual([...requestedToBlocks].sort((a, b) => b - a))
    // The newest week is reported as done while older weeks are still pending.
    const firstDoneStep = progress.find((step) => step.newestWeekDone)
    expect(firstDoneStep?.remainingWeeks).toBeGreaterThan(0)
    expect(firstDoneStep?.swapCount).toBe(1)
    expect(progress[progress.length - 1].remainingWeeks).toBe(0)
  })

  test('only blocks inside the 30-day window are requested', async () => {
    const chain = createFakeChain([])
    await runScan(chain)
    const lowestRequestedBlock = Math.min(...chain.requestedRanges.map((range) => range.fromBlock))
    expect(lowestRequestedBlock).toBe(
      HEAD_BLOCK - daysToBlocks(LOOKBACK_DAYS, CELO_BLOCK_TIME_SECONDS),
    )
  })

  test('empty ranges are cached as coverage, so a second scan only reads the newest blocks', async () => {
    const firstChain = createFakeChain([])
    const { result: firstResult } = await runScan(firstChain)
    expect(firstResult.cache.swaps).toEqual([])
    expect(firstResult.cache.coverage).toHaveLength(1)
    expect(firstResult.cache.coverage[0].toBlock).toBe(HEAD_BLOCK - CONFIRMATION_DEPTH_BLOCKS)

    const secondChain = createFakeChain([])
    await runScan(secondChain, firstResult.cache)
    // Only the unconfirmed tail (last CONFIRMATION_DEPTH_BLOCKS blocks) is read again.
    expect(secondChain.requestedRanges).toEqual([
      { fromBlock: HEAD_BLOCK - CONFIRMATION_DEPTH_BLOCKS + 1, toBlock: HEAD_BLOCK },
    ])
  })

  test('older cached swaps stay listed and are not rescanned', async () => {
    const oldSwap = createSwap(HEAD_BLOCK - daysToBlocks(60, CELO_BLOCK_TIME_SECONDS))
    const cache = { ...createEmptyHistoryCache(), swaps: [oldSwap] }
    const chain = createFakeChain([])

    const { result } = await runScan(chain, cache)

    expect(result.cache.swaps.map((swap) => swap.blockNumber)).toEqual([oldSwap.blockNumber])
    expect(chain.requestedRanges.every((range) => range.fromBlock > oldSwap.blockNumber)).toBe(true)
  })

  test('halves the chunk size when the RPC rejects the range, never below the floor', async () => {
    const chain = createFakeChain([HEAD_BLOCK - 5_000], 1_000)
    const { result } = await runScan(chain)

    expect(result.incomplete).toBe(false)
    expect(result.cache.swaps).toHaveLength(1)
    const requestedSizes = chain.requestedRanges.map((range) => range.toBlock - range.fromBlock + 1)
    expect(Math.max(...requestedSizes)).toBeLessThanOrEqual(1_000)
    expect(INITIAL_CHUNK_BLOCKS).toBeGreaterThan(1_000)
    expect(MIN_CHUNK_BLOCKS).toBeLessThanOrEqual(1_000)
  })

  test('stops as incomplete and keeps found swaps when every RPC keeps failing', async () => {
    let scanned: BlockRange[] = []
    const candidate = createSwap(HEAD_BLOCK - 1)
    expect(withIndexedSwap([], scanned, candidate)).toEqual([candidate])
    let healthyRequestsLeft = 1
    const found = createSwap(HEAD_BLOCK - 100)
    const fetchSwaps = async (range: BlockRange): Promise<CachedSwap[]> => {
      if (healthyRequestsLeft-- > 0) return range.toBlock >= found.blockNumber ? [found] : []
      throw new Error('all RPCs failed')
    }
    const result = await scanSwapHistory({
      headBlock: HEAD_BLOCK,
      blockTimeSeconds: CELO_BLOCK_TIME_SECONDS,
      lookbackDays: LOOKBACK_DAYS,
      cache: createEmptyHistoryCache(),
      fetchSwaps,
      isCancelled: () => false,
      onProgress: ({ scannedRange }) => {
        scanned = addCoverage(scanned, scannedRange)
      },
    })

    expect(result.incomplete).toBe(true)
    // The provisional tail was checked, even though it must be read again on the next scan.
    expect(findContiguousCoverageFloor(result.cache.coverage, candidate.blockNumber)).toBeNull()
    expect(withIndexedSwap(result.cache.swaps, scanned, candidate)).toEqual([found])
    expect(result.cache.swaps.map((swap) => swap.blockNumber)).toEqual([found.blockNumber])
    // The failed range is not marked as scanned, so the next run retries it.
    const uncovered = findUncoveredRanges(result.cache.coverage, {
      fromBlock: HEAD_BLOCK - daysToBlocks(LOOKBACK_DAYS, CELO_BLOCK_TIME_SECONDS),
      toBlock: HEAD_BLOCK,
    })
    expect(uncovered.length).toBeGreaterThan(0)
  })

  test('cancelling stops the scan', async () => {
    const chain = createFakeChain([])
    const { result } = await runScan(chain, createEmptyHistoryCache(), () => true)
    expect(result.cancelled).toBe(true)
    expect(chain.requestedRanges).toEqual([])
  })
})
