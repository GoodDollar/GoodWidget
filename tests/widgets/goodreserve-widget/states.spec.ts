/**
 * states.spec.ts — Playwright coverage for the GoodReserveWidget Storybook states.
 *
 * The widget uses deterministic mockState fixtures, so these checks are CI-safe and
 * never require live reserve RPC behavior. Assertions target rendered text (Tamagui
 * does not reliably forward component testIDs to the DOM in the Storybook source
 * transform), which mirrors the citizen-claim-widget test approach.
 *
 * Each test also writes a committed screenshot under test-results/ as UI evidence.
 *
 * Running:
 *   pnpm storybook        (or let Playwright start it via webServer)
 *   pnpm test:demo tests/widgets/goodreserve-widget
 */
import { expect, test, type Page } from '@playwright/test'

const SCREENSHOT_DIR = 'tests/widgets/goodreserve-widget/test-results'

async function computedStyle(
  locator: ReturnType<Page['locator']>,
  property: string,
): Promise<string> {
  return locator.evaluate(
    (element, cssProperty) => window.getComputedStyle(element).getPropertyValue(cssProperty),
    property,
  )
}

// Navigate directly to the story iframe (bypasses the Storybook shell for speed
// and avoids first-load flakiness from the manager UI). Retries the initial
// navigation so a cold-starting Storybook dev server (vite compiling its first
// request) does not fail the run with ERR_CONNECTION_REFUSED.
async function gotoStory(page: Page, storyId: string): Promise<void> {
  const url = `/iframe.html?id=${storyId}&viewMode=story`
  let lastError: unknown
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 30_000 })
      lastError = undefined
      break
    } catch (err) {
      lastError = err
      await page.waitForTimeout(3000)
    }
  }
  if (lastError) throw lastError
  await page.waitForLoadState('networkidle')
  await page.getByTestId('GoodReserveWidget-root').first().waitFor({ timeout: 30_000 })
}

test('no-provider state renders the connect CTA', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--no-provider')
  await expect(page.getByText('Connect Wallet')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-01-no-provider.png` })
})

test('unsupported-chain state renders the switch-network CTA', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--unsupported-chain')
  await expect(page.getByText('Switch Network')).toBeVisible()
  await expect(page.getByText('Unsupported').first()).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-02-unsupported-chain.png` })
})

test('sdk-initializing state shows a connecting loader', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--sdk-initializing')
  await expect(page.getByText('Connecting to the reserve…')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-13-sdk-initializing.png` })
})

test('idle-buy state shows the Enter Amount CTA', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--idle-buy')
  await expect(page.getByText('Enter Amount')).toBeVisible()
  await expect(page.getByText('Swap G$ on CELO').first()).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-03-idle-buy.png` })
})

test('amount-editing state reflects the typed amount', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--amount-editing')
  await expect(page.locator('input').first()).toHaveValue('25')
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-14-amount-editing.png` })
})

test('quote-loading state shows the fetching-quote CTA', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--quote-loading')
  await expect(page.getByText('Fetching Quote…')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-15-quote-loading.png` })
})

test('quote-ready buy renders the quoted G$ output', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--quote-ready-buy')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('108.25', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Review Swap')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-04-quote-ready-buy.png` })
})

test('quote-ready light theme resolves a different semantic palette from dark', async ({
  page,
}) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--quote-ready-buy')

  const darkHeading = page.getByText('Swap G$ on CELO').first()
  const darkShell = page.getByTestId('GoodReserveWidget-shell').first()
  const darkAmountCard = page.getByTestId('GoodReserveWidget-amount-card-from').first()

  const darkHeadingColor = await computedStyle(darkHeading, 'color')
  const darkShellBackground = await computedStyle(darkShell, 'background-color')
  const darkAmountCardBackground = await computedStyle(darkAmountCard, 'background-color')

  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-17-quote-ready-buy-dark-theme.png` })

  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--quote-ready-buy-light-theme')

  const lightHeading = page.getByText('Swap G$ on CELO').first()
  const lightShell = page.getByTestId('GoodReserveWidget-shell').first()
  const lightAmountCard = page.getByTestId('GoodReserveWidget-amount-card-from').first()

  const lightHeadingColor = await computedStyle(lightHeading, 'color')
  const lightShellBackground = await computedStyle(lightShell, 'background-color')
  const lightAmountCardBackground = await computedStyle(lightAmountCard, 'background-color')

  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('108.25', { exact: true }),
  ).toBeVisible()
  await expect(page.getByText('Review Swap')).toBeVisible()
  await expect(lightHeadingColor).not.toBe(darkHeadingColor)
  await expect(lightShellBackground).not.toBe(darkShellBackground)
  await expect(lightAmountCardBackground).not.toBe(darkAmountCardBackground)

  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-18-quote-ready-buy-light-theme.png` })
})

test('quote-ready sell maps G$ into the from slot', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--quote-ready-sell')
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('8.9231', { exact: true }),
  ).toBeVisible()
  // Sell direction: the "from" balance is the G$ balance, not the stable balance.
  await expect(page.getByText('Balance: 300.123457', { exact: true })).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-05-quote-ready-sell.png` })
})

