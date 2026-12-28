/**
 * states.spec.ts — Playwright tests for CitizenClaimWidget states.
 *
 * Tests use the CustodialLocalFixture story with a randomly-generated test wallet
 * (address: 0x329377cbeeF39f01b0Ea04B80465c9eB47D3ED1) that has no on-chain history,
 * with RPC reads mocked locally; the expected flow is loading → not_whitelisted.
 *
 * The error state is tested by intercepting and blocking all RPC network calls.
 *
 * Story URL:
 *   /iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--custodial-local-fixture&viewMode=story
 *
 * Browser flags required in CI/sandbox environments:
 *   --disable-web-security     : allows viem fetch calls from localhost to external HTTPS RPC
 *   --ignore-certificate-errors: allows Chromium to accept RPC endpoint TLS certs
 *
 * Note: these flags are set via the `launchOptions` in this project's playwright.config.ts
 * for the citizen-claim-widget project. For sandboxed environments, pass them via
 * PLAYWRIGHT_CHROMIUM_LAUNCH_OPTIONS or directly in a custom config.
 *
 * Running:
 *   pnpm storybook          (in one terminal)
 *   pnpm test:demo          (in another terminal)
 *
 * Artifact output:
 *   tests/widgets/citizen-claim-widget/test-results/                     (curated widget screenshot evidence)
 *   test-results/                                                        (Playwright traces/videos/attachments)
 */
import { test, expect, Page } from '@playwright/test'

const STORY_URL =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--custodial-local-fixture&viewMode=story'
const CLAIM_ALL_CONTRACT_STORY_URL =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--custodial-execution-claim-all-contract&viewMode=story'

/** Navigate directly to the story iframe (bypasses Storybook shell for speed). */
async function gotoStory(page: Page): Promise<void> {
  await page.goto(STORY_URL)
  await page.waitForLoadState('domcontentloaded')
}

/** Poll the page until any of the given strings appears in the body text. */
async function waitForText(
  page: Page,
  patterns: string[],
  timeoutMs = 40_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const text = await page.evaluate(() => document.body.innerText)
    for (const p of patterns) {
      if (text.includes(p)) return p
    }
    await page.waitForTimeout(1000)
  }
  return ''
}

// ─── loading state ────────────────────────────────────────────────────────────
test('CitizenClaimWidget shows loading spinner on mount', async ({ page }) => {
  // Route all RPC calls to hang (never respond, never abort).
  // This keeps the adapter in the `loading` state indefinitely, giving the Storybook
  // bundle time to fully mount even on a cold first run before we screenshot.
  await page.route('https://forno.celo.org/**', () => { /* hang — never fulfill */ })
  await page.route('https://rpc.fuse.io/**', () => { /* hang — never fulfill */ })
  await page.route('https://rpc.ankr.com/**', () => { /* hang — never fulfill */ })

  await gotoStory(page)

  // Poll until the widget container renders its daily-stats footer text.
  // "Today" / "G$" appear in the footer even during loading state (showing 0-values).
  // RPC calls are hanging so we will never transition out of loading.
  const matched = await waitForText(page, ['Today', 'claimers', 'GoodDollar'], 30_000)
  expect(matched, 'Widget must mount and render before screenshot').toBeTruthy()

  // The daily-stats footer renders even during loading
  const bodyText = await page.evaluate(() => document.body.innerText)
  // Loading is indicated by the absence of a CTA button (Verify / Claim / Retry)
  const hasSpinner = !bodyText.includes('Verify') && !bodyText.includes('Retry')
  expect(hasSpinner, 'Expected loading state before RPC resolves').toBe(true)
  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-01-loading.png',
    fullPage: true,
  })
})

// ─── not_whitelisted state ────────────────────────────────────────────────────
/**
 * Mock every chain read, including SDK fallback RPCs, so no live network is used.
 * The zero whitelisted root drives the real SDK/adapter to not_whitelisted.
 * Optionally hold the first Celo stats read, started before wallet discovery.
 */
