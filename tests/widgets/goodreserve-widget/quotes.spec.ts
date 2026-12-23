/**
 * quotes.spec.ts — mocked-RPC Playwright coverage for the live GoodReserve adapter.
 *
 * Runs the Interactive story (real adapter + real @goodsdks/good-reserve SDK) against a
 * deterministic JSON-RPC mock (see mockReserveRpc.ts), so no live network is needed.
 *
 * Covers:
 *   1. Quotes and fee data for Celo and XDC in both `production` and `development`,
 *      including which contract set was queried (each pair has its own rate/exit fee).
 *   2. Stale-quote protection: input / direction / slippage / network changes clear the
 *      shown quote, Review stays disabled until the quote for the current input lands,
 *      and delayed responses from superseded requests are ignored.
 *
 * Running:
 *   pnpm test:demo tests/widgets/goodreserve-widget/quotes.spec.ts
 */
import { expect, test, type Page } from '@playwright/test'
import {
  RESERVE_MOCK_CONFIGS,
  installReserveRpcMock,
  toBaseUnits,
  type ReserveEnvironmentName,
  type ReserveMockConfig,
  type ReserveRpcMock,
} from './mockReserveRpc'

const INTERACTIVE_STORY_ID = 'widgets-goodreservewidget-showcase--interactive'
const CELO_CHAIN_ID = 42220
const XDC_CHAIN_ID = 50
const FUSE_CHAIN_ID = 122
const DEBOUNCE_SETTLE_MS = 600

// The first story load can include a cold Vite compile.
test.describe.configure({ timeout: 60_000 })

interface QuoteScenario {
  config: ReserveMockConfig
  /** Amount of stable token typed for the buy quote. */
  buyInput: string
  expectedGoodDollarOutput: string
  expectedPrice: string
  /** Buys never pay the exit contribution, so the widget reports it as not applicable. */
  expectedExitContribution: string
  expectedPriceImpact: string
  expectedMinimumReceived: string
}

// Expected values follow from the mock rates: output = input × gdPerStable, 0.1% default slippage.
const QUOTE_SCENARIOS: QuoteScenario[] = [
  {
    config: RESERVE_MOCK_CONFIGS['production-celo'],
    buyInput: '10',
    expectedGoodDollarOutput: '1,000.00',
    expectedPrice: '100.00000',
    expectedExitContribution: 'Not applicable',
    expectedPriceImpact: '25.00%',
    expectedMinimumReceived: '999.00',
  },
  {
    config: RESERVE_MOCK_CONFIGS['production-xdc'],
    buyInput: '10',
    expectedGoodDollarOutput: '200.00',
    expectedPrice: '20.00000',
    expectedExitContribution: 'Not applicable',
    expectedPriceImpact: 'N/A',
    expectedMinimumReceived: '199.80',
  },
  {
    config: RESERVE_MOCK_CONFIGS['development-celo'],
    buyInput: '10',
    expectedGoodDollarOutput: '500.00',
    expectedPrice: '50.00000',
    expectedExitContribution: 'Not applicable',
    expectedPriceImpact: 'N/A',
    expectedMinimumReceived: '499.50',
  },
  {
    config: RESERVE_MOCK_CONFIGS['development-xdc'],
    buyInput: '10',
    expectedGoodDollarOutput: '400.00',
    expectedPrice: '40.00000',
    expectedExitContribution: 'Not applicable',
    expectedPriceImpact: 'N/A',
    expectedMinimumReceived: '399.60',
  },
]

const walletChainIdFor = (config: ReserveMockConfig): number =>
  config.chain === 'celo' ? CELO_CHAIN_ID : XDC_CHAIN_ID

const networkLabelFor = (config: ReserveMockConfig): string =>
  config.chain === 'celo' ? 'CELO' : 'XDC'

async function openInteractiveStory(
  page: Page,
  environment: ReserveEnvironmentName,
  walletChainId: number,
): Promise<ReserveRpcMock> {
  const rpcMock = await installReserveRpcMock(page)
  await page.goto(
    `/iframe.html?id=${INTERACTIVE_STORY_ID}&viewMode=story&args=environment:${environment};walletChainId:${walletChainId}`,
    { waitUntil: 'load', timeout: 60_000 },
  )
  await page.getByTestId('GoodReserveWidget-interactive').first().waitFor({ timeout: 30_000 })
  return rpcMock
}