test('quote-ready on XDC renders the dynamic network label', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--quote-ready-xdc')
  await expect(page.getByText('Swap G$ on XDC').first()).toBeVisible()
  await expect(
    page.getByTestId('GoodReserveWidget-amount-card-to').getByText('216.50', { exact: true }),
  ).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-06-quote-ready-xdc.png` })
})

test('insufficient-balance state warns and disables the CTA', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--insufficient-balance')
  await expect(page.getByText(/exceeds your available/i)).toBeVisible()
  await expect(page.getByText('Insufficient Balance')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-07-insufficient-balance.png` })
})

test('slippage selection sheet exposes tolerance options', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--slippage-selection')
  await expect(page.getByText('0.5%', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Done')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-08-slippage-selection.png` })
})

test('confirm dialog renders as a bottom-sheet with a press-to-confirm button', async ({
  page,
}) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--confirm-dialog')
  await expect(page.getByText('Confirm Swap').first()).toBeVisible()
  // The quote is shown as the estimate; the floor stays a separate row.
  await expect(page.getByText('Estimated receive', { exact: true })).toBeVisible()
  await expect(page.getByText('Minimum received', { exact: true })).toBeVisible()
  await expect(page.getByText('Exit contribution', { exact: true })).toBeVisible()
  await expect(page.getByText('Not applicable', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Price impact', { exact: true })).toBeVisible()
  await expect(page.getByText('Max Slippage')).toBeVisible()
  // Confirmation is a simple button (slide-to-confirm in Figma is simplified).
  await expect(page.getByText('Confirm Swap').last()).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-09-confirm-dialog.png` })
})

test('swap-pending state shows the swapping CTA', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--swap-pending')
  await expect(page.getByText('Swapping…')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-10-swap-pending.png` })
})

test('swap-success state shows the received amount, not the wallet balance', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--swap-success')
  await expect(page.getByText('Swap Successful')).toBeVisible()
  await expect(page.getByText('Final amount received')).toBeVisible()
  // The fixture's lastSwapOutput is 10,230.46 while the wallet balance is 12,500;
  // the success card must show the amount received from the swap.
  await expect(page.getByText('10,230.46 G$', { exact: true })).toBeVisible()
  await expect(page.getByText('Do another swap')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-11-swap-success.png` })
})

test('swap-error state surfaces the mapped reserve error', async ({ page }) => {
  await gotoStory(page, 'qa-goodreservewidget-runtime-fixtures--swap-error')
  await expect(page.getByText(/reverted/i)).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-12-swap-error.png` })
})

const FIXTURE_STORY_PREFIX = 'qa-goodreservewidget-runtime-fixtures'