async function mockFreshWalletRpc(page: Page, holdInitialStats = false) {
  type JsonRpcReq = { id: number; method: string; params?: [{ data?: string }] }
  const zeroWord = '0'.repeat(64)
  let releaseInitialStats!: () => void
  const initialStatsGate = new Promise<void>((resolve) => { releaseInitialStats = resolve })
  let initialStatsHeld = false

  await page.route('https://**/*', async (route, request) => {
    // All remote calls stay local, including unexpected SDK fallback endpoints.
    if (request.method() !== 'POST') return route.abort()
    const body = request.postDataJSON() as JsonRpcReq | JsonRpcReq[]
    const requests = Array.isArray(body) ? body : [body]
    if (requests.some((req) => req.method !== 'eth_call')) return route.abort()

    const isInitialStats = holdInitialStats && !initialStatsHeld &&
      new URL(request.url()).hostname === 'forno.celo.org' &&
      requests.some((req) => req.params?.[0]?.data === '0x069786ea')
    if (isInitialStats) {
      initialStatsHeld = true
      await initialStatsGate
    }

    const responses = requests.map((req) => ({
      jsonrpc: '2.0',
      id: req.id,
      // getDailyStats() returns two uint256s; getWhitelistedRoot(address) and
      // both checkEntitlement overloads return one ABI word. Seven claimers
      // marks completion of the held read in the rendered footer.
      result: req.params?.[0]?.data === '0x069786ea'
        ? '0x' + (isInitialStats ? '7'.padStart(64, '0') : zeroWord) + zeroWord
        : '0x' + zeroWord,
    }))
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify(Array.isArray(body) ? responses : responses[0]),
    })
  })

  return {
    releaseInitialStats,
    isInitialStatsHeld: () => initialStatsHeld,
  }
}

test('CitizenClaimWidget shows not_whitelisted for fresh wallet (mocked RPC)', async ({ page }) => {
  await mockFreshWalletRpc(page)
  await gotoStory(page)

  await expect(page.getByRole('button', { name: 'Verify', exact: true })).toBeVisible({
    timeout: 15_000,
  })
  await expect(page.getByText('Whitelisting Required', { exact: true })).toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-02-not-whitelisted.png',
    fullPage: true,
  })
})

test('CitizenClaimWidget keeps Verify after pre-connect stats finish', async ({ page }) => {
  const rpc = await mockFreshWalletRpc(page, true)
  await gotoStory(page)

  const verify = page.getByRole('button', { name: 'Verify', exact: true })
  await expect(verify).toBeVisible({ timeout: 15_000 })
  expect(rpc.isInitialStatsHeld(), 'Initial address-less refresh must still be pending').toBe(true)

  rpc.releaseInitialStats()
  // Wait for the held read to reach React, not an arbitrary sleep. The obsolete
  // address-less refresh must not replace the connected wallet's Verify CTA.
  await expect(page.getByText('7', { exact: true })).toBeVisible()
  await expect(verify).toBeVisible()
  await expect(page.getByText('Connect your wallet to claim daily G$', { exact: true })).toBeHidden()

  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-06-not-whitelisted-after-stats.png',
    fullPage: true,
  })
})

// ─── error state (RPC blocked) ────────────────────────────────────────────────
test('CitizenClaimWidget shows error state when RPC is unreachable', async ({ page }) => {
  // Block all chain RPC endpoints to force the error state
  await page.route('https://forno.celo.org/**', (route) => route.abort())
  await page.route('https://rpc.fuse.io/**', (route) => route.abort())
  await page.route('https://rpc.ankr.com/**', (route) => route.abort())

  await gotoStory(page)

  // Wait for the adapter to surface the error and render the Retry button
  const matched = await waitForText(page, ['Retry'], 20_000)
  expect(matched, 'Expected error state with Retry button').toBe('Retry')

  const bodyText = await page.evaluate(() => document.body.innerText)
  expect(bodyText).toContain('Retry')

  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-03-error.png',
    fullPage: true,
  })
})