// Drives the Storybook control programmatically (same channel event the controls panel emits).
async function updateStoryArgs(page: Page, updatedArgs: Record<string, unknown>): Promise<void> {
  await page.evaluate(
    ({ storyId, args }) => {
      const channel = (
        window as unknown as {
          __STORYBOOK_ADDONS_CHANNEL__: { emit: (event: string, payload: unknown) => void }
        }
      ).__STORYBOOK_ADDONS_CHANNEL__
      channel.emit('updateStoryArgs', { storyId, updatedArgs: args })
    },
    { storyId: INTERACTIVE_STORY_ID, args: updatedArgs },
  )
}

async function waitForNetwork(page: Page, config: ReserveMockConfig): Promise<void> {
  await expect(page.getByText(`Swap G$ on ${networkLabelFor(config)}`)).toBeVisible({
    timeout: 20_000,
  })
  await expect(page.getByText('Enter Amount').or(page.getByText('Review Swap'))).toBeVisible({
    timeout: 20_000,
  })
}

async function typeAmount(page: Page, amount: string): Promise<void> {
  const input = page.locator('input').first()
  await input.click()
  await input.fill('')
  await input.pressSequentially(amount, { delay: 20 })
}

const primaryCta = (page: Page) => page.getByTestId('GoodReserveWidget-primary-cta')
const reviewSwapButton = (page: Page) => primaryCta(page).filter({ hasText: 'Review Swap' })

// The confirm dialog renders the same rows, so details are read from the main swap shell only.
const swapShell = (page: Page) => page.getByTestId('GoodReserveWidget-shell')

async function openTransactionDetails(page: Page): Promise<void> {
  const exitContributionLabel = swapShell(page).getByText('EXIT CONTRIBUTION')
  if (!(await exitContributionLabel.isVisible())) {
    await swapShell(page).getByText('Transaction Details').click()
  }
  await expect(exitContributionLabel).toBeVisible()
}

// Every contract the widget touched must belong to the expected chain/environment set.
function expectOnlyContractsOf(rpcMock: ReserveRpcMock, config: ReserveMockConfig): void {
  const expectedAddresses = [
    config.broker,
    config.exchangeProvider,
    config.goodDollar,
    config.stableToken,
  ].map((address) => address.toLowerCase())
  expect(rpcMock.calls.length).toBeGreaterThan(0)
  expect(
    rpcMock.calls.filter((call) => !expectedAddresses.includes(call.to.toLowerCase())),
  ).toEqual([])
  expect(rpcMock.unexpectedCalls).toEqual([])
}