test('header shows the section name, reserve intro and action heading', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--idle-buy`)
  await expect(page.getByTestId('GoodReserveWidget-section-name')).toHaveText('GoodDollar Reserve')
  await expect(page.getByTestId('GoodReserveWidget-intro')).toHaveText(
    'Buy and sell G$ through the GoodDollar Reserve',
  )
  await expect(page.getByText('Swap G$ on CELO').first()).toBeVisible()
})

test('host-supplied intro hides the widget intro but keeps the heading', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--idle-buy-host-intro`)
  await expect(page.getByTestId('GoodReserveWidget-section-name')).toHaveText('GoodDollar Reserve')
  await expect(page.getByTestId('GoodReserveWidget-intro')).toHaveCount(0)
  await expect(page.getByText('Swap G$ on CELO').first()).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-21-idle-buy-host-intro.png` })
})

test('token avatars render the embedded icons with the symbol as alt text', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--quote-ready-buy`)
  const paidIcon = page.getByTestId('GoodReserveWidget-token-icon-in').locator('img')
  const receivedIcon = page.getByTestId('GoodReserveWidget-token-icon-out').locator('img')
  await expect(paidIcon).toHaveAttribute('alt', 'USDm')
  await expect(receivedIcon).toHaveAttribute('alt', 'G$')
  // The data-URL icon must have actually decoded, not fallen back to a broken image.
  await expect
    .poll(() => paidIcon.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0)
  await expect
    .poll(() => receivedIcon.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0)
})

test('quote-ready XDC shows USDC with its icon', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--quote-ready-xdc`)
  await expect(page.getByTestId('GoodReserveWidget-token-icon-in').locator('img')).toHaveAttribute(
    'alt',
    'USDC',
  )
})

test('direction button exposes an accessible Switch buy and sell label', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--quote-ready-buy`)
  await expect(page.getByRole('button', { name: 'Switch buy and sell' })).toBeVisible()
})

test('approval-pending asks for the token approval in the wallet', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--approval-pending`)
  await expect(page.getByTestId('GoodReserveWidget-sign-hint')).toHaveText(
    'Approve USDm spending in your wallet',
  )
  await expect(page.getByTestId('GoodReserveWidget-approval-explorer-link')).toHaveCount(0)
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-22-approval-pending.png` })
})

test('approval-broadcast waits for confirmation and links the approval transaction', async ({
  page,
}) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--approval-broadcast`)
  await expect(page.locator('input').first()).toBeDisabled()
  await expect(page.getByTestId('GoodReserveWidget-swap-direction')).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await expect(page.getByTestId('GoodReserveWidget-settings')).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await expect(page.getByText(/Waiting for the approval to confirm/)).toBeVisible()
  await expect(page.getByTestId('GoodReserveWidget-approval-explorer-link')).toContainText(
    'view on explorer',
  )
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-23-approval-broadcast.png` })
})

test('swap-pending asks to confirm the swap in the wallet', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--swap-pending`)
  await expect(page.getByTestId('GoodReserveWidget-sign-hint')).toHaveText(
    'Confirm the swap in your wallet.',
  )
  await expect(page.getByText('Approve USDm spending in your wallet')).toHaveCount(0)
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-24-swap-pending-wallet-step.png` })
})