// ─── error → retry ────────────────────────────────────────────────────────────
test('CitizenClaimWidget Retry button re-triggers the adapter', async ({ page }) => {
  // Start with unreachable RPCs, then recover using the same local fresh-wallet mock.
  await page.route('https://**/*', (route) => route.abort())

  await gotoStory(page)
  await waitForText(page, ['Retry'], 20_000)

  // The most recently registered route takes precedence over the abort handler.
  await mockFreshWalletRpc(page)
  const retryBtn = page.locator('text=Retry')
  await expect(retryBtn).toBeVisible()
  await retryBtn.click()

  await expect(page.getByRole('button', { name: 'Verify', exact: true })).toBeVisible({
    timeout: 15_000,
  })
  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-04-retry-clicked.png',
    fullPage: true,
  })
})

test('CitizenClaimWidget claimExecution claimAll reports per-chain success and failure', async ({
  page,
}) => {
  await page.goto(CLAIM_ALL_CONTRACT_STORY_URL)
  await page.waitForLoadState('domcontentloaded')

  const runButton = page.getByRole('button', { name: 'Run claimAll' })
  await expect(runButton).toBeVisible()
  await runButton.click()

  const celoResult = page.getByTestId('CitizenClaimWidget-custodial-claim-all-42220')
  const fuseResult = page.getByTestId('CitizenClaimWidget-custodial-claim-all-122')
  const duration = page.getByTestId('CitizenClaimWidget-custodial-claim-all-duration')

  await expect(celoResult).toHaveText('chain 42220: fulfilled - ok', { timeout: 20_000 })
  await expect(fuseResult).toContainText('chain 122: rejected', { timeout: 20_000 })
  await expect(fuseResult).toContainText('Simulated Fuse claim failure', { timeout: 20_000 })
  await expect(duration).toContainText('duration:', { timeout: 20_000 })

  const measuredDurationText = await duration.textContent()
  expect(measuredDurationText).toBeTruthy()
  const durationMatch = measuredDurationText?.match(/[\d.]+/)
  expect(durationMatch).toBeTruthy()
  const measuredDuration = Number(durationMatch?.[0])
  expect(Number.isFinite(measuredDuration)).toBe(true)
  expect(measuredDuration).toBeLessThan(10_000)

  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-05-custodial-claim-all-contract.png',
    fullPage: true,
  })
})

const MOCK_WIDGET_WITH_NEXT_TASK_STORY =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-with-next-task&viewMode=story'
const MOCK_WIDGET_PARTIAL_SUCCESS_STORY =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-partial-success-with-next-task&viewMode=story'
const MOCK_WIDGET_SINGLE_CHAIN_STORY =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-single-chain-with-next-task&viewMode=story'
const MOCK_WIDGET_SINGLE_CLAIM_FALLBACK_STORY =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-single-claim-fallback-with-next-task&viewMode=story'
const MOCK_WIDGET_ALL_FAILS_STORY =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-all-fails-with-next-task&viewMode=story'
const MOCK_WIDGET_WITHOUT_NEXT_TASK_STORY =
  '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-without-next-task&viewMode=story'

test('CitizenClaimWidget real flow: drawer opens after multi-chain claim with all chains succeeding, CTA navigates and closes drawer', async ({
  page,
}) => {
  await page.goto(MOCK_WIDGET_WITH_NEXT_TASK_STORY)
  await page.waitForLoadState('domcontentloaded')

  // Find and click the Claim button in the widget
  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible({ timeout: 15_000 })
  await claimButton.click()

  // Verify the NextTaskModal drawer opens after claim
  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Stake your G$ and earn')).toBeVisible()
  // Closed sheets remain mounted, so visibility alone can capture the claim-in-progress
  // screen. Wait for the actual drawer and actions to enter the viewport and settle.
  const cta = page.getByRole('button', { name: 'Explore staking' })
  await expect(drawerHeadline).toBeInViewport({ ratio: 1, timeout: 20_000 })
  await expect(cta).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Skip for now' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Close', exact: true }).scrollIntoViewIfNeeded()
  // Let transient success toasts clear so they do not obscure the curated drawer evidence.
  await expect(page.getByText('Claim succeeded on Celo', { exact: true })).not.toBeVisible()
  await expect(page.getByText('Claim succeeded on Fuse', { exact: true })).not.toBeVisible()

  await page.screenshot({
    path: 'tests/widgets/citizen-claim-widget/test-results/ccw-06-next-task-drawer-open.png',
  })

  // Press the CTA and verify the host-side callback receives the target and drawer closes
  await expect(cta).toBeVisible()
  await cta.scrollIntoViewIfNeeded()
  await cta.click()

  await expect(page.locator('body')).toHaveAttribute('data-next-task-navigated', 'https://gooddollar.org/stake')
  await expect(page.locator('body')).toHaveAttribute('data-next-task-last-event', 'clicked:https://gooddollar.org/stake')
  await expect(drawerHeadline).not.toBeInViewport()
})