test.describe('quotes and fee data per chain and environment', () => {
  for (const scenario of QUOTE_SCENARIOS) {
    const { config } = scenario

    test(`${config.chain} / ${config.environment}: buy quote, price and exit contribution`, async ({
      page,
    }) => {
      const rpcMock = await openInteractiveStory(page, config.environment, walletChainIdFor(config))
      await waitForNetwork(page, config)

      await typeAmount(page, scenario.buyInput)

      await expect(
        page
          .getByTestId('GoodReserveWidget-amount-card-to')
          .getByText(scenario.expectedGoodDollarOutput, { exact: true }),
      ).toBeVisible({
        timeout: 15_000,
      })
      await expect(reviewSwapButton(page)).toBeEnabled()

      await openTransactionDetails(page)
      await expect(
        swapShell(page).getByText(`1 ${config.stableSymbol} = ${scenario.expectedPrice} G$`, {
          exact: true,
        }),
      ).toBeVisible()
      await expect(
        swapShell(page).getByText(scenario.expectedExitContribution, { exact: true }),
      ).toBeVisible()
      await expect(
        swapShell(page).getByText(scenario.expectedPriceImpact, { exact: true }),
      ).toBeVisible()
      await expect(
        swapShell(page).getByText(`${scenario.expectedMinimumReceived} G$`, { exact: true }),
      ).toBeVisible()

      expectOnlyContractsOf(rpcMock, config)
    })
  }

  test('xdc / production: sell quote uses the production contract set', async ({ page }) => {
    const config = RESERVE_MOCK_CONFIGS['production-xdc']
    const rpcMock = await openInteractiveStory(page, config.environment, XDC_CHAIN_ID)
    await waitForNetwork(page, config)

    await page.getByTestId('GoodReserveWidget-swap-direction').click()
    await typeAmount(page, '400')

    // 400 G$ at 20 G$ per USDC → 20 USDC.
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('20.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    await openTransactionDetails(page)
    await expect(swapShell(page).getByText('1 G$ = 0.05000 USDC', { exact: true })).toBeVisible()
    await expect(swapShell(page).getByText('5.00%', { exact: true })).toBeVisible()
    // Sell price impact is measured against the spot price net of the 5% exit contribution.
    await expect(swapShell(page).getByText('78.95%', { exact: true })).toBeVisible()

    expectOnlyContractsOf(rpcMock, config)
  })

  test('xdc / development: sell quote uses the 6-decimal stable token', async ({ page }) => {
    const config = RESERVE_MOCK_CONFIGS['development-xdc']
    const rpcMock = await openInteractiveStory(page, config.environment, XDC_CHAIN_ID)
    await waitForNetwork(page, config)

    await page.getByTestId('GoodReserveWidget-swap-direction').click()
    await typeAmount(page, '400')

    // 400 G$ at 40 G$ per USDC → 10 USDC (a wrong 18-decimal read would not give this).
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('10.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    await openTransactionDetails(page)
    await expect(swapShell(page).getByText('1 G$ = 0.02500 USDC', { exact: true })).toBeVisible()
    await expect(swapShell(page).getByText('1.00%', { exact: true })).toBeVisible()
    await expect(swapShell(page).getByText('89.90%', { exact: true })).toBeVisible()

    expectOnlyContractsOf(rpcMock, config)
  })
})

test.describe('stale quote protection', () => {
  const celoProduction = RESERVE_MOCK_CONFIGS['production-celo']

  test('an expired confirmation only offers a re-quote and requires fresh review', async ({
    page,
  }, testInfo) => {
    const xdc = RESERVE_MOCK_CONFIGS['production-xdc']
    await page.setViewportSize({ width: 390, height: 844 })
    await page.clock.install()
    const rpcMock = await openInteractiveStory(page, 'production', XDC_CHAIN_ID)
    await waitForNetwork(page, xdc)
    await typeAmount(page, '10')
    await expect(reviewSwapButton(page)).toBeEnabled({ timeout: 15_000 })
    await reviewSwapButton(page).click()

    const dialog = page.getByTestId('GoodReserveWidget-confirm-dialog')
    const action = dialog.getByTestId('GoodReserveWidget-confirm-cta')
    await expect(action).toHaveText('Confirm Swap')
    await expect(dialog.getByText('200.00', { exact: true })).toBeVisible()

    await page.clock.fastForward(61_000)
    await expect(dialog.getByTestId('GoodReserveWidget-quote-expired')).toBeVisible()
    await expect(dialog.getByText('200.00', { exact: true })).toHaveCount(0)
    await expect(action).toHaveText('Refresh Quote')
    await expect(action).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: testInfo.outputPath('reserve-xdc-expired-confirmation.png') })

    const replacement = rpcMock.holdQuote('xdc', toBaseUnits(10n, xdc.stableDecimals))
    try {
      await action.click()
      await replacement.requested
      await expect(dialog).not.toBeInViewport()
      await expect(primaryCta(page)).toHaveText('Fetching Quote…')
      await expect(primaryCta(page)).toBeDisabled()
    } finally {
      await replacement.release()
    }

    await expect(page.locator('input').first()).toHaveValue('10')
    await expect(reviewSwapButton(page)).toBeEnabled()
    await reviewSwapButton(page).click()
    await expect(action).toHaveText('Confirm Swap')
    await expect(dialog.getByTestId('GoodReserveWidget-quote-expired')).toHaveCount(0)
    await expect(dialog.getByText('200.00', { exact: true })).toBeVisible()
  })

  test('changing the amount clears the previous quote and blocks Review until the new quote lands', async ({
    page,
  }) => {
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    const heldQuote = rpcMock.holdQuote('celo', toBaseUnits(11n, celoProduction.stableDecimals))
    await typeAmount(page, '11')

    // The 10-amount quote must disappear immediately, before the new one has landed.
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await expect(primaryCta(page)).toBeDisabled()

    await heldQuote.requested
    await expect(primaryCta(page)).toContainText('Fetching Quote')
    await expect(primaryCta(page)).toBeDisabled()

    await heldQuote.release()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,100.00', { exact: true }),
    ).toBeVisible()
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('an edit that sanitizes to the current amount preserves its quote', async ({ page }) => {
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    const input = page.locator('input').first()
    await input.fill('10x')

    await expect(input).toHaveValue('10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible()
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('pressing MAX again preserves the current quote', async ({ page }) => {
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await page.getByTestId('GoodReserveWidget-max').click()
    await expect(reviewSwapButton(page)).toBeEnabled({ timeout: 15_000 })

    const input = page.locator('input').first()
    const maxAmount = await input.inputValue()
    await page.getByTestId('GoodReserveWidget-max').click()

    await expect(input).toHaveValue(maxAmount)
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('a delayed response for an older amount never overwrites the newer quote', async ({
    page,
  }) => {
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    const slowQuote = rpcMock.holdQuote('celo', toBaseUnits(20n, celoProduction.stableDecimals))
    await typeAmount(page, '20')
    await slowQuote.requested

    // Type a different amount while the "20" request is still outstanding.
    await typeAmount(page, '30')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('3,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    // The late "20" response arrives now and must be ignored.
    await slowQuote.release()
    await page.waitForTimeout(DEBOUNCE_SETTLE_MS)
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('3,000.00', { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('2,000.00', { exact: true }),
    ).toHaveCount(0)
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('flipping the direction drops the quote and ignores a late response from the old direction', async ({
    page,
  }) => {
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    // The buy quote for 10 USDm is still in flight when the user flips to selling G$.
    const lateBuyQuote = rpcMock.holdQuote('celo', toBaseUnits(10n, celoProduction.stableDecimals))
    await typeAmount(page, '10')
    await lateBuyQuote.requested

    await page.getByTestId('GoodReserveWidget-swap-direction').click()
    await expect(primaryCta(page)).toBeDisabled()

    // Sell 20 G$ at 100 G$ per USDm → 0.2 USDm.
    await typeAmount(page, '20')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('0.20', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    await lateBuyQuote.release()
    await page.waitForTimeout(DEBOUNCE_SETTLE_MS)
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('0.20', { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('changing slippage clears the quote until it is re-fetched', async ({ page }) => {
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })

    const heldQuote = rpcMock.holdQuote('celo', toBaseUnits(10n, celoProduction.stableDecimals))
    await page.getByTestId('GoodReserveWidget-settings').click()
    await page
      .getByTestId('GoodReserveWidget-slippage-sheet')
      .getByText('1%', { exact: true })
      .click()
    // The drawer animates outside the default viewport, so close it with a dispatched click.
    await page
      .getByTestId('GoodReserveWidget-slippage-sheet')
      .getByText('Done')
      .dispatchEvent('click')

    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await expect(primaryCta(page)).toBeDisabled()

    await heldQuote.requested
    await heldQuote.release()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible()
    await openTransactionDetails(page)
    // 1% slippage on 1,000 G$ → 990 G$ minimum received.
    await expect(swapShell(page).getByText('990.00 G$', { exact: true })).toBeVisible()
  })

  test('selecting the active slippage preset preserves the current quote', async ({ page }) => {
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    const sheet = page.getByTestId('GoodReserveWidget-slippage-sheet')
    await page.getByTestId('GoodReserveWidget-settings').click()
    await sheet.getByText('0.1%', { exact: true }).click()
    await sheet.getByText('Done').dispatchEvent('click')

    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible()
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('switching network clears the quote and ignores the old network response', async ({
    page,
  }) => {
    const celoDevelopment = RESERVE_MOCK_CONFIGS['development-celo']
    const xdcDevelopment = RESERVE_MOCK_CONFIGS['development-xdc']
    const rpcMock = await openInteractiveStory(page, 'development', CELO_CHAIN_ID)
    await waitForNetwork(page, celoDevelopment)

    // Celo quote for 10 is held in flight while the wallet moves to XDC.
    const staleCeloQuote = rpcMock.holdQuote(
      'celo',
      toBaseUnits(10n, celoDevelopment.stableDecimals),
    )
    await typeAmount(page, '10')
    await staleCeloQuote.requested

    const celo = page.getByTestId('GoodReserveWidget-network-42220')
    const xdc = page.getByTestId('GoodReserveWidget-network-50')
    await expect(celo).toHaveAttribute('aria-pressed', 'true')
    await xdc.click()
    await waitForNetwork(page, xdcDevelopment)
    await expect(xdc).toHaveAttribute('aria-pressed', 'true')

    await expect(page.locator('input').first()).toHaveValue('')
    await typeAmount(page, '10')
    // The newly entered amount uses XDC (10 USDC × 40 = 400 G$), never the Celo rate.
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('400.00', { exact: true }),
    ).toBeVisible({ timeout: 20_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()

    // The late Celo response (500 G$) arrives after the switch and must be dropped.
    await staleCeloQuote.release()
    await page.waitForTimeout(DEBOUNCE_SETTLE_MS)
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('400.00', { exact: true }),
    ).toBeVisible()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('500.00', { exact: true }),
    ).toHaveCount(0)
    await expect(reviewSwapButton(page)).toBeEnabled()

    await celo.click()
    await waitForNetwork(page, celoDevelopment)
    await expect(celo).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('input').first()).toHaveValue('')
  })

  test('a network switch clears the amount and hides old balances until fresh reads return', async ({
    page,
  }) => {
    const celo = RESERVE_MOCK_CONFIGS['development-celo']
    const xdc = RESERVE_MOCK_CONFIGS['development-xdc']
    const rpcMock = await openInteractiveStory(page, 'development', CELO_CHAIN_ID)
    await waitForNetwork(page, celo)
    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('500.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    const stableBalance = page.getByText('Balance: 777.00', { exact: true })
    const gdBalance = page.getByText('Balance: 50,000.00', { exact: true })
    await expect(stableBalance).toBeVisible()
    await expect(gdBalance).toBeVisible()

    const pendingXdcBalances = rpcMock.holdBalances('xdc')
    await updateStoryArgs(page, { walletChainId: XDC_CHAIN_ID })
    try {
      await pendingXdcBalances.requested
      await expect(stableBalance).toHaveCount(0)
      await expect(gdBalance).toHaveCount(0)
      await expect(
        page.getByTestId('GoodReserveWidget-amount-card-to').getByText('500.00', { exact: true }),
      ).toHaveCount(0)
    } finally {
      await pendingXdcBalances.release()
    }

    await waitForNetwork(page, xdc)
    await expect(stableBalance).toBeVisible()
    await expect(gdBalance).toBeVisible()
    await expect(page.locator('input').first()).toHaveValue('')
    await expect(primaryCta(page)).toBeDisabled()
    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('400.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(reviewSwapButton(page)).toBeEnabled()
  })

  test('production: switching Celo to XDC re-quotes with the XDC production contracts', async ({
    page,
  }) => {
    const xdcProduction = RESERVE_MOCK_CONFIGS['production-xdc']
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })

    await updateStoryArgs(page, { walletChainId: XDC_CHAIN_ID })
    await waitForNetwork(page, xdcProduction)

    await typeAmount(page, '10')
    // 10 USDC × 20 = 200 G$ on XDC production; the Celo production quote must be gone.
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('200.00', { exact: true }),
    ).toBeVisible({ timeout: 20_000 })
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await expect(reviewSwapButton(page)).toBeEnabled()
    expect(rpcMock.unexpectedCalls).toEqual([])
  })

  test('switching to a network without reserve contracts clears the quote', async ({ page }) => {
    // Fuse is a chain the Storybook wallet can switch to but the reserve has no contracts on.
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })

    const callsBeforeSwitch = rpcMock.calls.length
    await updateStoryArgs(page, { walletChainId: FUSE_CHAIN_ID })

    await expect(primaryCta(page)).toContainText('Switch Network', { timeout: 20_000 })
    await expect(page.getByText('Balance: 777.00', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Balance: 50,000.00', { exact: true })).toHaveCount(0)
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await page.waitForTimeout(DEBOUNCE_SETTLE_MS)
    expect(rpcMock.calls).toHaveLength(callsBeforeSwitch)
  })

  test('a pending quote debounce cannot replace unsupported-chain state', async ({ page }) => {
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    const callsBeforeInput = rpcMock.calls.length
    await page.locator('input').first().fill('10')
    await updateStoryArgs(page, { walletChainId: FUSE_CHAIN_ID })

    await expect(primaryCta(page)).toContainText('Switch Network', { timeout: 20_000 })
    await page.waitForTimeout(DEBOUNCE_SETTLE_MS)
    await expect(primaryCta(page)).toContainText('Switch Network')
    await expect(primaryCta(page)).not.toContainText('Fetching Quote')
    expect(rpcMock.calls).toHaveLength(callsBeforeInput)
  })
})

const SCREENSHOT_DIR = 'tests/widgets/goodreserve-widget/test-results'
const slippageSheet = (page: Page) => page.getByTestId('GoodReserveWidget-slippage-sheet')

// The drawer animates outside the default viewport, so its buttons are pressed with a dispatched click.
async function pressSlippageDone(page: Page): Promise<void> {
  await slippageSheet(page).getByTestId('GoodReserveWidget-slippage-done').dispatchEvent('click')
}

test.describe('follow-up: header, direction switch, custom slippage and confirm details', () => {
  const celoProduction = RESERVE_MOCK_CONFIGS['production-celo']
  const xdcProduction = RESERVE_MOCK_CONFIGS['production-xdc']

  test('header names the section, the action and the network with the reserve intro', async ({
    page,
  }) => {
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await expect(page.getByTestId('GoodReserveWidget-section-name')).toHaveText(
      'GoodDollar Reserve',
    )
    await expect(page.getByTestId('GoodReserveWidget-intro')).toHaveText(
      'Buy and sell G$ through the GoodDollar Reserve',
    )
    await expect(page.getByText('Swap G$ on CELO')).toBeVisible()
  })

  test('the direction button is labelled, flips symbols and balances in one click and drops the quote', async ({
    page,
  }) => {
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)

    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Balance: 777.00', { exact: true })).toBeVisible()

    const directionButton = page.getByRole('button', { name: 'Switch buy and sell' })
    await expect(directionButton).toBeVisible()
    await directionButton.press('Enter')
    await expect(page.getByText('Balance: 50,000.00', { exact: true })).toBeVisible()
    await directionButton.press('Space')
    await expect(page.getByText('Balance: 777.00', { exact: true })).toBeVisible()
    await directionButton.click()

    // One click: G$ is now the paid token with its balance, and the buy quote is gone.
    await expect(page.getByText('Balance: 50,000.00', { exact: true })).toBeVisible()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await expect(primaryCta(page)).toBeDisabled()
    await expect(
      page.getByTestId('GoodReserveWidget-token-icon-in').locator('img'),
    ).toHaveAttribute('alt', 'G$')
    await expect(
      page.getByTestId('GoodReserveWidget-token-icon-out').locator('img'),
    ).toHaveAttribute('alt', 'USDm')
  })

  test('custom slippage accepts a validated value, refreshes the quote and updates minimum received', async ({
    page,
  }, testInfo) => {
    const rpcMock = await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)
    await typeAmount(page, '10')
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible({ timeout: 15_000 })

    await page.getByTestId('GoodReserveWidget-settings').click()
    const customInput = page.getByTestId('GoodReserveWidget-slippage-custom')

    await customInput.fill('50')
    await page.getByTestId('GoodReserveWidget-slippage-close').click()
    await page.getByTestId('GoodReserveWidget-settings').click()
    await expect(customInput).toHaveValue('')

    // Zero shows an error and cannot be applied.
    await customInput.fill('0')
    await expect(page.getByTestId('GoodReserveWidget-slippage-error')).toContainText(
      'greater than 0%',
    )
    await expect(page.getByTestId('GoodReserveWidget-slippage-done')).toBeDisabled()

    // Above 1 % is allowed with a frontrun warning.
    await customInput.fill('2')
    await expect(page.getByTestId('GoodReserveWidget-slippage-warning')).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath('reserve-custom-slippage.png') })
    await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-19-custom-slippage.png` })

    const refreshedQuote = rpcMock.holdQuote(
      'celo',
      toBaseUnits(10n, celoProduction.stableDecimals),
    )
    await pressSlippageDone(page)
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toHaveCount(0)
    await refreshedQuote.requested
    await refreshedQuote.release()
    await expect(
      page.getByTestId('GoodReserveWidget-amount-card-to').getByText('1,000.00', { exact: true }),
    ).toBeVisible()

    await openTransactionDetails(page)
    await expect(swapShell(page).getByText('2%', { exact: true })).toBeVisible()
    // 2% slippage on 1,000 G$ → 980 G$ minimum received.
    await expect(swapShell(page).getByText('980.00 G$', { exact: true })).toBeVisible()
  })

  test('short screens keep confirmation actions visible while details scroll', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 568 })
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)
    await typeAmount(page, '10')
    await reviewSwapButton(page).click()
    const dialog = page.getByTestId('GoodReserveWidget-confirm-dialog')
    const details = dialog.getByTestId('GoodReserveWidget-confirm-details')
    await expect(dialog.getByTestId('GoodReserveWidget-confirm-cta')).toBeInViewport({ ratio: 1 })
    await details.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    expect(await details.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    await expect(dialog.getByTestId('GoodReserveWidget-confirm-cta')).toBeInViewport({ ratio: 1 })
    await dialog.getByText('Cancel', { exact: true }).click()
  })

  test('buy confirmation shows estimate, separate floor, exit contribution not applicable and price impact', async ({
    page,
  }) => {
    await openInteractiveStory(page, 'production', CELO_CHAIN_ID)
    await waitForNetwork(page, celoProduction)
    await typeAmount(page, '10')
    await expect(reviewSwapButton(page)).toBeEnabled({ timeout: 15_000 })
    await reviewSwapButton(page).click()

    const dialog = page.getByTestId('GoodReserveWidget-confirm-dialog')
    await expect(dialog.getByText('Estimated receive', { exact: true })).toBeVisible()
    await expect(dialog.getByText('1,000.00', { exact: true })).toBeVisible()
    await expect(dialog.getByText('Minimum received', { exact: true })).toBeVisible()
    await expect(dialog.getByText('999.00 G$', { exact: true })).toBeVisible()
    await expect(dialog.getByText('Exit contribution', { exact: true })).toBeVisible()
    await expect(dialog.getByText('Not applicable', { exact: true })).toBeVisible()
    await expect(dialog.getByText('25.00%', { exact: true })).toBeVisible()
    await expect(dialog.getByTestId('GoodReserveWidget-confirm-exit-note')).toHaveCount(0)
  })

  test('sell confirmation shows the exit contribution as already included in the estimate', async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openInteractiveStory(page, 'production', XDC_CHAIN_ID)
    await waitForNetwork(page, xdcProduction)
    await page.getByTestId('GoodReserveWidget-swap-direction').click()
    await typeAmount(page, '400')
    await expect(reviewSwapButton(page)).toBeEnabled({ timeout: 15_000 })
    await reviewSwapButton(page).click()

    const dialog = page.getByTestId('GoodReserveWidget-confirm-dialog')
    // 400 G$ → 20 USDC estimate; 0.1% default slippage → 19.98 USDC floor.
    await expect(dialog.getByText('20.00', { exact: true })).toBeVisible()
    await expect(dialog.getByText('19.98 USDC', { exact: true })).toBeVisible()
    await expect(dialog.getByText('5.00%', { exact: true })).toBeVisible()
    await expect(dialog.getByTestId('GoodReserveWidget-confirm-exit-note')).toContainText(
      'already reflected',
    )
    await page.screenshot({ path: testInfo.outputPath('reserve-xdc-sell-confirm.png') })
    await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-20-sell-confirm-xdc.png` })
  })
})