test('Activity lists the current broadcast swap, not its approval', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-pending`)
  const pending = page.getByTestId('GoodReserveWidget-history-pending')
  await expect(pending.getByText('Swap pending')).toBeVisible()
  await expect(pending.getByRole('link')).toHaveAttribute('href', /0xabc123/)
})

test('swap-broadcast keeps the swap explorer link', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--swap-broadcast`)
  await expect(page.getByText(/view on explorer/i).first()).toBeVisible()
  await expect(page.getByText('Confirm the swap in your wallet.')).toHaveCount(0)
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-25-swap-broadcast.png` })
})

test('allowance error guides the user to approve again and offers Try again', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--allowance-error`)
  await expect(page.getByText(/approve again in your wallet/i)).toBeVisible()
  await expect(page.getByText(/transfer amount exceeds allowance/i)).toHaveCount(0)
  await expect(page.getByTestId('GoodReserveWidget-retry')).toContainText('Try again')
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-26-allowance-error.png` })
})

// ---- Allowance display in the confirm drawer ----

test('confirm drawer shows the approved allowance as sufficient', async ({ page }) => {
  // Tall viewport so the whole confirm drawer, including the allowance summary, is in the screenshot.
  await page.setViewportSize({ width: 600, height: 1100 })
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--confirm-allowance-sufficient`)
  const allowance = page.getByTestId('GoodReserveWidget-confirm-allowance')
  await expect(allowance).toContainText('Approved allowance: Unlimited')
  await expect(allowance).toContainText('Needed for this swap: 25.00 USDm')
  await expect(allowance).toContainText('covers this swap')
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-29-confirm-allowance-sufficient.png` })
})

test('confirm drawer shows a low allowance and says an approval is requested first', async ({
  page,
}) => {
  // Tall viewport so the whole confirm drawer, including the allowance summary, is in the screenshot.
  await page.setViewportSize({ width: 600, height: 1100 })
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--confirm-allowance-insufficient`)
  const allowance = page.getByTestId('GoodReserveWidget-confirm-allowance')
  await expect(allowance).toContainText('Approved allowance: 3.50 USDm')
  await expect(allowance).toContainText('Needed for this swap: 25.00 USDm')
  await expect(allowance).toContainText('An approval will be requested before the swap')
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-30-confirm-allowance-insufficient.png` })
})

test('confirm drawer still requests an approval when the allowance cannot be read', async ({
  page,
}) => {
  // Tall viewport so the whole confirm drawer, including the allowance summary, is in the screenshot.
  await page.setViewportSize({ width: 600, height: 1100 })
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--confirm-allowance-unknown`)
  const allowance = page.getByTestId('GoodReserveWidget-confirm-allowance')
  await expect(allowance).toContainText('Unavailable')
  await expect(allowance).toContainText('could not be read')
  await expect(allowance).toContainText('An approval will be requested before the swap')
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-31-confirm-allowance-unknown.png` })
})

test('allowance error shows the current approved allowance that was read', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--allowance-error`)
  const allowanceNote = page.getByTestId('GoodReserveWidget-error-allowance')
  await expect(allowanceNote).toContainText('Approved allowance: 5.00 G$')
  await expect(allowanceNote).toContainText('Needed for this swap: 40.00 G$')
})

// ---- Activity tab ----

test('activity tab shows the 30-day window and a loading note while the newest week loads', async ({
  page,
}) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-loading`)
  await expect(page.getByTestId('GoodReserveWidget-history-lookback')).toContainText('last 30 days')
  await expect(page.getByTestId('GoodReserveWidget-history-lookback')).toContainText(
    'still cached on this device',
  )
  await expect(page.getByTestId('GoodReserveWidget-history-progress')).toContainText(
    'Loading the latest week',
  )
  await expect(page.getByTestId('GoodReserveWidget-history-row')).toHaveCount(0)
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-32-activity-loading.png` })
})

test('activity tab lists the newest swaps while older weeks are still back-filling', async ({
  page,
}) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-backfilling`)
  await expect(page.getByTestId('GoodReserveWidget-history-row')).toHaveCount(1)
  await expect(page.getByTestId('GoodReserveWidget-history-progress')).toContainText(
    'Loading older swaps',
  )
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-33-activity-backfilling.png` })
})

test('activity tab lists buys and sells with explorer links, including a cached older swap', async ({
  page,
}) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-ready`)
  const rows = page.getByTestId('GoodReserveWidget-history-row')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('Buy')
  await expect(rows.nth(1)).toContainText('Sell')
  await expect(rows.nth(2)).toContainText('10.00 USDm')
  await expect(rows.first().getByRole('link')).toHaveAttribute('href', /celoscan\.io\/tx\/0xaaa111/)
  await expect(page.getByTestId('GoodReserveWidget-history-progress')).toContainText(
    'Checked back to',
  )
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-34-activity-ready.png` })
})

test('activity tab says when no swaps were found in the window', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-empty`)
  await expect(page.getByTestId('GoodReserveWidget-history-empty')).toContainText(
    'No swaps found in the last 30 days',
  )
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-35-activity-empty.png` })
})

test('activity tab keeps found swaps visible and offers a retry when some ranges failed', async ({
  page,
}) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-incomplete`)
  await expect(page.getByTestId('GoodReserveWidget-history-row').first()).toBeVisible()
  await expect(page.getByTestId('GoodReserveWidget-history-error')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-36-activity-incomplete.png` })
})