test('CitizenClaimWidget mock claim opens the GoodBuilders Season 5 voting invitation', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(
    '/iframe.html?id=qa-citizenclaimwidget-runtime-fixtures--mock-claim-execution-with-good-builders-season-5-vote&viewMode=story',
  )
  await page.getByRole('button', { name: 'Claim', exact: true }).click({ timeout: 20_000 })

  const title = page.getByText('Vote for GoodBuilders projects', { exact: true })
  const vote = page.getByRole('button', { name: 'Explore & vote' })
  await expect(title).toBeInViewport({ ratio: 1, timeout: 20_000 })
  await expect(page.getByText('GOODBUILDERS · SEASON 5', { exact: true })).toBeInViewport({ ratio: 1 })
  await expect(vote).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Skip for now' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByText('Claim succeeded on Celo', { exact: true })).not.toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('goodbuilders-season-5-next-task-mobile.png') })

  const storyUrl = page.url()
  await vote.click()
  await expect(page.locator('body')).toHaveAttribute('data-next-task-navigated', 'https://ubi.gd/4eXzuUh')
  await expect(page).toHaveURL(storyUrl)
  await expect(title).not.toBeInViewport()
})

test('CitizenClaimWidget real flow: drawer opens after multi-chain claim with partial success (at least one success)', async ({
  page,
}) => {
  await page.goto(MOCK_WIDGET_PARTIAL_SUCCESS_STORY)
  await page.waitForLoadState('domcontentloaded')

  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible({ timeout: 15_000 })
  await claimButton.click()

  // In partial success (Celo succeeds, Fuse fails), drawer must still open
  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Stake your G$ and earn')).toBeVisible()

  // Press the CTA and verify the host-side callback receives the target and drawer closes
  const cta = page.getByRole('button', { name: 'Explore staking' })
  await expect(cta).toBeVisible()
  await cta.scrollIntoViewIfNeeded()
  await cta.click()

  await expect(page.locator('body')).toHaveAttribute('data-next-task-navigated', 'https://gooddollar.org/stake')
  await expect(drawerHeadline).not.toBeInViewport()
})

test('CitizenClaimWidget real flow: drawer dismiss via Skip link closes drawer without navigating', async ({
  page,
}) => {
  await page.goto(MOCK_WIDGET_WITH_NEXT_TASK_STORY)
  await page.waitForLoadState('domcontentloaded')

  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible({ timeout: 15_000 })
  await claimButton.click()

  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).toBeVisible({ timeout: 20_000 })

  const skipButton = page.getByRole('button', { name: 'Skip for now' })
  await expect(skipButton).toBeVisible()
  await skipButton.scrollIntoViewIfNeeded()
  await skipButton.click()

  await expect(drawerHeadline).not.toBeInViewport()
  const navigated = await page.evaluate(() => document.body.dataset.nextTaskNavigated)
  expect(navigated).toBeUndefined()
  await expect(page.locator('body')).toHaveAttribute('data-next-task-last-event', 'dismissed:skip-link')
})

test('CitizenClaimWidget real flow: drawer opens after single-chain claim success', async ({
  page,
}) => {
  await page.goto(MOCK_WIDGET_SINGLE_CHAIN_STORY)
  await page.waitForLoadState('domcontentloaded')

  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible({ timeout: 15_000 })
  await claimButton.click()

  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).toBeVisible({ timeout: 15_000 })

  const closeButton = page.getByRole('button', { name: 'Close' })
  await closeButton.click()
  await expect(drawerHeadline).not.toBeInViewport()
})

