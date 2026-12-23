/**
 * activity-live.spec.ts — mocked-RPC Playwright coverage for the Activity tab of the live
 * GoodReserve adapter (real adapter + real viem fallback client + real scan and cache).
 *
 * The RPC mock serves broker `Swap` logs, enforces a maximum eth_getLogs block range like a
 * public RPC, and records every range the widget asks for, so these tests can verify:
 *   1. The newest week is read first and the scan goes back to the 30-day boundary.
 *   2. A range that is too wide is split instead of failing the whole scan.
 *   3. Found swaps and the "already checked" ranges are cached locally, so a reload lists the
 *      swaps again without re-reading the history, only the not-yet-confirmed tail.
 *
 * Running:
 *   pnpm test:demo tests/widgets/goodreserve-widget/activity-live.spec.ts
 */
import { expect, test, type Page } from '@playwright/test'
import {
  MOCK_HEAD_BLOCK,
  MOCK_MAX_LOG_RANGE_BLOCKS,
  RESERVE_MOCK_CONFIGS,
  installReserveRpcMock,
} from './mockReserveRpc'

const SCREENSHOT_DIR = 'tests/widgets/goodreserve-widget/test-results'
const INTERACTIVE_STORY_ID = 'widgets-goodreservewidget-showcase--interactive'
const CELO_BLOCKS_PER_DAY = 86_400
const LOOKBACK_DAYS = 30
// Blocks the widget treats as not yet final, so they are never recorded as "already checked".
const CONFIRMATION_DEPTH_BLOCKS = 20

// The scan walks a month of blocks in small ranges, so it needs more than the default timeout.
test.describe.configure({ timeout: 120_000 })

const celoProduction = RESERVE_MOCK_CONFIGS['production-celo']

async function openActivityTab(page: Page): Promise<void> {
  await page.goto(
    `/iframe.html?id=${INTERACTIVE_STORY_ID}&viewMode=story&args=environment:production;walletChainId:42220`,
    { waitUntil: 'load', timeout: 60_000 },
  )
  await page.getByTestId('GoodReserveWidget-interactive').first().waitFor({ timeout: 30_000 })
  await page.getByText('Activity', { exact: true }).click()
}

// The progress note reads "Checked back to <date>." once the whole window has been scanned, and
// "... Loading older swaps…" while back-filling.
async function waitForScanToFinish(page: Page): Promise<void> {
  const progress = page.getByTestId('GoodReserveWidget-history-progress')
  await expect(progress).toContainText('Checked back to', { timeout: 90_000 })
  await expect(progress).not.toContainText('Loading', { timeout: 90_000 })
}

test('activity tab scans the newest week first, splits too-wide ranges and caches the result', async ({
  page,
}) => {
  const rpcMock = await installReserveRpcMock(page)
  // Without Chainlist only the chain's default RPC (the mock) is used, keeping the run offline.
  await page.route('https://api.goldsky.com/**', (route) => route.abort())
  await page.route('https://chainlist.org/**', (route) => route.abort())
  rpcMock.setSwapLogs(celoProduction, [
    // About half an hour ago.
    {
      blockNumber: MOCK_HEAD_BLOCK - 2_000,
      direction: 'buy',
      amountInWhole: 25n,
      amountOutWhole: 2_500n,
      transactionHash: `0x${'a1'.repeat(32)}`,
    },
    // Ten days ago, outside the newest week.
    {
      blockNumber: MOCK_HEAD_BLOCK - 10 * CELO_BLOCKS_PER_DAY,
      direction: 'sell',
      amountInWhole: 400n,
      amountOutWhole: 4n,
      transactionHash: `0x${'b2'.repeat(32)}`,
    },
  ])

  await openActivityTab(page)

  const rows = page.getByTestId('GoodReserveWidget-history-row')
  await expect(rows).toHaveCount(2, { timeout: 60_000 })
  await waitForScanToFinish(page)
  // Newest swap first, with the time resolved from its block.
  await expect(rows.nth(0)).toContainText('25.00 USDm')
  await expect(rows.nth(0)).toContainText('Buy')
  await expect(rows.nth(1)).toContainText('400.00 G$')
  await expect(rows.nth(1)).toContainText('Sell')
  await expect(rows.nth(0)).not.toContainText('Time unavailable')
  await expect(page.getByTestId('GoodReserveWidget-history-lookback')).toContainText(
    `last ${LOOKBACK_DAYS} days`,
  )
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-38-activity-live.png` })

  const celoRequests = rpcMock.logRangeRequests.filter((request) => request.chain === 'celo')
  const acceptedRequests = celoRequests.filter((request) => !request.rejectedAsTooWide)

  // Newest week first: the very first range ends at the chain head.
  expect(celoRequests[0].toBlock).toBe(MOCK_HEAD_BLOCK)
  // The scan walks backwards, so every accepted range ends below the previous accepted one.
  for (let index = 1; index < acceptedRequests.length; index++) {
    expect(acceptedRequests[index].toBlock).toBeLessThan(acceptedRequests[index - 1].fromBlock + 1)
  }
  // The first attempt is wider than the RPC allows and is split, not abandoned.
  expect(celoRequests.some((request) => request.rejectedAsTooWide)).toBe(true)
  for (const request of acceptedRequests) {
    expect(request.toBlock - request.fromBlock + 1).toBeLessThanOrEqual(MOCK_MAX_LOG_RANGE_BLOCKS)
  }
  // The scan reaches the 30-day boundary and stops there.
  const oldestFromBlock = Math.min(...acceptedRequests.map((request) => request.fromBlock))
  const lookbackBoundaryBlock = MOCK_HEAD_BLOCK - LOOKBACK_DAYS * CELO_BLOCKS_PER_DAY
  expect(oldestFromBlock).toBeLessThanOrEqual(lookbackBoundaryBlock + MOCK_MAX_LOG_RANGE_BLOCKS)
  expect(oldestFromBlock).toBeGreaterThan(lookbackBoundaryBlock - 2 * MOCK_MAX_LOG_RANGE_BLOCKS)

  // A reload keeps the local cache: swaps are listed again and only the unconfirmed tail is read.
  const requestsBeforeReload = rpcMock.logRangeRequests.length
  await openActivityTab(page)
  await expect(rows).toHaveCount(2, { timeout: 60_000 })
  await waitForScanToFinish(page)
  const requestsAfterReload = rpcMock.logRangeRequests.slice(requestsBeforeReload)
  for (const request of requestsAfterReload) {
    expect(request.fromBlock).toBeGreaterThan(MOCK_HEAD_BLOCK - 2 * CONFIRMATION_DEPTH_BLOCKS)
  }
  expect(requestsAfterReload.length).toBeLessThanOrEqual(2)
})