test('activity tab asks to connect a wallet when none is connected', async ({ page }) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--activity-no-wallet`)
  await expect(page.getByTestId('GoodReserveWidget-history-no-wallet')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-37-activity-no-wallet.png` })
})

test('sell confirmation explains that the exit contribution is already included', async ({
  page,
}) => {
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--sell-confirm-dialog`)
  const dialog = page.getByTestId('GoodReserveWidget-confirm-dialog')
  await expect(dialog.getByText('Estimated receive', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Minimum received', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Exit contribution', { exact: true })).toBeVisible()
  await expect(dialog.getByText('10.00%', { exact: true })).toBeVisible()
  await expect(dialog.getByTestId('GoodReserveWidget-confirm-exit-note')).toContainText(
    'already reflected',
  )
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-27-sell-confirm-dialog.png` })
})

test('narrow mobile viewport keeps the swap card within the screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await gotoStory(page, `${FIXTURE_STORY_PREFIX}--quote-ready-buy`)
  const rootBox = await page.getByTestId('GoodReserveWidget-root').first().boundingBox()
  expect(rootBox).not.toBeNull()
  expect(rootBox!.x + rootBox!.width).toBeLessThanOrEqual(360)
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-28-quote-ready-narrow.png` })
})

// Regression guard for the web amount input: the live adapter (no mockState)
// must accept typed characters. Tamagui's tag:'input' Stack does not forward
// RN onChangeText on web, so the view wires a native onChange instead.
test('amount input accepts typed characters (live adapter)', async ({ page }) => {
  await page.goto('/iframe.html?id=widgets-goodreservewidget-showcase--interactive&viewMode=story')
  await page.waitForLoadState('networkidle')
  await page.getByTestId('GoodReserveWidget-interactive').first().waitFor({ timeout: 30_000 })

  const input = page.locator('input').first()
  await input.click()
  await input.pressSequentially('25', { delay: 30 })
  await expect(input).toHaveValue('25')

  // Sanitization: invalid characters and extra dots are stripped.
  await input.fill('')
  await input.pressSequentially('1.2.3x', { delay: 30 })
  await expect(input).toHaveValue('1.23')
})

// Live-adapter flow against the Interactive story (real SDK via connected
// custodial provider). Type amount → debounced quote → review → confirm →
// buy → success with the submitted tx hash. This is the regression net for
// the real SDK integration: it exercises getBuyQuote, the onHash callback,
// result.hash, and the PPM exit-contribution scaling, none of which the
// mockState stories touch.
//
// Verifies the live SDK path: exercises getBuyQuote, the onHash callback,
// result.hash, and the PPM exit-contribution scaling against the real
// @goodsdks/good-reserve SDK.
//
// This test requires live RPC/wallet access and is gated behind an environment
// variable. Set GOODRESERVE_LIVE_TEST=1 to run it locally.
test('live adapter completes a buy: quote → confirm → success with tx hash', async ({ page }) => {
  test.skip(process.env.GOODRESERVE_LIVE_TEST !== '1', 'Requires live RPC/wallet access')

  await page.goto('/iframe.html?id=widgets-goodreservewidget-showcase--interactive&viewMode=story')
  await page.waitForLoadState('networkidle')
  await page.getByTestId('GoodReserveWidget-interactive').first().waitFor({ timeout: 30_000 })

  // Enter an amount and wait for the real debounced quote to resolve against
  // the real SDK (which goes through getBuyQuote and renders the result).
  const input = page.locator('input').first()
  await input.click()
  await input.pressSequentially('25', { delay: 30 })

  // The exact quoted output depends on the live Mento pool reserves, so we
  // assert on the buy CTA becoming available (quote ready) rather than a
  // hard-coded number that only the fake produced.
  await expect(page.getByText('Review Swap')).toBeVisible({ timeout: 15_000 })
  await page.getByText('Review Swap').click()
  await expect(page.getByText('Confirm Swap').first()).toBeVisible()
  await page.getByTestId('GoodReserveWidget-confirm-cta').click()

  // Success screen with the explorer link backed by the submitted tx hash.
  await expect(page.getByText('Swap Successful')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('View on Explorer')).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOT_DIR}/grw-16-live-buy-success.png` })
})