test('CitizenClaimWidget real flow: single-claim fallback runs and opens drawer when claimablesByChain is empty', async ({
  page,
}) => {
  // Abort fallback RPCs so findAltEntitlement settles immediately with no alt-chain claimables.
  await page.route('https://forno.celo.org/**', (route) => route.abort())
  await page.route('https://rpc.fuse.io/**', (route) => route.abort())
  await page.route('https://fuse-rpc.gateway.pokt.network/**', (route) => route.abort())
  await page.route('https://rpc.ankr.com/**', (route) => route.abort())

  await page.goto(MOCK_WIDGET_SINGLE_CLAIM_FALLBACK_STORY)
  await page.waitForLoadState('domcontentloaded')

  await expect(page.getByText('Ready to claim')).toBeVisible({ timeout: 15_000 })
  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible()
  await expect(claimButton).toBeEnabled()

  // claimablesByChain is empty, so ClaimChainBreakdown ("Celo" inside the card) is absent:
  // only the WidgetTabs network badge renders exact "Celo", proving claimPlan.length === 0.
  await expect(page.getByText('Celo', { exact: true })).toHaveCount(1)
  await expect(page.getByTestId('CitizenClaimWidget-custodial-claim-all-42220')).toHaveCount(0)
  await expect(page.getByTestId('CitizenClaimWidget-custodial-claim-all-122')).toHaveCount(0)

  await claimButton.click()

  // Single-claim fallback emits single-chain success toast and opens NextTaskModal.
  await expect(page.getByText('Claim succeeded on Celo')).toBeVisible({ timeout: 20_000 })
  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Stake your G$ and earn')).toBeVisible()

  // ClaimChainBreakdown stays absent after claim completion as well.
  await expect(page.getByText('Celo', { exact: true })).toHaveCount(1)
  await expect(page.getByTestId('CitizenClaimWidget-custodial-claim-all-42220')).toHaveCount(0)

  const cta = page.getByRole('button', { name: 'Explore staking' })
  await expect(cta).toBeVisible()
  await cta.scrollIntoViewIfNeeded()
  await cta.click()

  await expect(page.locator('body')).toHaveAttribute('data-next-task-navigated', 'https://gooddollar.org/stake')
  await expect(drawerHeadline).not.toBeInViewport()
})

test('CitizenClaimWidget real flow: drawer does NOT open when every claim fails', async ({
  page,
}) => {
  await page.goto(MOCK_WIDGET_ALL_FAILS_STORY)
  await page.waitForLoadState('domcontentloaded')

  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible({ timeout: 15_000 })
  await claimButton.click()

  // Wait for claim failure outcome to be reported and execution to settle
  await expect(page.getByText('Claim failed on Celo')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Claim failed on Fuse')).toBeVisible({ timeout: 20_000 })
  await expect(claimButton).toBeEnabled({ timeout: 20_000 })

  // Assert the drawer headline did not open
  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).not.toBeInViewport()
})

test('CitizenClaimWidget real flow: drawer does NOT open when nextTaskContent is absent', async ({
  page,
}) => {
  await page.goto(MOCK_WIDGET_WITHOUT_NEXT_TASK_STORY)
  await page.waitForLoadState('domcontentloaded')

  const claimButton = page.getByRole('button', { name: /Claim/i })
  await expect(claimButton).toBeVisible({ timeout: 15_000 })
  await claimButton.click()

  // Wait for claim success outcome to be reported, proving the claim succeeded
  await expect(page.getByText('Claim succeeded on Celo')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Claim succeeded on Fuse')).toBeVisible({ timeout: 20_000 })

  // Assert the drawer was not opened despite success
  const drawerHeadline = page.getByText('One good next step')
  await expect(drawerHeadline).toHaveCount(0)
})

// ─── News tab (opt-in via `newsFeed`) ─────────────────────────────────────────
// Stories: QA/CitizenClaimWidget/News Tab. They use the mocked claim execution (no RPC) and the
// in-page fixture feed from examples/storybook/src/fixtures/newsFeedFixtures.ts, which logs each
// feed request on `window.__newsFeedRequests`.
const NEWS_SHOTS = 'tests/widgets/citizen-claim-widget/test-results'
const newsStory = (name: string) =>
  `/iframe.html?id=qa-citizenclaimwidget-news-tab--${name}&viewMode=story`

test.describe('CitizenClaimWidget News tab', () => {
  test.use({ locale: 'en-US', timezoneId: 'UTC', viewport: { width: 600, height: 1100 } })

  async function openStory(page: Page, name: string): Promise<void> {
    await page.goto(newsStory(name))
    await page.waitForLoadState('domcontentloaded')
  }

  async function feedRequests(page: Page): Promise<Array<{ path: string; page: string | null }>> {
    return page.evaluate(
      () =>
        (window as unknown as { __newsFeedRequests?: Array<{ path: string; page: string | null }> })
          .__newsFeedRequests ?? [],
    )
  }

  const newsTab = (page: Page) => page.getByText('News', { exact: true })
  const claimTab = (page: Page) => page.getByText('Claim', { exact: true })
  const claimButton = (page: Page) => page.getByRole('button', { name: /Claim/i })

  async function claimAndExpectSuccess(page: Page): Promise<void> {
    await expect(claimButton(page)).toBeVisible({ timeout: 15_000 })
    await claimButton(page).click()
    await expect(page.getByText('Claim succeeded on Celo')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByText('Claim succeeded on Fuse')).toBeVisible({ timeout: 20_000 })
  }

  test('feed off by default: no News tab, no placeholder, no feed request', async ({ page }) => {
    await openStory(page, 'news-off')
    await expect(claimButton(page)).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Invite Rewards', { exact: true })).toBeVisible()
    await expect(newsTab(page)).toHaveCount(0)
    expect(await feedRequests(page)).toHaveLength(0)
  })

  test('feed off: initialTab "news-feed" falls back to the Claim tab', async ({ page }) => {
    await openStory(page, 'news-off-initial-tab-fallback')
    await expect(claimButton(page)).toBeVisible({ timeout: 15_000 })
    await expect(newsTab(page)).toHaveCount(0)
    expect(await feedRequests(page)).toHaveLength(0)
  })

  test('invalid newsFeed config hides the News tab and makes no request', async ({ page }) => {
    const warnings: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'warning') warnings.push(message.text())
    })
    await openStory(page, 'news-invalid-config')
    await expect(claimButton(page)).toBeVisible({ timeout: 15_000 })
    await expect(newsTab(page)).toHaveCount(0)
    expect(await feedRequests(page)).toHaveLength(0)
    expect(warnings.some((text) => text.includes('newsFeed is invalid'))).toBe(true)
  })

  test('feed on: opens on Claim, then loads the configured source when News is opened', async ({
    page,
  }) => {
    await openStory(page, 'news-enabled')
    await expect(claimButton(page)).toBeVisible({ timeout: 15_000 })
    await expect(newsTab(page)).toBeVisible()
    expect(await feedRequests(page)).toHaveLength(0)

    await newsTab(page).click()
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('NewsCard-0-title')).toHaveText(
      'Example headline 1 for a news item',
    )
    await expect(page.getByTestId('NewsCard-0-badge')).toHaveText('Publication')
    const log = await feedRequests(page)
    expect(log).toHaveLength(1)
    expect(log[0]).toMatchObject({ path: '/feeds/populated', page: '0' })
    await page.screenshot({
      path: `${NEWS_SHOTS}/ccw-news-01-populated-desktop.png`,
      fullPage: true,
    })

    await claimTab(page).click()
    await expect(claimButton(page)).toBeVisible()
  })

  test('News tab populated at mobile width', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 1100 })
    await openStory(page, 'news-tab-populated')
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
    await page.screenshot({
      path: `${NEWS_SHOTS}/ccw-news-02-populated-mobile.png`,
      fullPage: true,
    })
  })

  test('News tab renders in the Light theme with a visible, readable article link icon', async ({
    page,
  }) => {
    await page.goto(`${newsStory('news-tab-populated')}&args=theme:light`)
    await page.waitForLoadState('domcontentloaded')
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
    const card = page.getByTestId('NewsCard-0')
    await expect(card).toBeVisible()
    const colors = await page.evaluate(() => {
      const parse = (value: string): number[] =>
        (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number)
      const lum = ([r, g, b]: number[]) => {
        const f = (c: number) => {
          const s = c / 255
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
      }
      const link = document.querySelector('[data-testid="NewsCard-0-link"]') as HTMLElement
      const svg = link.querySelector('svg') as SVGElement
      const rect = svg.getBoundingClientRect()
      const stroke = parse(getComputedStyle(svg.querySelector('path') as SVGPathElement).stroke)
      let node: HTMLElement | null = link
      let bg = [0, 0, 0]
      while (node) {
        const value = getComputedStyle(node).backgroundColor
        if (value && !/rgba\(.*,\s*0\)$/.test(value) && value !== 'transparent') {
          bg = parse(value)
          break
        }
        node = node.parentElement
      }
      const [l1, l2] = [lum(stroke), lum(bg)].sort((a, b) => b - a)
      return {
        width: rect.width,
        height: rect.height,
        bgLum: lum(bg),
        contrast: (l1 + 0.05) / (l2 + 0.05),
      }
    })
    expect(colors.bgLum).toBeGreaterThan(0.5)
    expect(colors.width).toBeGreaterThan(0)
    expect(colors.height).toBeGreaterThan(0)
    expect(colors.contrast).toBeGreaterThanOrEqual(4.5)
    await expect(page.getByTestId('NewsCard-0-link')).toBeVisible()
    await expect(page.getByText('Read full article').first()).toBeVisible()
    await page.screenshot({ path: `${NEWS_SHOTS}/ccw-news-07-populated-light.png`, fullPage: true })
  })

  test('News tab long text, empty and unavailable states', async ({ page }) => {
    await openStory(page, 'news-tab-long-text')
    await expect(page.getByTestId('NewsCard-0-title')).toBeVisible({ timeout: 20_000 })
    await page.screenshot({ path: `${NEWS_SHOTS}/ccw-news-03-long-text.png`, fullPage: true })

    await openStory(page, 'news-tab-empty')
    await expect(page.getByText('No news yet')).toBeVisible({ timeout: 20_000 })
    await page.screenshot({ path: `${NEWS_SHOTS}/ccw-news-04-empty.png`, fullPage: true })

    await openStory(page, 'news-tab-unavailable')
    await expect(page.getByText('News is unavailable')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
    await page.screenshot({ path: `${NEWS_SHOTS}/ccw-news-05-unavailable.png`, fullPage: true })
  })

  test('News tab loading state shows skeleton cards', async ({ page }) => {
    await openStory(page, 'news-tab-loading')
    await expect(page.getByTestId('Newsfeed-loading')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-testid^="NewsCardSkeleton-"]')).toHaveCount(2)
    await page.screenshot({ path: `${NEWS_SHOTS}/ccw-news-06-loading.png`, fullPage: true })
  })

  // The widget has no root test id, so its edge is the closest ancestor that holds both the tab bar
  // and the content under test. Measuring against it (not the viewport) is what proves the inset.
  async function insetsFromWidgetEdge(
    page: Page,
    testId: string,
  ): Promise<{
    left: number
    right: number
    widgetWidth: number
    contentWidth: number
  }> {
    return page.evaluate((id) => {
      const content = document.querySelector(`[data-testid="${id}"]`) as HTMLElement
      const tab = Array.from(document.querySelectorAll('*')).find(
        (el) => el.children.length === 0 && el.textContent === 'Claim',
      ) as HTMLElement
      let root: HTMLElement | null = content
      while (root && !root.contains(tab)) root = root.parentElement
      const widget = (root as HTMLElement).getBoundingClientRect()
      const box = content.getBoundingClientRect()
      return {
        left: Math.round(box.left - widget.left),
        right: Math.round(widget.right - box.right),
        widgetWidth: Math.round(widget.width),
        contentWidth: Math.round(box.width),
      }
    }, testId)
  }

  for (const [label, width] of [
    ['desktop', 600],
    ['mobile', 375],
  ] as const) {
    test(`News tab content sits 16px inside the widget edge on every state at ${label} width`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 1100 })
      const states: Array<[string, string, string]> = [
        ['news-tab-populated', 'NewsCard-0', 'cards'],
        ['news-tab-loading', 'NewsCardSkeleton-0', 'loading'],
        ['news-tab-empty', 'NewsStateEmpty', 'empty'],
        ['news-tab-unavailable', 'NewsStateUnavailable', 'unavailable'],
      ]
      for (const [story, testId, name] of states) {
        await openStory(page, story)
        await expect(page.getByTestId(testId)).toBeVisible({ timeout: 20_000 })
        const insets = await insetsFromWidgetEdge(page, testId)
        expect(insets, `${name} at ${label}`).toMatchObject({ left: 16, right: 16 })
        expect(insets.contentWidth, `${name} at ${label}`).toBe(insets.widgetWidth - 32)
        if (width === 600) expect(insets.widgetWidth).toBe(480)
        if (name === 'cards' && width === 600) expect(insets.contentWidth).toBe(448)
      }
    })
  }

  test('an empty News result is not cached: returning to News loads the feed again', async ({
    page,
  }) => {
    await openStory(page, 'news-tab-empty-then-items')
    await expect(page.getByText('No news yet')).toBeVisible({ timeout: 20_000 })
    expect(await feedRequests(page)).toHaveLength(1)

    await claimTab(page).click()
    await expect(claimButton(page)).toBeVisible()
    await newsTab(page).click()
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-testid^="NewsCard-"][data-testid$="-title"]')).toHaveCount(3)
    await expect(page.getByText('No news yet')).toHaveCount(0)
    const log = await feedRequests(page)
    expect(log.map((r) => r.path)).toEqual(['/feeds/empty-then-items', '/feeds/empty-then-items'])
    await page.screenshot({
      path: `${NEWS_SHOTS}/ccw-news-08-empty-then-items.png`,
      fullPage: true,
    })

    await claimTab(page).click()
    await newsTab(page).click()
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible()
    expect(await feedRequests(page)).toHaveLength(2)
  })

  test('News item link calls onNewsItemClicked once per activation', async ({ page }) => {
    await page
      .context()
      .route('https://example.com/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html><body>article</body></html>',
        }),
      )
    await openStory(page, 'news-tab-populated')
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })

    const popupPromise = page.waitForEvent('popup')
    await page.getByTestId('NewsCard-0-link').click()
    await (await popupPromise).close()

    const body = page.locator('body')
    await expect(body).toHaveAttribute('data-news-item-click-count', '1')
    await expect(body).toHaveAttribute(
      'data-news-item-last-click',
      JSON.stringify({ id: 'fixture-1', url: 'https://example.com/articles/1' }),
    )
  })

  test('claim flow works with the feed on', async ({ page }) => {
    await openStory(page, 'news-enabled')
    await claimAndExpectSuccess(page)
  })

  test('claim flow works while the feed is loading', async ({ page }) => {
    await openStory(page, 'claim-while-news-loading')
    await newsTab(page).click()
    await expect(page.getByTestId('Newsfeed-loading')).toBeVisible({ timeout: 20_000 })
    await claimTab(page).click()
    await claimAndExpectSuccess(page)
  })

  test('claim flow works while the feed request fails', async ({ page }) => {
    await openStory(page, 'claim-while-news-unavailable')
    await newsTab(page).click()
    await expect(page.getByText('News is unavailable')).toBeVisible({ timeout: 20_000 })
    await claimTab(page).click()
    await claimAndExpectSuccess(page)
  })

  test('custom element: newsFeed property opts in and news-item-clicked carries the item', async ({
    page,
  }) => {
    await page
      .context()
      .route('https://example.com/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html><body>article</body></html>',
        }),
      )
    await openStory(page, 'custom-element')
    await expect(page.locator('gw-citizen-claim')).toHaveCount(1, { timeout: 20_000 })
    await expect(page.getByTestId('Newsfeed-list')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByTestId('NewsCard-0-title')).toHaveText(
      'Example headline 1 for a news item',
    )

    const popupPromise = page.waitForEvent('popup')
    await page.getByTestId('NewsCard-0-link').click()
    await (await popupPromise).close()

    const body = page.locator('body')
    await expect(body).toHaveAttribute('data-news-item-click-count', '1')
    await expect(body).toHaveAttribute(
      'data-news-item-last-click',
      JSON.stringify({ id: 'fixture-1', url: 'https://example.com/articles/1' }),
    )
  })
})
